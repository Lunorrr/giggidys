export const GATEWAY_PREFIX = '/gw/';

export function encodeGatewayPath(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    const scheme = parsed.protocol.slice(0, -1); // 'http' | 'https'
    return `${GATEWAY_PREFIX}${scheme}/${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '';
  }
}

export function decodeGatewayPath(gwPath: string): string | null {
  const clean = gwPath.trim();
  const rel = clean.startsWith(GATEWAY_PREFIX)
    ? clean.slice(GATEWAY_PREFIX.length)
    : clean.startsWith('gw/')
      ? clean.slice(3)
      : clean;

  const match = rel.match(/^(https?)\/([^/?#]+)(.*)$/i);
  if (!match) return null;

  const scheme = match[1].toLowerCase();
  const host = match[2];
  const rest = match[3] || '/';
  const suffix = rest.startsWith('/') || rest.startsWith('?') || rest.startsWith('#') ? rest : `/${rest}`;
  const candidate = `${scheme}://${host}${suffix}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveGatewayTarget(rawCandidate: string, baseTargetUrl: string): string | null {
  const trimmed = rawCandidate.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith(GATEWAY_PREFIX) ||
    trimmed.startsWith('/api/') ||
    /^(data|blob|about|javascript|mailto|tel|sms):/i.test(trimmed)
  ) {
    return null;
  }

  try {
    const resolved = new URL(trimmed, baseTargetUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    const encoded = encodeGatewayPath(resolved.toString());
    return encoded || null;
  } catch {
    return null;
  }
}

export function rewriteCssUrls(cssText: string, baseTargetUrl: string): string {
  let out = cssText.replace(
    /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,
    (full, quote: string, innerUrl: string) => {
      const rewritten = resolveGatewayTarget(innerUrl, baseTargetUrl);
      if (!rewritten) return full;
      const q = quote || '"';
      return `url(${q}${rewritten}${q})`;
    },
  );

  out = out.replace(
    /@import\s+(['"])([^'"]+)\1/gi,
    (full, quote: string, innerUrl: string) => {
      const rewritten = resolveGatewayTarget(innerUrl, baseTargetUrl);
      if (!rewritten) return full;
      return `@import ${quote}${rewritten}${quote}`;
    },
  );

  return out;
}

export function rewriteSrcset(srcsetValue: string, baseTargetUrl: string): string {
  return srcsetValue
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      if (!trimmed) return trimmed;
      const parts = trimmed.split(/\s+/);
      const urlPart = parts[0];
      const descriptor = parts.slice(1).join(' ');
      const rewritten = resolveGatewayTarget(urlPart, baseTargetUrl);
      if (!rewritten) return trimmed;
      return descriptor ? `${rewritten} ${descriptor}` : rewritten;
    })
    .join(', ');
}

export function rewriteLocationHeader(locationVal: string, currentTargetUrl: string): string {
  const rewritten = resolveGatewayTarget(locationVal, currentTargetUrl);
  return rewritten || locationVal;
}

export function rewriteSetCookieHeader(rawCookie: string): string {
  const parts = rawCookie.split(';').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return rawCookie;
  const filtered = parts.filter((part) => {
    const lower = part.toLowerCase();
    return (
      !lower.startsWith('domain=') &&
      !lower.startsWith('path=') &&
      lower !== 'secure' &&
      !lower.startsWith('samesite=')
    );
  });
  filtered.push('Path=/gw/');
  filtered.push('SameSite=Lax');
  return filtered.join('; ');
}

export function rewriteJsForGateway(jsText: string): string {
  if (!jsText) return jsText;
  let out = jsText;

  // Redirect explicit global Location accessors through the virtual location proxy
  // so SPAs (TikTok, Discord, etc.) see the upstream pathname/origin instead of /gw/...
  out = out.replace(
    /(?<![.\w$])(window|document|self|globalThis)\.location\b/g,
    '$1.__luxLocation',
  );

  // Intercept short minified global/window alias reads (e.g. React Router's `e.location` / `e?.location`)
  // while ignoring single-`=` property assignments (`e.location = ...`) and named objects (`router.location`).
  out = out.replace(
    /(?<![.\w$])([a-zA-Z_$]{1,2})(\?)?\.location\b(?!\s*=(?!=))/g,
    (_m, id: string, opt?: string) =>
      opt === '?'
        ? `(${id}==null?void 0:window.__luxLoc(${id}))`
        : `window.__luxLoc(${id})`,
  );

  // Rewrite bare global location property accessors (minified bundles preserve global `location`)
  out = out.replace(
    /(?<![.\w$:])location\.(href|origin|host|hostname|protocol|port|pathname|search|hash|assign|replace|reload)\b/g,
    'window.__luxLocation.$1',
  );

  // Provide upstream origin when reading window.origin / self.origin / globalThis.origin
  out = out.replace(
    /(?<![.\w$])(window|self|globalThis)\.origin\b(?!\s*=(?!=))/g,
    'window.__luxLocation.origin',
  );

  // Defeat top/parent/frameElement busting checks safely while keeping React object props intact
  out = out.replace(
    /(?<![.\w$])(window|self|globalThis)\.(top|parent|frameElement)\b/g,
    '$1.__lux_$2',
  );
  out = out.replace(
    /(?<![.\w$])(window|self|globalThis)\[(["'])(top|parent|frameElement)\2\]/g,
    '$1["__lux_$3"]',
  );
  out = out.replace(
    /(?<![.\w$])(window|document|self|globalThis)\[(["'])location\2\]/g,
    '$1["__luxLocation"]',
  );
  out = out.replace(
    /(?<![.\w$:])frameElement\b(?!\s*[:=])/g,
    'window.__lux_frameElement',
  );
  out = out.replace(
    /(?<![.\w$:])(top|parent)\s*(!==|===|!=|==)\s*(self|window|globalThis)\b/g,
    'window.__lux_$1 $2 $3',
  );
  out = out.replace(
    /(?<![.\w$:])(self|window|globalThis)\s*(!==|===|!=|==)\s*(top|parent)\b/g,
    '$1 $2 window.__lux_$3',
  );

  // Resolve top/parent.location safely both in the proxied frame and in dynamic child about:blank iframes
  out = out.replace(
    /(?<![.\w$:])(?:(?:window|self|globalThis)\.__lux_(top|parent)|(top|parent))\.location\b(?=\s*=(?!=))/g,
    'window.__luxLocation',
  );
  out = out.replace(
    /(?<![.\w$:])(?:(?:window|self|globalThis)\.__lux_(top|parent)|(top|parent))\.location\b(?!\s*=(?!=))/g,
    (_m, g1?: string, g2?: string) => {
      const ref = g1 || g2 || 'parent';
      return `(window.__luxLocation||(window.${ref}&&window.${ref}.__luxLocation)||window.location)`;
    },
  );
  out = out.replace(
    /(?<![.\w$:])(?:(?:window|self|globalThis)\.__lux_(top|parent)|(top|parent))\.(document|window|self|frames|length)\b/g,
    (_m, g1?: string, g2?: string, prop?: string) =>
      `(window.__lux_${g1 || g2 || 'parent'}||window).${prop || 'window'}`,
  );

  out = out.replace(/(?<![.\w$])document\.URL\b/g, 'window.__luxLocation.href');
  out = out.replace(/(?<![.\w$])document\.baseURI\b/g, 'window.__luxLocation.href');
  out = out.replace(/(?<![.\w$])document\.domain\b/g, 'window.__luxLocation.hostname');

  return out;
}

export function rewriteM3u8ForGateway(m3u8Text: string, baseTargetUrl: string): string {
  if (!m3u8Text) return m3u8Text;
  return m3u8Text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI\s*=\s*"([^"]+)"/gi, (full, innerUri: string) => {
          const rewritten = resolveGatewayTarget(innerUri, baseTargetUrl);
          return rewritten ? `URI="${rewritten}"` : full;
        });
      }
      const rewritten = resolveGatewayTarget(trimmed, baseTargetUrl);
      return rewritten || line;
    })
    .join('\n');
}

export function buildClientRuntimeShim(initialTargetUrl: string): string {
  return `<script data-lux-gw="1">
(function() {
  if (window.__LUX_GW_ACTIVE__) return;
  window.__LUX_GW_ACTIVE__ = true;

  var INITIAL_URL = ${JSON.stringify(initialTargetUrl)};
  var PARENT_WIN = window.parent;
  var GW_PREFIX = "/gw/";

  function decodeGwPath(pathname, search, hash) {
    if (!pathname || pathname.indexOf(GW_PREFIX) !== 0) return INITIAL_URL;
    var rest = pathname.slice(GW_PREFIX.length);
    var m = rest.match(/^(https?)\\/([^/]+)(.*)$/i);
    if (!m) return INITIAL_URL;
    return m[1].toLowerCase() + "://" + m[2] + (m[3] || "/") + (search || "") + (hash || "");
  }

  function getVirtualUrl() {
    return decodeGwPath(window.location.pathname, window.location.search, window.location.hash);
  }

  function getParsedVirtualUrl() {
    try {
      return new URL(getVirtualUrl());
    } catch (e) {
      return new URL(INITIAL_URL);
    }
  }

  function toGwUrl(raw) {
    if (raw === null || raw === undefined) return raw;
    var s = String(raw).trim();
    if (!s || s.charAt(0) === "#") return raw;
    if (s.indexOf(GW_PREFIX) === 0 || s.indexOf("/api/") === 0) return raw;
    if (/^(data|blob|about|javascript|mailto|tel|sms):/i.test(s)) return raw;
    try {
      var u = new URL(s, getVirtualUrl());
      if (u.origin === window.location.origin) {
        if (u.pathname.indexOf(GW_PREFIX) === 0 || u.pathname.indexOf("/api/") === 0) {
          return u.pathname + u.search + u.hash;
        }
        var anchored = new URL(u.pathname + u.search + u.hash, getParsedVirtualUrl().origin);
        return GW_PREFIX + anchored.protocol.slice(0, -1) + "/" + anchored.host + anchored.pathname + anchored.search + anchored.hash;
      }
      if (u.protocol !== "http:" && u.protocol !== "https:") return raw;
      return GW_PREFIX + u.protocol.slice(0, -1) + "/" + u.host + u.pathname + u.search + u.hash;
    } catch (e) {
      return raw;
    }
  }

  function toWsGwUrl(raw) {
    if (!raw) return raw;
    var s = String(raw).trim();
    if (s.indexOf("/api/ws") !== -1) return raw;
    try {
      var vUrl = getVirtualUrl();
      var vOrigin = new URL(vUrl).origin;
      var baseWs = vUrl.replace(/^http/i, "ws");
      var u = new URL(s, baseWs);
      if (u.protocol !== "ws:" && u.protocol !== "wss:") return raw;
      var proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      return proto + "//" + window.location.host + "/api/ws?url=" + encodeURIComponent(u.toString()) + "&origin=" + encodeURIComponent(vOrigin);
    } catch (e) {
      return raw;
    }
  }

  var emptyOriginsList = {
    length: 0,
    item: function() { return null; },
    contains: function() { return false; }
  };

  // Virtual location object mirroring the upstream site's URL
  var virtualLoc = {
    get href() { return getParsedVirtualUrl().href; },
    set href(val) { window.location.href = toGwUrl(val); },
    get origin() { return getParsedVirtualUrl().origin; },
    get protocol() { return getParsedVirtualUrl().protocol; },
    set protocol(val) {
      var u = getParsedVirtualUrl();
      u.protocol = val;
      window.location.href = toGwUrl(u.toString());
    },
    get host() { return getParsedVirtualUrl().host; },
    set host(val) {
      var u = getParsedVirtualUrl();
      u.host = val;
      window.location.href = toGwUrl(u.toString());
    },
    get hostname() { return getParsedVirtualUrl().hostname; },
    set hostname(val) {
      var u = getParsedVirtualUrl();
      u.hostname = val;
      window.location.href = toGwUrl(u.toString());
    },
    get port() { return getParsedVirtualUrl().port; },
    get pathname() { return getParsedVirtualUrl().pathname; },
    set pathname(val) {
      var u = getParsedVirtualUrl();
      u.pathname = val;
      window.location.href = toGwUrl(u.toString());
    },
    get search() { return getParsedVirtualUrl().search; },
    set search(val) {
      var u = getParsedVirtualUrl();
      u.search = val;
      window.location.href = toGwUrl(u.toString());
    },
    get hash() { return window.location.hash; },
    set hash(val) { window.location.hash = val; },
    get ancestorOrigins() { return emptyOriginsList; },
    assign: function(url) { window.location.assign(toGwUrl(url)); },
    replace: function(url) { window.location.replace(toGwUrl(url)); },
    reload: function() { window.location.reload(); },
    toString: function() { return getParsedVirtualUrl().href; },
    valueOf: function() { return virtualLoc; }
  };

  try {
    Object.defineProperty(window, "__luxLocation", {
      configurable: true,
      get: function() { return virtualLoc; },
      set: function(val) { window.location.href = toGwUrl(val); }
    });
    Object.defineProperty(document, "__luxLocation", {
      configurable: true,
      get: function() { return virtualLoc; },
      set: function(val) { window.location.href = toGwUrl(val); }
    });
    try {
      Object.defineProperty(document, "referrer", {
        configurable: true,
        get: function() { return getParsedVirtualUrl().origin + "/"; }
      });
    } catch (e) {}
    window.__luxLoc = function(obj) {
      if (!obj) return obj && obj.location;
      if (obj === window || obj === document || obj === globalThis || obj === self) {
        return virtualLoc;
      }
      try {
        if (obj === window.top || obj === window.parent) return virtualLoc;
      } catch (e) {}
      return obj.location;
    };
    window.__lux_top = window;
    window.__lux_parent = window;
    window.__lux_frameElement = null;
    try {
      if (typeof Location !== 'undefined' && Location.prototype) {
        Object.defineProperty(Location.prototype, 'ancestorOrigins', {
          configurable: true,
          get: function() { return emptyOriginsList; }
        });
      }
    } catch (e) {}
  } catch (e) {}

  // Notify parent frame so dark veil lifts as soon as the proxied document begins executing
  function notifyReady() {
    try {
      PARENT_WIN.postMessage({ type: "lux-proxy-dom-ready", url: getVirtualUrl() }, "*");
    } catch (e) {}
  }
  setTimeout(notifyReady, 0);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", notifyReady, { once: true });
  }
  window.addEventListener("load", notifyReady, { once: true });

  // Intercept client-side Navigation API jumps that escape /gw/
  try {
    if (window.navigation && typeof window.navigation.addEventListener === "function") {
      window.navigation.addEventListener("navigate", function(ev) {
        if (!ev || !ev.destination || !ev.destination.url) return;
        try {
          var dest = new URL(ev.destination.url);
          if (
            dest.origin === window.location.origin &&
            dest.pathname.indexOf(GW_PREFIX) !== 0 &&
            dest.pathname.indexOf("/api/") !== 0
          ) {
            var fixed = toGwUrl(dest.pathname + dest.search + dest.hash);
            if (fixed && fixed !== dest.pathname + dest.search + dest.hash && ev.canIntercept) {
              ev.preventDefault();
              window.location.replace(fixed);
            }
          }
        } catch (e) {}
      });
    }
  } catch (e) {}

  // Patch fetch
  if (typeof window.fetch === "function") {
    var origFetch = window.fetch.bind(window);
    window.fetch = function(input, init) {
      try {
        if (typeof input === "string" || input instanceof URL) {
          return origFetch(toGwUrl(String(input)), init);
        }
        if (input && typeof input === "object" && typeof input.url === "string") {
          var nextUrl = toGwUrl(input.url);
          if (nextUrl !== input.url) {
            var clonedReq = new Request(nextUrl, input);
            return origFetch(clonedReq, init);
          }
        }
      } catch (e) {}
      return origFetch(input, init);
    };
  }

  // Patch XMLHttpRequest
  if (typeof XMLHttpRequest !== "undefined") {
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      var args = Array.prototype.slice.call(arguments);
      if (typeof url === "string" || (url && typeof url === "object")) {
        args[1] = toGwUrl(String(url));
      }
      return origOpen.apply(this, args);
    };
  }

  // Patch WebSocket
  if (typeof window.WebSocket === "function") {
    var OrigWS = window.WebSocket;
    var WrappedWS = function(url, protocols) {
      var target = toWsGwUrl(url);
      return protocols !== undefined ? new OrigWS(target, protocols) : new OrigWS(target);
    };
    WrappedWS.prototype = OrigWS.prototype;
    WrappedWS.CONNECTING = OrigWS.CONNECTING;
    WrappedWS.OPEN = OrigWS.OPEN;
    WrappedWS.CLOSING = OrigWS.CLOSING;
    WrappedWS.CLOSED = OrigWS.CLOSED;
    window.WebSocket = WrappedWS;
  }

  // Patch Worker & SharedWorker so worker scripts route through same-origin /gw/
  if (typeof window.Worker === "function") {
    var OrigWorker = window.Worker;
    window.Worker = function(scriptUrl, opts) {
      return new OrigWorker(typeof scriptUrl === "string" || scriptUrl instanceof URL ? toGwUrl(String(scriptUrl)) : scriptUrl, opts);
    };
    window.Worker.prototype = OrigWorker.prototype;
  }
  if (typeof window.SharedWorker === "function") {
    var OrigSharedWorker = window.SharedWorker;
    window.SharedWorker = function(scriptUrl, opts) {
      return new OrigSharedWorker(typeof scriptUrl === "string" || scriptUrl instanceof URL ? toGwUrl(String(scriptUrl)) : scriptUrl, opts);
    };
    window.SharedWorker.prototype = OrigSharedWorker.prototype;
  }

  // Patch EventSource
  if (typeof window.EventSource === "function") {
    var OrigES = window.EventSource;
    window.EventSource = function(url, cfg) {
      return new OrigES(toGwUrl(url), cfg);
    };
    window.EventSource.prototype = OrigES.prototype;
  }

  // Patch sendBeacon
  if (navigator && typeof navigator.sendBeacon === "function") {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function(url, data) {
      return origBeacon(toGwUrl(url), data);
    };
  }

  // Patch history.pushState / replaceState cleanly inside /gw/
  try {
    var origPush = history.pushState.bind(history);
    var origReplace = history.replaceState.bind(history);
    function syncHistory(fn, state, title, url) {
      if (!url) return fn(state, title, url);
      var rewritten = toGwUrl(String(url));
      var res = fn(state, title, rewritten);
      try {
        PARENT_WIN.postMessage({ type: "lux-proxy-navigate-sync", url: getVirtualUrl() }, "*");
      } catch (e) {}
      return res;
    }
    history.pushState = function(s, t, u) { return syncHistory(origPush, s, t, u); };
    history.replaceState = function(s, t, u) { return syncHistory(origReplace, s, t, u); };
  } catch (e) {}

  // Neutralize popup/sandbox-shield probes while keeping legitimate gateway navigation working
  try {
    var mockPopupWin = {
      closed: false,
      opener: window,
      name: '',
      close: function() { this.closed = true; },
      focus: function() {},
      blur: function() {},
      postMessage: function() {},
      location: virtualLoc,
      document: { open: function() {}, write: function() {}, writeln: function() {}, close: function() {} }
    };
    window.open = function(url) {
      if (!url || /^about:/i.test(String(url))) {
        return mockPopupWin;
      }
      return mockPopupWin;
    };
  } catch (e) {}

  // Prevent target site ServiceWorkers from hijacking Lux's /sw.js
  try {
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register = function() {
        return Promise.resolve({
          scope: "/",
          active: null,
          installing: null,
          waiting: null,
          unregister: function() { return Promise.resolve(true); },
          update: function() { return Promise.resolve(); }
        });
      };
    }
  } catch (e) {}

  // Intercept setAttribute & dynamic element src/href/action
  var REWRITE_ATTRS = { src: 1, href: 1, action: 1, poster: 1, "data-src": 1 };
  try {
    var origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
      var lower = String(name || "").toLowerCase();
      if (REWRITE_ATTRS[lower] && typeof value === "string") {
        value = toGwUrl(value);
      }
      return origSetAttr.call(this, name, value);
    };

    function wrapUrlProp(Ctor, prop) {
      if (!Ctor || !Ctor.prototype) return;
      var desc = Object.getOwnPropertyDescriptor(Ctor.prototype, prop);
      if (!desc || !desc.set || !desc.configurable) return;
      Object.defineProperty(Ctor.prototype, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set: function(val) {
          return desc.set.call(this, typeof val === "string" ? toGwUrl(val) : val);
        }
      });
    }
    wrapUrlProp(window.HTMLScriptElement, "src");
    wrapUrlProp(window.HTMLLinkElement, "href");
    wrapUrlProp(window.HTMLImageElement, "src");
    wrapUrlProp(window.HTMLIFrameElement, "src");
    wrapUrlProp(window.HTMLMediaElement, "src");
    wrapUrlProp(window.HTMLSourceElement, "src");
    wrapUrlProp(window.HTMLFormElement, "action");
  } catch (e) {}

  // Keep top/parent links navigating inside frame & sync URL bar
  document.addEventListener("click", function(ev) {
    var el = ev.target;
    while (el && el.tagName !== "A") el = el.parentElement;
    if (!el) return;
    var href = el.getAttribute("href");
    if (!href || href.charAt(0) === "#" || /^javascript:/i.test(href) || /^mailto:/i.test(href)) return;
    var tgt = (el.getAttribute("target") || "").toLowerCase();
    if (tgt === "_top" || tgt === "_parent" || tgt === "_blank") {
      el.setAttribute("target", "_self");
    }
    var gw = toGwUrl(href);
    if (gw !== href) {
      el.setAttribute("href", gw);
    }
  }, true);
})();
</script>`;
}

export function rewriteHtmlForGateway(rawHtml: string, finalTargetUrl: string): string {
  let html = rawHtml;

  // Strip frame-busting & CSP meta headers
  html = html.replace(
    /<meta[^>]+http-equiv=["']?(Content-Security-Policy|X-Frame-Options|Refresh)["']?[^>]*>/gi,
    '',
  );

  // Strip intrusive popunder / sandbox-shield external scripts from embed players
  html = html.replace(
    /<script\b[^>]*\bsrc\s*=\s*["'][^"']*(?:disable-devtool|devtools-detector|umommy\.cyou|twiddlysansars|faroffdilling|popads|acscdn|adsterra|hilltopads|onclkds|trafficjunky|sandbox-shield|anti-sandbox|sandbox-detect|block-sandbox)[^"']*["'][^>]*>\s*<\/script>/gi,
    '',
  );

  // Strip <base> so relative URLs don't jump out of /gw/
  html = html.replace(/<base\b[^>]*>/gi, '');

  // Strip SRI integrity/nonce attributes inside <script> and <link> opening tags
  html = html.replace(/<(script|link)\b([^>]*)>/gi, (_m, tag: string, attrs: string) => {
    const cleaned = attrs
      .replace(/\s+integrity\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+nonce\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    return `<${tag}${cleaned}>`;
  });

  // Normalize target=_top/_parent/_blank on links and forms
  html = html.replace(
    /(<(?:a|form|area)\b[^>]*\btarget\s*=\s*)(["']?)(?:_top|_parent|_blank)\2/gi,
    '$1$2_self$2',
  );

  // Rewrite src, href, action, poster, data-src attributes across HTML tags
  html = html.replace(
    /\b(src|href|action|poster|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (full, attr: string, dqVal?: string, sqVal?: string) => {
      const val = dqVal ?? sqVal ?? '';
      const quote = dqVal !== undefined ? '"' : "'";
      const rewritten = resolveGatewayTarget(val, finalTargetUrl);
      if (!rewritten) return full;
      return `${attr}=${quote}${rewritten}${quote}`;
    },
  );

  // Rewrite srcset attributes
  html = html.replace(
    /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (full, dqVal?: string, sqVal?: string) => {
      const val = dqVal ?? sqVal ?? '';
      const quote = dqVal !== undefined ? '"' : "'";
      const rewritten = rewriteSrcset(val, finalTargetUrl);
      if (!rewritten) return full;
      return `srcset=${quote}${rewritten}${quote}`;
    },
  );

  // Rewrite inline <style> CSS urls
  html = html.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (_m, openTag: string, cssBody: string, closeTag: string) =>
      `${openTag}${rewriteCssUrls(cssBody, finalTargetUrl)}${closeTag}`,
  );

  // Rewrite inline executable <script> blocks (and importmap URLs) while leaving ld+json/templates untouched
  html = html.replace(
    /(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi,
    (full, openTag: string, attrs: string, body: string, closeTag: string) => {
      if (!body.trim()) return full;
      if (/\bsrc\s*=/i.test(attrs)) return full;
      if (/type\s*=\s*["']?importmap["']?/i.test(attrs)) {
        try {
          const parsed = JSON.parse(body) as {
            imports?: Record<string, string>;
            scopes?: Record<string, Record<string, string>>;
          };
          if (parsed && typeof parsed === 'object') {
            if (parsed.imports && typeof parsed.imports === 'object') {
              for (const [k, v] of Object.entries(parsed.imports)) {
                if (typeof v === 'string') {
                  parsed.imports[k] = resolveGatewayTarget(v, finalTargetUrl) || v;
                }
              }
            }
            if (parsed.scopes && typeof parsed.scopes === 'object') {
              for (const scopeMap of Object.values(parsed.scopes)) {
                if (scopeMap && typeof scopeMap === 'object') {
                  for (const [k, v] of Object.entries(scopeMap)) {
                    if (typeof v === 'string') {
                      scopeMap[k] = resolveGatewayTarget(v, finalTargetUrl) || v;
                    }
                  }
                }
              }
            }
            return `${openTag}${JSON.stringify(parsed)}${closeTag}`;
          }
        } catch {
          return full;
        }
        return full;
      }
      if (/type\s*=\s*["']?(?:application\/(?:ld\+)?json|text\/template)["']?/i.test(attrs)) {
        return full;
      }
      return `${openTag}${rewriteJsForGateway(body)}${closeTag}`;
    },
  );

  // Inject runtime gateway shim at the very start of <head>
  const shim = buildClientRuntimeShim(finalTargetUrl);
  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (m) => `${m}\n${shim}`);
  } else if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>${shim}</head>`);
  } else {
    html = `<!doctype html><html><head>${shim}</head><body>${html}</body></html>`;
  }

  return html;
}
