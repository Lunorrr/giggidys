import { decodeGatewayPath, encodeGatewayPath } from './gatewayRewriter';

export type ProxyEngineType = 'cors-rewriter' | 'scramjet' | 'ultraviolet' | 'custom';
export type SearchEngineType = 'duckduckgo' | 'google' | 'brave';
export type EndpointHealthState =
  | 'connected'
  | 'fast'
  | 'slow'
  | 'ready'
  | 'needs-backend'
  | 'testing';

export type CloudProxyNodeKind =
  | 'cors-relay'
  | 'firebase-proxy'
  | 'worker'
  | 'wisp'
  | 'bare'
  | 'uv'
  | 'scramjet';

export interface CloudProxyNode {
  id: string;
  label: string;
  kind: CloudProxyNodeKind;
  url: string;
  enabled: boolean;
  priority: number;
}

export interface CorsRelayPreset {
  id: string;
  label: string;
  template: string;
}

export interface TransportPreset {
  id: string;
  label: string;
  url: string;
  kind: 'wisp' | 'bare';
}

export interface EndpointProbeResult {
  id: string;
  label: string;
  kind: 'builtin' | 'cors-relay' | 'firebase-proxy' | 'wisp' | 'bare';
  url: string;
  status: EndpointHealthState;
  latencyMs: number | null;
  detail: string;
}

export interface TargetLaunchAdvisory {
  requiresLiveBackend: boolean;
  appName: string;
  reason: string;
}

export const DEFAULT_RELAY_TIMEOUT_MS = 2200;

export const CORS_RELAY_PRESETS: CorsRelayPreset[] = [
  {
    id: 'builtin',
    label: 'Auto Relay',
    template: '/api/proxy?url={url}',
  },
  {
    id: 'allorigins',
    label: 'Public Edge A',
    template: 'https://api.allorigins.win/raw?url={url}',
  },
  {
    id: 'allorigins-json',
    label: 'Public Edge B',
    template: 'https://api.allorigins.win/get?url={url}',
  },
];

export const WISP_BARE_PRESETS: TransportPreset[] = [
  {
    id: 'mercury-wisp',
    label: 'Wisp Node A',
    url: 'wss://wisp.mercurywork.shop/',
    kind: 'wisp',
  },
  {
    id: 'anura-wisp',
    label: 'Wisp Node B',
    url: 'wss://anura.pro/wisp/',
    kind: 'wisp',
  },
  {
    id: 'ruby-wisp',
    label: 'Wisp Node C',
    url: 'wss://ruby.rubynetwork.co/wisp/',
    kind: 'wisp',
  },
  {
    id: 'tomp-bare',
    label: 'Bare Node',
    url: 'https://tomp.app/bare/',
    kind: 'bare',
  },
];

export const SEARCH_ENGINE_TEMPLATES: Record<
  SearchEngineType,
  { label: string; template: string; homeUrl: string }
> = {
  duckduckgo: {
    label: 'DuckDuckGo',
    template: 'https://html.duckduckgo.com/html/?q={q}',
    homeUrl: 'https://html.duckduckgo.com/html/',
  },
  google: {
    label: 'Google',
    template: 'https://www.google.com/search?q={q}&igu=1',
    homeUrl: 'https://www.google.com/?igu=1',
  },
  brave: {
    label: 'Brave Search',
    template: 'https://search.brave.com/search?q={q}',
    homeUrl: 'https://search.brave.com/',
  },
};

const HEAVY_APP_SIGNATURES: Array<{
  pattern: RegExp;
  appName: string;
  reason: string;
}> = [
  {
    pattern: /(^|\.)discord\.com$/i,
    appName: 'Discord',
    reason:
      'Discord uses persistent WebSockets, OAuth tokens, and strict frame isolation that static relays cannot emulate.',
  },
  {
    pattern: /(^|\.)tiktok\.com$/i,
    appName: 'TikTok',
    reason:
      'TikTok relies on signed API tokens, SPA routing, and chunked video streaming best handled by the live gateway.',
  },
  {
    pattern: /(^|\.)spotify\.com$/i,
    appName: 'Spotify',
    reason:
      'Spotify requires Widevine DRM and cross-origin audio playback blocked inside sandboxed static frames.',
  },
  {
    pattern: /(^|\.)geforcenow\.com$/i,
    appName: 'GeForce Now',
    reason:
      'Cloud streaming relies on WebRTC peer tunnels and dedicated origin cookies that require a live proxy or dedicated window.',
  },
  {
    pattern: /(^|\.)youtube\.com$|(^|\.)youtu\.be$/i,
    appName: 'YouTube',
    reason:
      'YouTube enforces strict media origin checks and dynamic player scripts that load most reliably through a live proxy or cloaked window.',
  },
  {
    pattern: /(^|\.)twitch\.tv$/i,
    appName: 'Twitch',
    reason:
      'Live video chunks and chat sockets require direct origin access or a live proxy backend.',
  },
  {
    pattern: /(^|\.)accounts\.google\.com$/i,
    appName: 'Google Sign-In',
    reason:
      'Authentication flows forbid embedded framing for credential security.',
  },
];

export function classifyTargetLaunchability(rawUrl: string): TargetLaunchAdvisory | null {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    for (const sig of HEAVY_APP_SIGNATURES) {
      if (sig.pattern.test(host)) {
        return {
          requiresLiveBackend: true,
          appName: sig.appName,
          reason: sig.reason,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function isStaticGithubPagesHost(hostname?: string): boolean {
  if (typeof hostname === 'string') {
    const host = hostname.toLowerCase();
    return (
      host.endsWith('.github.io') ||
      host === 'github.io' ||
      host === 'cdn.jsdelivr.net' ||
      host.endsWith('.jsdelivr.net') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.vercel.app')
    );
  }
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const proto = window.location.protocol.toLowerCase();
  if (proto === 'blob:' || proto === 'data:' || proto === 'file:' || proto === 'about:') {
    return true;
  }
  if (!host) return true;
  return (
    host.endsWith('.github.io') ||
    host === 'github.io' ||
    host === 'cdn.jsdelivr.net' ||
    host.endsWith('.jsdelivr.net') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.vercel.app')
  );
}

export function formatHealthStateLabel(state: EndpointHealthState): string {
  switch (state) {
    case 'connected':
    case 'fast':
      return 'Connected';
    case 'slow':
      return 'Slow';
    case 'ready':
      return 'Ready';
    case 'needs-backend':
      return 'Blocked / Needs Backend';
    case 'testing':
    default:
      return 'Testing...';
  }
}

export function isCustomRelayWorkerUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim();
  if (!clean || clean.startsWith('/api/proxy')) return false;
  return /^https?:\/\//i.test(clean);
}

export function normalizeProxyPrefixUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveCustomProxyUrl(targetUrl: string, customProxyInput: string): string {
  const cleanTarget = targetUrl.trim();
  if (!/^https?:\/\//i.test(cleanTarget)) return '';
  const normalizedBase = normalizeProxyPrefixUrl(customProxyInput);
  if (!normalizedBase) return '';

  if (customProxyInput.includes('{url}')) {
    return customProxyInput.trim().replace('{url}', encodeURIComponent(cleanTarget));
  }

  if (normalizedBase.includes('?url=') || normalizedBase.includes('&url=')) {
    return `${normalizedBase}${encodeURIComponent(cleanTarget)}`;
  }

  if (normalizedBase.includes('/uv/service') || normalizedBase.includes('/scramjet')) {
    return `${normalizedBase.replace(/\/+$/, '')}/${encodeUltravioletXor(cleanTarget)}`;
  }

  if (/\/gw\/?$/i.test(normalizedBase)) {
    const gw = encodeGatewayPath(cleanTarget);
    if (gw) {
      return `${normalizedBase.replace(/\/+$/, '')}${gw.slice('/gw'.length)}`;
    }
  }

  const sep = normalizedBase.includes('?') ? '&' : '?';
  return `${normalizedBase}${sep}url=${encodeURIComponent(cleanTarget)}`;
}

export const FIREBASE_PROXY_FUNCTION_SCRIPT = `// Deploy with: firebase deploy --only functions
// Supports: https://<region>-<project-id>.cloudfunctions.net/luxProxy?url=https://example.com
import { onRequest } from "firebase-functions/v2/https";

export const luxProxy = onRequest({ cors: true, maxInstances: 10 }, async (req, res) => {
  const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (!rawUrl) {
    res.status(200).json({ ok: true, service: "lux-firebase-proxy" });
    return;
  }

  let target;
  try {
    target = new URL(rawUrl);
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      res.status(400).json({ error: "Only http/https URLs permitted" });
      return;
    }
  } catch {
    res.status(400).json({ error: "Invalid ?url= parameter" });
    return;
  }

  try {
    const upstream = await fetch(target.toString(), {
      method: req.method === "POST" ? "POST" : "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "text/html; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("X-Lux-Proxy", "1");
    res.setHeader("X-Lux-Final-Url", upstream.url || target.toString());
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : "Upstream failed" });
  }
});`;

export const CLOUDFLARE_WORKER_PROXY_SCRIPT = `export default {
  async fetch(request) {
    const reqUrl = new URL(request.url);
    const rawTarget = reqUrl.searchParams.get("url");

    if (!rawTarget) {
      return new Response("Lux Worker Ready — pass ?url=https://discord.com/app", {
        status: 200,
        headers: { "content-type": "text/plain", "access-control-allow-origin": "*" },
      });
    }

    let target;
    try {
      target = new URL(rawTarget);
      if (target.protocol !== "http:" && target.protocol !== "https:") {
        return new Response("Blocked protocol", { status: 400 });
      }
    } catch {
      return new Response("Invalid ?url= target", { status: 400 });
    }

    // Full WebSocket passthrough (Discord gateway, voice/chat sockets)
    if (request.headers.get("Upgrade") === "websocket") {
      return fetch(target.toString(), request);
    }

    const headers = new Headers(request.headers);
    headers.set("Host", target.host);
    headers.set("Origin", target.origin);
    headers.set("Referer", target.origin + "/");

    const upstream = await fetch(target.toString(), {
      method: request.method,
      headers,
      body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
      redirect: "follow",
    });

    const outHeaders = new Headers(upstream.headers);
    outHeaders.delete("x-frame-options");
    outHeaders.delete("content-security-policy");
    outHeaders.delete("content-security-policy-report-only");
    outHeaders.set("access-control-allow-origin", "*");
    outHeaders.set("access-control-allow-headers", "*");
    outHeaders.set("x-lux-proxy", "1");
    outHeaders.set("x-lux-final-url", upstream.url || target.toString());

    return new Response(upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
  },
};`;

export function encodeUltravioletXor(plainUrl: string): string {
  if (!plainUrl) return '';
  let out = '';
  for (let i = 0; i < plainUrl.length; i++) {
    const code = plainUrl.charCodeAt(i);
    out += i % 2 === 1 ? String.fromCharCode(code ^ 2) : plainUrl[i];
  }
  return encodeURIComponent(out);
}

export function decodeUltravioletXor(encodedUrl: string): string {
  if (!encodedUrl) return '';
  const decoded = decodeURIComponent(encodedUrl);
  let out = '';
  for (let i = 0; i < decoded.length; i++) {
    const code = decoded.charCodeAt(i);
    out += i % 2 === 1 ? String.fromCharCode(code ^ 2) : decoded[i];
  }
  return out;
}

export function encodeScramjetUrl(plainUrl: string): string {
  return `/scramjet/${encodeURIComponent(plainUrl)}`;
}

export function decodeScramjetUrl(routePath: string): string {
  const prefix = '/scramjet/';
  const raw = routePath.startsWith(prefix) ? routePath.slice(prefix.length) : routePath;
  return decodeURIComponent(raw);
}

export function buildTargetUrl(
  rawInput: string,
  searchEngine: SearchEngineType = 'duckduckgo',
): { kind: 'url' | 'search'; displayTitle: string; targetUrl: string } | null {
  const input = rawInput.trim();
  if (!input) return null;

  if (/^https?:\/\//i.test(input)) {
    return {
      kind: 'url',
      displayTitle: input.replace(/^https?:\/\//i, ''),
      targetUrl: input,
    };
  }

  const looksLikeDomain =
    /^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(input) && !input.includes(' ');
  if (looksLikeDomain) {
    return {
      kind: 'url',
      displayTitle: input,
      targetUrl: `https://${input}`,
    };
  }

  const engine = SEARCH_ENGINE_TEMPLATES[searchEngine] ?? SEARCH_ENGINE_TEMPLATES.duckduckgo;
  return {
    kind: 'search',
    displayTitle: `${input} — ${engine.label}`,
    targetUrl: engine.template.replace('{q}', encodeURIComponent(input)),
  };
}

export function routeThroughProxyEngine(
  targetUrl: string,
  options: {
    engine: ProxyEngineType;
    customProxyUrl?: string;
    swActive?: boolean;
    builtinBackendOnline?: boolean;
    preferCustomForInteractive?: boolean;
    useGateway?: boolean;
  },
): {
  frameUrl: string;
  routedMode: ProxyEngineType;
  usesServiceWorker: boolean;
  useRelayFailover: boolean;
  usesGateway?: boolean;
} {
  const {
    engine,
    customProxyUrl = '',
    swActive = false,
    builtinBackendOnline = true,
    preferCustomForInteractive = false,
    useGateway = false,
  } = options;

  if ((engine === 'custom' || preferCustomForInteractive) && customProxyUrl.trim()) {
    const frameUrl = resolveCustomProxyUrl(targetUrl, customProxyUrl);
    if (!frameUrl) {
      return {
        frameUrl: '',
        routedMode: 'custom',
        usesServiceWorker: false,
        useRelayFailover: false,
      };
    }
    return {
      frameUrl,
      routedMode: 'custom',
      usesServiceWorker: false,
      useRelayFailover: false,
    };
  }

  if (engine === 'ultraviolet') {
    if (swActive && builtinBackendOnline) {
      return {
        frameUrl: `/uv/service/${encodeUltravioletXor(targetUrl)}`,
        routedMode: 'ultraviolet',
        usesServiceWorker: true,
        useRelayFailover: false,
      };
    }
    if (useGateway && builtinBackendOnline) {
      const gwUrl = encodeGatewayPath(targetUrl);
      if (gwUrl) {
        return {
          frameUrl: gwUrl,
          routedMode: 'ultraviolet',
          usesServiceWorker: false,
          useRelayFailover: false,
          usesGateway: true,
        };
      }
    }
    return {
      frameUrl: '',
      routedMode: 'ultraviolet',
      usesServiceWorker: false,
      useRelayFailover: true,
    };
  }

  if (engine === 'scramjet') {
    if (swActive && builtinBackendOnline) {
      return {
        frameUrl: encodeScramjetUrl(targetUrl),
        routedMode: 'scramjet',
        usesServiceWorker: true,
        useRelayFailover: false,
      };
    }
    if (useGateway && builtinBackendOnline) {
      const gwUrl = encodeGatewayPath(targetUrl);
      if (gwUrl) {
        return {
          frameUrl: gwUrl,
          routedMode: 'scramjet',
          usesServiceWorker: false,
          useRelayFailover: false,
          usesGateway: true,
        };
      }
    }
    return {
      frameUrl: '',
      routedMode: 'scramjet',
      usesServiceWorker: false,
      useRelayFailover: true,
    };
  }

  if (useGateway && builtinBackendOnline) {
    const gwUrl = encodeGatewayPath(targetUrl);
    if (gwUrl) {
      return {
        frameUrl: gwUrl,
        routedMode: engine,
        usesServiceWorker: false,
        useRelayFailover: false,
        usesGateway: true,
      };
    }
  }

  return {
    frameUrl: '',
    routedMode: engine,
    usesServiceWorker: false,
    useRelayFailover: true,
  };
}

export { decodeGatewayPath, encodeGatewayPath };

export function rewriteHtmlForProxyFrame(rawHtml: string, targetUrl: string): string {
  let baseHref = targetUrl;
  try {
    baseHref = new URL(targetUrl).toString();
  } catch {
    baseHref = targetUrl;
  }

  let html = rawHtml;
  html = html.replace(
    /<meta[^>]+http-equiv=["']?(Content-Security-Policy|X-Frame-Options)["']?[^>]*>/gi,
    '',
  );
  html = html.replace(/<base\s+[^>]*>/gi, '');
  html = html.replace(/(<(?:a|form)\b[^>]*\btarget=)["']?(_top|_parent|_blank)["']?/gi, '$1"_self"');

  const escapedBase = baseHref.replace(/"/g, '&quot;');
  const sandboxEnvShim = `<script>
(function() {
  try {
    var cookieJar = '';
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function() { return cookieJar; },
      set: function(v) { cookieJar = String(v || ''); }
    });
  } catch (e) {}
  try {
    void window.localStorage;
  } catch (e) {
    try {
      var memStore = {};
      var fakeStorage = {
        getItem: function(k) { return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null; },
        setItem: function(k, v) { memStore[String(k)] = String(v); },
        removeItem: function(k) { delete memStore[String(k)]; },
        clear: function() { memStore = {}; },
        key: function(i) { return Object.keys(memStore)[i] || null; },
        get length() { return Object.keys(memStore).length; }
      };
      Object.defineProperty(window, 'localStorage', { configurable: true, value: fakeStorage });
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: fakeStorage });
    } catch (e2) {}
  }
})();
</script>`;
  const headInject = `<base href="${escapedBase}" target="_self">\n<meta name="referrer" content="no-referrer">\n${sandboxEnvShim}`;

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${headInject}`);
  } else {
    html = `<!doctype html><html><head>${headInject}</head><body>${html}</body></html>`;
  }

  const navBridgeScript = `
<script>
(function() {
  var BASE_URL = ${JSON.stringify(baseHref)};
  try {
    var origPush = history.pushState;
    var origReplace = history.replaceState;
    history.pushState = function(state, title, url) {
      try { return origPush.call(history, state, title, url); } catch (e) {}
    };
    history.replaceState = function(state, title, url) {
      try { return origReplace.call(history, state, title, url); } catch (e) {}
    };
  } catch (e) {}

  function resolveUrl(raw) {
    try { return new URL(raw, BASE_URL).toString(); } catch (e) { return null; }
  }

  document.addEventListener('click', function(ev) {
    var el = ev.target;
    while (el && el.tagName !== 'A') el = el.parentElement;
    if (!el) return;
    var href = el.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) return;
    ev.preventDefault();
    var resolved = resolveUrl(href);
    if (resolved) {
      window.parent.postMessage({ type: 'lux-proxy-navigate', url: resolved }, '*');
    }
  }, true);

  document.addEventListener('submit', function(ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    var action = form.getAttribute('action') || BASE_URL;
    var resolved = resolveUrl(action);
    if (!resolved) return;
    if (method === 'GET' || resolved.indexOf('duckduckgo.com') !== -1) {
      ev.preventDefault();
      try {
        var u = new URL(resolved);
        var fd = new FormData(form);
        fd.forEach(function(val, key) {
          if (typeof val === 'string') u.searchParams.set(key, val);
        });
        window.parent.postMessage({ type: 'lux-proxy-navigate', url: u.toString() }, '*');
      } catch (e) {}
    }
  }, true);
})();
</script>`;

  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, `${navBridgeScript}\n</body>`);
  } else {
    html += navBridgeScript;
  }

  return html;
}

export function buildRelayRequestUrl(relayTemplate: string, targetUrl: string): string {
  const clean = relayTemplate.trim();
  const encoded = encodeURIComponent(targetUrl);
  if (clean.includes('{url}')) {
    return clean.replace('{url}', encoded);
  }
  if (clean.includes('?url=') || clean.includes('&url=')) {
    return `${clean}${encoded}`;
  }
  if (/^https?:\/\//i.test(clean)) {
    const sep = clean.includes('?') ? '&' : '?';
    return `${clean}${sep}url=${encoded}`;
  }
  return `${clean}${encoded}`;
}

export interface RelayAttemptDiagnostic {
  label: string;
  ok: boolean;
  status?: number;
  latencyMs: number;
  reason?: string;
}

export function buildRelayCandidateList(
  targetUrl: string,
  corsRelayTemplate: string,
  options?: {
    includeBuiltinBackend?: boolean;
    cloudNodes?: CloudProxyNode[];
  },
): Array<{ id: string; label: string; url: string; requireHeader: boolean }> {
  const includeBuiltinBackend = options?.includeBuiltinBackend ?? true;
  const cloudNodes = options?.cloudNodes ?? [];
  const candidates: Array<{ id: string; label: string; url: string; requireHeader: boolean }> = [];
  const userRelay = corsRelayTemplate.trim();

  if (userRelay && !userRelay.startsWith('/api/proxy')) {
    candidates.push({
      id: 'custom-relay',
      label: 'Configured Relay',
      url: buildRelayRequestUrl(userRelay, targetUrl),
      requireHeader: false,
    });
  }

  const activeHttpNodes = [...cloudNodes]
    .filter(
      (n) =>
        n.enabled &&
        (n.kind === 'firebase-proxy' || n.kind === 'worker' || n.kind === 'cors-relay') &&
        /^https?:\/\//i.test(n.url),
    )
    .sort((a, b) => a.priority - b.priority);

  for (const node of activeHttpNodes) {
    const candidateUrl = buildRelayRequestUrl(node.url, targetUrl);
    if (!candidates.some((c) => c.url === candidateUrl)) {
      candidates.push({
        id: `cloud-${node.id}`,
        label: `Cloud · ${node.label}`,
        url: candidateUrl,
        requireHeader: false,
      });
    }
  }

  if (includeBuiltinBackend) {
    candidates.push({
      id: 'builtin',
      label: 'Built-in Relay',
      url: `/api/proxy?url=${encodeURIComponent(targetUrl)}`,
      requireHeader: true,
    });
  }

  for (const preset of CORS_RELAY_PRESETS) {
    if (preset.id === 'builtin') continue;
    const candidateUrl = buildRelayRequestUrl(preset.template, targetUrl);
    if (!candidates.some((c) => c.url === candidateUrl)) {
      candidates.push({
        id: preset.id,
        label: preset.label,
        url: candidateUrl,
        requireHeader: false,
      });
    }
  }

  return candidates;
}

export async function fetchProxiedPageHtml(
  targetUrl: string,
  corsRelayTemplate: string,
  timeoutPerEndpointMs = DEFAULT_RELAY_TIMEOUT_MS,
  options?: {
    includeBuiltinBackend?: boolean;
    cloudNodes?: CloudProxyNode[];
  },
): Promise<{
  ok: boolean;
  html: string;
  finalUrl: string;
  via: string;
  latencyMs: number;
  speedState: EndpointHealthState;
  attempts: RelayAttemptDiagnostic[];
  error?: string;
}> {
  const includeBuiltinBackend =
    options?.includeBuiltinBackend ?? !isStaticGithubPagesHost();
  const candidates = buildRelayCandidateList(targetUrl, corsRelayTemplate, {
    includeBuiltinBackend,
    cloudNodes: options?.cloudNodes,
  });
  const attempts: RelayAttemptDiagnostic[] = [];
  let lastError = 'All configured relays timed out or blocked this destination.';

  for (const candidate of candidates) {
    const started = Date.now();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutPerEndpointMs);
      const res = await fetch(candidate.url, { signal: ctrl.signal });
      clearTimeout(timer);
      const latencyMs = Date.now() - started;

      if (candidate.requireHeader && res.headers.get('X-Lux-Proxy') !== '1') {
        attempts.push({
          label: candidate.label,
          ok: false,
          status: res.status,
          latencyMs,
          reason: 'Static host without backend relay',
        });
        continue;
      }

      if (!res.ok) {
        const reason = `HTTP ${res.status}`;
        attempts.push({ label: candidate.label, ok: false, status: res.status, latencyMs, reason });
        lastError = `${candidate.label} returned ${reason}`;
        continue;
      }

      let text = await res.text();
      if (candidate.url.includes('api.allorigins.win/get')) {
        try {
          const wrapped = JSON.parse(text) as { contents?: string };
          if (typeof wrapped?.contents === 'string') {
            text = wrapped.contents;
          }
        } catch {
          // keep raw text fallback
        }
      }
      if (!text.trim()) {
        const reason = 'Empty response body';
        attempts.push({ label: candidate.label, ok: false, status: res.status, latencyMs, reason });
        lastError = `${candidate.label} returned an empty response`;
        continue;
      }

      const finalUrl = res.headers.get('X-Lux-Final-Url') || targetUrl;
      attempts.push({ label: candidate.label, ok: true, status: res.status, latencyMs });
      return {
        ok: true,
        html: rewriteHtmlForProxyFrame(text, finalUrl),
        finalUrl,
        via: candidate.label,
        latencyMs,
        speedState: latencyMs <= 700 ? 'connected' : 'slow',
        attempts,
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      const reason =
        err instanceof Error && err.name === 'AbortError'
          ? `Timed out (${timeoutPerEndpointMs}ms)`
          : err instanceof Error
            ? err.message
            : 'Blocked or unreachable';
      attempts.push({ label: candidate.label, ok: false, latencyMs, reason });
      lastError = `${candidate.label}: ${reason}`;
    }
  }

  return {
    ok: false,
    html: '',
    finalUrl: targetUrl,
    via: 'none',
    latencyMs: 0,
    speedState: 'needs-backend',
    attempts,
    error: lastError,
  };
}

export function buildAboutBlankCloakHtml(
  targetUrl: string,
  cloakTitle = 'My Drive - Google Drive',
): string {
  const safeTitle = cloakTitle.replace(/[<>&"']/g, '');
  const safeUrl = targetUrl.replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #040406; }
    iframe { border: none; width: 100vw; height: 100vh; display: block; }
  </style>
</head>
<body>
  <iframe src="${safeUrl}" allowfullscreen referrerpolicy="no-referrer"></iframe>
</body>
</html>`;
}

export function launchHtmlInAboutBlank(
  htmlContent: string,
  cloakTitle = 'My Drive - Google Drive',
): boolean {
  try {
    const win = window.open('about:blank', '_blank');
    if (!win) return false;
    const safeTitle = cloakTitle.replace(/[<>&"']/g, '');
    const withTitle = /<title>[\s\S]*?<\/title>/i.test(htmlContent)
      ? htmlContent.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      : htmlContent.replace(/<head[^>]*>/i, (m) => `${m}<title>${safeTitle}</title>`);
    win.document.open();
    win.document.write(withTitle);
    win.document.close();
    return true;
  } catch {
    return false;
  }
}

export function launchInAboutBlank(
  targetUrl: string,
  cloakTitle = 'My Drive - Google Drive',
): boolean {
  try {
    const resolvedTarget =
      targetUrl.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${targetUrl}`
        : targetUrl;
    const win = window.open('about:blank', '_blank');
    if (!win) return false;
    win.document.open();
    win.document.write(buildAboutBlankCloakHtml(resolvedTarget, cloakTitle));
    win.document.close();
    return true;
  } catch {
    return false;
  }
}

export interface TransportStatus {
  swRegistered: boolean;
  swControlling: boolean;
  transportReachable: boolean;
  builtinRelayOnline: boolean;
  cloudPoolActive: boolean;
  isStaticHost: boolean;
  healthState: EndpointHealthState;
  modeLabel: string;
  endpoints: EndpointProbeResult[];
}

function classifyLatencyState(latencyMs: number): EndpointHealthState {
  return latencyMs <= 700 ? 'connected' : 'slow';
}

function probeWebSocketEndpoint(
  wsUrl: string,
  timeoutMs = 2200,
): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  return new Promise((resolve) => {
    const started = Date.now();
    if (typeof WebSocket === 'undefined') {
      resolve({ ok: false, latencyMs: 0, detail: 'WebSocket unavailable' });
      return;
    }

    let settled = false;
    let ws: WebSocket | null = null;
    const finish = (ok: boolean, detail: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      resolve({ ok, latencyMs: Date.now() - started, detail });
    };

    const timer = setTimeout(() => finish(false, 'Timed out (2.2s)'), timeoutMs);
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => finish(true, 'Socket open');
      ws.onerror = () => finish(false, 'Blocked or needs live node');
    } catch {
      finish(false, 'Invalid socket URL');
    }
  });
}

async function checkBuiltinHealthFallback(
  id: string,
  label: string,
  template: string,
  started: number,
): Promise<EndpointProbeResult | null> {
  try {
    const healthRes = await fetch('/api/health');
    const healthCt = healthRes.headers.get('content-type') || '';
    if (healthRes.ok && healthCt.includes('application/json')) {
      const hData = (await healthRes.json()) as { ok?: boolean; gateway?: boolean };
      if (hData.ok && hData.gateway) {
        const hLatency = Date.now() - started;
        const state = classifyLatencyState(hLatency);
        return {
          id,
          label,
          kind: 'builtin',
          url: template,
          status: state,
          latencyMs: hLatency,
          detail: `${formatHealthStateLabel(state)} · Full Gateway & WS`,
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function probeSingleCorsRelay(
  id: string,
  label: string,
  template: string,
  kind: 'builtin' | 'cors-relay' | 'firebase-proxy' = 'cors-relay',
): Promise<EndpointProbeResult> {
  const started = Date.now();
  const testTarget = 'https://example.com/';
  const isBuiltin = template.startsWith('/api/proxy');
  const probeUrl = isBuiltin ? '/api/proxy/probe' : buildRelayRequestUrl(template, testTarget);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), isBuiltin ? 5000 : 2200);
    const res = await fetch(probeUrl, { signal: ctrl.signal });
    clearTimeout(timer);
    const latencyMs = Date.now() - started;

    if (isBuiltin) {
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        const fallbackRes = await checkBuiltinHealthFallback(id, label, template, started);
        if (fallbackRes) return fallbackRes;
        return {
          id,
          label,
          kind: 'builtin',
          url: template,
          status: 'needs-backend',
          latencyMs: null,
          detail: 'Static host · Needs backend',
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        service?: string;
        gateway?: boolean;
      };
      if (data.service !== 'lux-builtin-relay' || !data.ok) {
        const fallbackRes = await checkBuiltinHealthFallback(id, label, template, started);
        if (fallbackRes) return fallbackRes;
        return {
          id,
          label,
          kind: 'builtin',
          url: template,
          status: 'needs-backend',
          latencyMs: null,
          detail: 'Needs backend relay',
        };
      }
      const finalLatency = data.latencyMs ?? latencyMs;
      const state = classifyLatencyState(finalLatency);
      return {
        id,
        label,
        kind: 'builtin',
        url: template,
        status: state,
        latencyMs: finalLatency,
        detail: `${formatHealthStateLabel(state)} · ${data.gateway ? 'Full Gateway & WS' : 'Outbound ready'}`,
      };
    }

    if (!res.ok) {
      return {
        id,
        label,
        kind,
        url: template,
        status: 'needs-backend',
        latencyMs,
        detail: `Blocked (HTTP ${res.status})`,
      };
    }

    const body = await res.text();
    const valid = body.toLowerCase().includes('example domain');
    if (!valid) {
      return {
        id,
        label,
        kind,
        url: template,
        status: 'needs-backend',
        latencyMs,
        detail: 'Blocked / unexpected payload',
      };
    }

    const state = classifyLatencyState(latencyMs);
    return {
      id,
      label,
      kind,
      url: template,
      status: state,
      latencyMs,
      detail: `${formatHealthStateLabel(state)} · Relay online`,
    };
  } catch (err) {
    if (isBuiltin) {
      const fallbackRes = await checkBuiltinHealthFallback(id, label, template, started);
      if (fallbackRes) return fallbackRes;
    }
    return {
      id,
      label,
      kind: isBuiltin ? 'builtin' : kind,
      url: template,
      status: 'needs-backend',
      latencyMs: null,
      detail:
        err instanceof Error && err.name === 'AbortError'
          ? 'Timed out (2.2s)'
          : 'Blocked / needs backend',
    };
  }
}

export async function probeAllEndpoints(
  corsRelayUrl: string,
  wispUrl: string,
  swState?: { swRegistered: boolean; swControlling: boolean },
  cloudNodes: CloudProxyNode[] = [],
): Promise<EndpointProbeResult[]> {
  const staticHost = isStaticGithubPagesHost();
  const builtinTask: Promise<EndpointProbeResult> = staticHost
    ? Promise.resolve({
        id: 'builtin',
        label: 'Direct Backend Relay',
        kind: 'builtin',
        url: '/api/proxy?url={url}',
        status: 'needs-backend',
        latencyMs: null,
        detail: 'Static host · Edge relays active',
      })
    : probeSingleCorsRelay('builtin', 'Direct Backend Relay', '/api/proxy?url={url}', 'builtin');

  const trimmedWisp = wispUrl.trim();
  const wispTask: Promise<EndpointProbeResult> = (async () => {
    if (trimmedWisp.startsWith('wss://') || trimmedWisp.startsWith('ws://')) {
      const wsRes = await probeWebSocketEndpoint(trimmedWisp, 2200);
      const state: EndpointHealthState = wsRes.ok
        ? classifyLatencyState(wsRes.latencyMs)
        : 'needs-backend';
      return {
        id: 'active-wisp',
        label: 'Wisp / Bare Socket',
        kind: 'wisp',
        url: trimmedWisp,
        status: state,
        latencyMs: wsRes.ok ? wsRes.latencyMs : null,
        detail: wsRes.ok ? `${formatHealthStateLabel(state)} · ${wsRes.detail}` : wsRes.detail,
      };
    }
    if (trimmedWisp.startsWith('https://')) {
      const started = Date.now();
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2200);
        const res = await fetch(trimmedWisp, { mode: 'cors', signal: ctrl.signal });
        clearTimeout(timer);
        const latencyMs = Date.now() - started;
        const state: EndpointHealthState = res.ok
          ? classifyLatencyState(latencyMs)
          : 'needs-backend';
        return {
          id: 'active-bare',
          label: 'Wisp / Bare Socket',
          kind: 'bare',
          url: trimmedWisp,
          status: state,
          latencyMs: res.ok ? latencyMs : null,
          detail: res.ok ? `${formatHealthStateLabel(state)} · Bare ready` : `Blocked (${res.status})`,
        };
      } catch {
        return {
          id: 'active-bare',
          label: 'Wisp / Bare Socket',
          kind: 'bare',
          url: trimmedWisp,
          status: 'needs-backend',
          latencyMs: null,
          detail: 'Blocked / needs live node',
        };
      }
    }
    return {
      id: 'active-wisp',
      label: 'Wisp / Bare Socket',
      kind: 'wisp',
      url: 'Not set',
      status: 'needs-backend',
      latencyMs: null,
      detail: 'No endpoint configured',
    };
  })();

  const activeCloudRelay = cloudNodes
    .filter(
      (n) =>
        n.enabled &&
        (n.kind === 'firebase-proxy' || n.kind === 'worker' || n.kind === 'cors-relay') &&
        /^https?:\/\//i.test(n.url),
    )
    .sort((a, b) => a.priority - b.priority)[0];

  const cloudTask: Promise<EndpointProbeResult> = activeCloudRelay
    ? probeSingleCorsRelay(
        `cloud-${activeCloudRelay.id}`,
        `Firebase Proxy · ${activeCloudRelay.label}`,
        activeCloudRelay.url,
        'firebase-proxy',
      )
    : Promise.resolve({
        id: 'cloud-proxy-pool',
        label: 'Firebase Cloud Proxy',
        kind: 'firebase-proxy',
        url: 'firestore://proxyNodes',
        status: 'ready',
        latencyMs: null,
        detail: 'Cloud relay standby',
      });

  const [builtinRes, wispRes, cloudRes] = await Promise.all([builtinTask, wispTask, cloudTask]);

  const swEndpoint: EndpointProbeResult = {
    id: 'sw-bridge',
    label: 'Offline Cache Bridge',
    kind: 'builtin',
    url: './sw.js',
    status: swState?.swRegistered ? 'ready' : 'needs-backend',
    latencyMs: swState?.swControlling ? 1 : swState?.swRegistered ? 2 : null,
    detail: swState?.swControlling
      ? 'Ready · Controlling scope'
      : swState?.swRegistered
        ? 'Ready · Registered'
        : 'Standard relay mode',
  };

  const trimmedCustom = corsRelayUrl.trim();
  const isCustomExternal =
    Boolean(trimmedCustom) && !trimmedCustom.startsWith('/api/proxy');

  let failoverRelayRes: EndpointProbeResult;
  if (isCustomExternal) {
    failoverRelayRes = await probeSingleCorsRelay(
      'custom-relay',
      'Custom Proxy Relay',
      trimmedCustom,
    );
  } else if (
    builtinRes.status !== 'connected' &&
    builtinRes.status !== 'fast' &&
    builtinRes.status !== 'slow'
  ) {
    const publicResults = await Promise.all(
      CORS_RELAY_PRESETS.filter((p) => p.id !== 'builtin').map((p) =>
        probeSingleCorsRelay(p.id, p.label, p.template),
      ),
    );
    const activePublic = publicResults.find(
      (r) => r.status === 'connected' || r.status === 'fast' || r.status === 'slow',
    );
    failoverRelayRes =
      activePublic ?? {
        id: 'failover-pool',
        label: 'Public Relay Failover',
        kind: 'cors-relay',
        url: 'public-failover',
        status: 'needs-backend',
        latencyMs: null,
        detail: 'Blocked · Use custom proxy or about:blank',
      };
  } else {
    failoverRelayRes = {
      id: 'failover-pool',
      label: 'Public Relay Failover',
      kind: 'cors-relay',
      url: 'public-failover',
      status: 'ready',
      latencyMs: builtinRes.latencyMs,
      detail: 'Ready · Auto failover standby',
    };
  }

  return [builtinRes, cloudRes, wispRes, swEndpoint, failoverRelayRes];
}

export async function initializeProxyTransport(
  wispUrl: string,
  corsRelayUrl = '/api/proxy?url={url}',
  cloudNodes: CloudProxyNode[] = [],
): Promise<TransportStatus> {
  let swRegistered = false;
  let swControlling = false;
  if (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    !isStaticGithubPagesHost()
  ) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      swRegistered = Boolean(reg.active || reg.installing || reg.waiting);
      swControlling = Boolean(navigator.serviceWorker.controller);
    } catch {
      swRegistered = false;
      swControlling = false;
    }
  }

  const endpoints = await probeAllEndpoints(
    corsRelayUrl,
    wispUrl,
    { swRegistered, swControlling },
    cloudNodes,
  );
  const builtinEp = endpoints.find((e) => e.id === 'builtin');
  const cloudEp = endpoints.find((e) => e.kind === 'firebase-proxy');
  const wispEp = endpoints.find((e) => e.id === 'active-wisp' || e.id === 'active-bare');
  const relayEp = endpoints.find(
    (e) =>
      e.kind === 'cors-relay' &&
      (e.status === 'connected' || e.status === 'fast' || e.status === 'slow' || e.status === 'ready'),
  );

  const isHealthy = (s?: EndpointHealthState) =>
    s === 'connected' || s === 'fast' || s === 'slow';

  const builtinRelayOnline = isHealthy(builtinEp?.status);
  const cloudPoolActive = isHealthy(cloudEp?.status);
  const transportReachable = isHealthy(wispEp?.status);
  const isStaticHost = !builtinRelayOnline;

  let healthState: EndpointHealthState = 'needs-backend';
  let modeLabel = 'Blocked / Needs Backend';

  if (builtinRelayOnline && builtinEp) {
    healthState = builtinEp.status;
    modeLabel = `${formatHealthStateLabel(builtinEp.status)} · ${builtinEp.latencyMs ?? 0}ms`;
  } else if (cloudPoolActive && cloudEp) {
    healthState = cloudEp.status;
    modeLabel = `${formatHealthStateLabel(cloudEp.status)} · Cloud Proxy (${cloudEp.latencyMs ?? 0}ms)`;
  } else if (relayEp && isHealthy(relayEp.status)) {
    healthState = relayEp.status;
    modeLabel = `${formatHealthStateLabel(relayEp.status)} · Edge Relay (${relayEp.latencyMs ?? 0}ms)`;
  } else if (transportReachable && wispEp) {
    healthState = 'ready';
    modeLabel = `Ready · Wisp (${wispEp.latencyMs ?? 0}ms)`;
  } else if (relayEp?.status === 'ready') {
    healthState = 'ready';
    modeLabel = 'Ready · Failover Standby';
  }

  return {
    swRegistered,
    swControlling,
    transportReachable,
    builtinRelayOnline,
    cloudPoolActive,
    isStaticHost,
    healthState,
    modeLabel,
    endpoints,
  };
}
