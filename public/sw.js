// Lux Unblocker v5.1.1 Service Worker (Ultraviolet / Scramjet Relay Bridge)
const CACHE_VERSION = 'lux-sw-v5.1.1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function decodeUvXor(encoded) {
  const decoded = decodeURIComponent(encoded);
  let out = '';
  for (let i = 0; i < decoded.length; i++) {
    const c = decoded.charCodeAt(i);
    out += i % 2 === 1 ? String.fromCharCode(c ^ 2) : decoded[i];
  }
  return out;
}

function rewriteSwHtml(rawHtml, targetUrl) {
  let html = rawHtml.replace(
    /<meta[^>]+http-equiv=["']?(Content-Security-Policy|X-Frame-Options|Refresh)["']?[^>]*>/gi,
    '',
  );
  html = html.replace(/<base\s+[^>]*>/gi, '');
  const escapedBase = targetUrl.replace(/"/g, '&quot;');
  const headInject = `<base href="${escapedBase}" target="_self"><meta name="referrer" content="no-referrer">`;
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${headInject}`);
  } else {
    html = `<!doctype html><html><head>${headInject}</head><body>${html}</body></html>`;
  }
  return html;
}

async function tunnelTargetUrl(targetUrl) {
  try {
    const res = await fetch(`/api/proxy?url=${encodeURIComponent(targetUrl)}`);
    if (!res.ok) {
      throw new Error(`Relay HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') || 'text/html; charset=utf-8';
    const finalUrl = res.headers.get('X-Lux-Final-Url') || targetUrl;

    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      const text = await res.text();
      return new Response(rewriteSwHtml(text, finalUrl), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    const buf = await res.arrayBuffer();
    return new Response(buf, {
      status: res.status,
      headers: { 'Content-Type': contentType },
    });
  } catch (err) {
    const safeTarget = targetUrl.replace(/[<>&"']/g, '');
    const msg = (err && err.message ? String(err.message) : 'Relay unavailable').replace(
      /[<>&"']/g,
      '',
    );
    return new Response(
      `<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>Lux Transport Diagnostic</title>
          <style>
            body { margin:0; font-family: Inter, system-ui, sans-serif; background:#040406; color:#F4F4F6; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }
            .card { max-width:460px; background:#090A0D; border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:24px; }
            h2 { margin:0 0 8px; font-size:16px; font-weight:600; }
            p { margin:0 0 12px; font-size:13px; color:#A1A1AA; line-height:1.5; }
            code { font-family: monospace; color:#F4F4F6; word-break:break-all; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>Transport Endpoint Unavailable</h2>
            <p>Target: <code>${safeTarget}</code></p>
            <p>Reason: ${msg}. Switch to CORS Rewriter or open in about:blank.</p>
          </div>
        </body>
      </html>`,
      {
        status: 502,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      },
    );
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (url.pathname.startsWith('/uv/service/') || url.pathname.startsWith('/scramjet/')) {
    const rawTarget = url.pathname.startsWith('/uv/service/')
      ? decodeUvXor(url.pathname.slice('/uv/service/'.length))
      : decodeURIComponent(url.pathname.slice('/scramjet/'.length));

    if (/^https?:\/\//i.test(rawTarget)) {
      event.respondWith(tunnelTargetUrl(rawTarget));
    }
  }
});
