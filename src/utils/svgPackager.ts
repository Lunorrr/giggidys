export interface StandaloneSvgBundleInput {
  title?: string;
  cssText: string;
  jsCode: string;
  fontHref?: string;
}

const DEFAULT_FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700;800&family=JetBrains+Mono:wght@400;500&family=Manrope:wght@400;500;600;700&family=Satisfy&display=swap';

function toUtf8Base64(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64');
}

function sanitizeXmlText(value: string): string {
  return value.replace(/[<>&"']/g, (ch) => {
    switch (ch) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case '"':
        return '&quot;';
      case "'":
        return '&apos;';
      default:
        return ch;
    }
  });
}

export function buildStandaloneHtmlForSvg(input: StandaloneSvgBundleInput): string {
  const title = sanitizeXmlText(input.title?.trim() || 'Lux Unblocker');
  const fontHref = input.fontHref?.trim() || DEFAULT_FONT_HREF;
  const safeCss = input.cssText.replace(/<\/style/gi, '<\\/style');
  const jsB64 = toUtf8Base64(input.jsCode);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="${fontHref}" rel="stylesheet" />
    <style>${safeCss}</style>
  </head>
  <body style="background:#000000;color:#f8faff;">
    <div id="root"></div>
    <script>window.__LUX_STATIC_RUNTIME__=true;</script>
    <script type="module">
      const b64 = "${jsB64}";
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript;charset=utf-8' }));
      await import(blobUrl);
    </script>
  </body>
</html>`;
}

export function wrapHtmlInStandaloneSvg(htmlDocument: string, title = 'Lux Unblocker'): string {
  const safeTitle = sanitizeXmlText(title);
  const htmlB64 = toUtf8Base64(htmlDocument);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="background:#050506;">
  <title>${safeTitle}</title>
  <rect width="100%" height="100%" fill="#050506"/>
  <foreignObject x="0" y="0" width="100%" height="100%">
    <div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;width:100vw;height:100vh;overflow:hidden;background:#050506;">
      <iframe id="lux-svg-host" title="${safeTitle}" style="width:100%;height:100%;border:0;display:block;background:#050506;" allow="autoplay; fullscreen; encrypted-media; clipboard-write; microphone; gamepad"></iframe>
    </div>
  </foreignObject>
  <script type="application/ecmascript"><![CDATA[
    (function () {
      var b64 = "${htmlB64}";
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var html = new TextDecoder('utf-8').decode(bytes);
      var frame = document.getElementById('lux-svg-host');
      if (!frame) return;
      if ('srcdoc' in frame) {
        frame.srcdoc = html;
      } else {
        var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        frame.src = URL.createObjectURL(blob);
      }
    })();
  ]]></script>
</svg>
`;
}

/**
 * Single-pass Base64 packager for production luxv2.svg:
 * Avoids double-Base64 bloat while keeping JS/CSS strictly lossless inside CDATA.
 */
export function buildSelfContainedAppSvg(input: StandaloneSvgBundleInput): string {
  const title = sanitizeXmlText(input.title?.trim() || 'Lux Unblocker');
  const fontHref = input.fontHref?.trim() || DEFAULT_FONT_HREF;
  const safeCss = input.cssText.replace(/<\/style/gi, '<\\/style');
  const cssB64 = toUtf8Base64(safeCss);
  const jsB64 = toUtf8Base64(input.jsCode);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="background:#050506;">
  <title>${title}</title>
  <rect width="100%" height="100%" fill="#050506"/>
  <foreignObject x="0" y="0" width="100%" height="100%">
    <div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;width:100vw;height:100vh;overflow:hidden;background:#050506;">
      <iframe id="lux-svg-host" title="${title}" style="width:100%;height:100%;border:0;display:block;background:#050506;" allow="autoplay; fullscreen; encrypted-media; clipboard-write; microphone; gamepad"></iframe>
    </div>
  </foreignObject>
  <script type="application/ecmascript"><![CDATA[
    (function () {
      function b64ToBytes(b64) {
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      }
      var cssText = new TextDecoder('utf-8').decode(b64ToBytes("${cssB64}"));
      var jsBytes = b64ToBytes("${jsB64}");
      var jsBlobUrl = URL.createObjectURL(new Blob([jsBytes], { type: 'text/javascript;charset=utf-8' }));
      var html = '<!doctype html><html lang="en"><head>'
        + '<meta charset="UTF-8" />'
        + '<meta name="viewport" content="width=device-width, initial-scale=1.0" />'
        + '<title>${title}</title>'
        + '<link rel="preconnect" href="https://fonts.googleapis.com" />'
        + '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />'
        + '<link href="${fontHref}" rel="stylesheet" />'
        + '<style>' + cssText + '</style>'
        + '</head><body style="background:#000000;color:#f8faff;">'
        + '<div id="root"></div>'
        + '<script>window.__LUX_STATIC_RUNTIME__=true;<\/script>'
        + '<script type="module" src="' + jsBlobUrl + '"><\/script>'
        + '</body></html>';
      var frame = document.getElementById('lux-svg-host');
      if (!frame) return;
      if ('srcdoc' in frame) {
        frame.srcdoc = html;
      } else {
        frame.src = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      }
    })();
  ]]></script>
</svg>
`;
}
