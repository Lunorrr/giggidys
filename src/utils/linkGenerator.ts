export const JSDELIVR_CDN_HOSTS = [
  'cdn.jsdelivr.net',
  'fastly.jsdelivr.net',
  'gcore.jsdelivr.net',
  'testingcf.jsdelivr.net',
  'quantil.jsdelivr.net',
] as const;

export type JsDelivrMirrorHost = (typeof JSDELIVR_CDN_HOSTS)[number];

export interface JsDelivrBatchOptions {
  ownerRepo: string;
  ref?: string;
  entryPath?: string;
  count?: number;
  includeDistAndPublic?: boolean;
  includeCacheBusters?: boolean;
  includePurgeUrls?: boolean;
}

export interface GeneratedCdnLink {
  id: string;
  mirror: JsDelivrMirrorHost;
  ref: string;
  path: string;
  url: string;
  purgeUrl: string;
}

export interface GoogleMacroScriptOptions {
  targetUrl: string;
  cloakTitle?: string;
  mode?: 'svg-fetch' | 'iframe-embed';
}

export interface GoogleMacroBatchOptions {
  deploymentIdsRaw: string;
  workspaceDomainsRaw?: string;
  queryParams?: string;
}

export interface GeneratedMacroLink {
  id: string;
  kind: 'consumer' | 'workspace';
  deploymentId: string;
  domain?: string;
  url: string;
}

export const DEFAULT_GITHUB_REPO = 'Lunorrr/giggidy';
export const DEFAULT_ENTRY_PATH = 'public/luxv2.svg';

export type CloakPresetKey = 'drive' | 'docs' | 'canvas' | 'classroom' | 'khan' | 'wikipedia';

export interface CloakTemplateInfo {
  key: CloakPresetKey;
  label: string;
  title: string;
  faviconUrl: string;
  slugPrefixes: string[];
}

export const CLOAK_TEMPLATES: Record<CloakPresetKey, CloakTemplateInfo> = {
  drive: {
    key: 'drive',
    label: 'Google Drive',
    title: 'My Drive - Google Drive',
    faviconUrl: 'https://ssl.gstatic.com/docs/doclist/images/drive_2022q3_32dp.png',
    slugPrefixes: ['drive-folder', 'drive-shared', 'drive-workspace'],
  },
  docs: {
    key: 'docs',
    label: 'Google Docs',
    title: 'Untitled document - Google Docs',
    faviconUrl: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico',
    slugPrefixes: ['docs-notes', 'docs-essay', 'docs-draft'],
  },
  canvas: {
    key: 'canvas',
    label: 'Canvas LMS',
    title: 'Dashboard - Canvas',
    faviconUrl: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico',
    slugPrefixes: ['canvas-course', 'canvas-module', 'canvas-quiz'],
  },
  classroom: {
    key: 'classroom',
    label: 'Classroom',
    title: 'Home - Classroom',
    faviconUrl: 'https://ssl.gstatic.com/classroom/ic_product_classroom_32.png',
    slugPrefixes: ['classroom-unit', 'classroom-stream', 'classroom-task'],
  },
  khan: {
    key: 'khan',
    label: 'Khan Academy',
    title: 'Dashboard | Khan Academy',
    faviconUrl: 'https://cdn.kastatic.org/images/favicon.ico',
    slugPrefixes: ['khan-lesson', 'khan-practice', 'khan-unit'],
  },
  wikipedia: {
    key: 'wikipedia',
    label: 'Wikipedia',
    title: 'Wikipedia, the free encyclopedia',
    faviconUrl: 'https://en.wikipedia.org/static/favicon/wikipedia.ico',
    slugPrefixes: ['wiki-article', 'wiki-reference', 'wiki-archive'],
  },
};

export function normalizeGithubRepoInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const cleaned = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0].trim();
  const repo = parts[1].trim();

  if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(owner) || !/^[a-zA-Z0-9_.-]{1,100}$/.test(repo)) {
    return null;
  }

  return `${owner}/${repo}`;
}

export function normalizeEntryPath(rawPath: string): string {
  const trimmed = rawPath.trim() || DEFAULT_ENTRY_PATH;
  const cleaned = trimmed.replace(/^\/+/, '');
  return cleaned || DEFAULT_ENTRY_PATH;
}

export function normalizeGitRef(rawRef: string): string {
  const cleaned = rawRef.trim().replace(/^@+/, '');
  return cleaned || 'main';
}

export function generateJsDelivrBatch(options: JsDelivrBatchOptions): {
  normalizedRepo: string | null;
  links: GeneratedCdnLink[];
} {
  const normalizedRepo = normalizeGithubRepoInput(options.ownerRepo);
  if (!normalizedRepo) {
    return { normalizedRepo: null, links: [] };
  }

  const primaryRef = normalizeGitRef(options.ref || 'main');
  const basePath = normalizeEntryPath(options.entryPath || DEFAULT_ENTRY_PATH);
  const requestedCount = Math.max(1, Math.min(50, Math.floor(options.count ?? 15)));

  const candidatePaths: string[] = [basePath];
  if (options.includeDistAndPublic !== false) {
    const fileOnly = basePath.split('/').pop() || 'luxv2.svg';
    for (const alt of [
      `public/${fileOnly}`,
      fileOnly,
      `dist/${fileOnly}`,
      'public/promo.html',
      'index.html',
    ]) {
      if (!candidatePaths.includes(alt)) {
        candidatePaths.push(alt);
      }
    }
  }

  const candidateRefs: string[] = [primaryRef];
  for (const extraRef of ['main', 'master', 'latest']) {
    if (!candidateRefs.includes(extraRef)) {
      candidateRefs.push(extraRef);
    }
  }

  const results: GeneratedCdnLink[] = [];
  const seen = new Set<string>();

  const pushLink = (mirror: JsDelivrMirrorHost, ref: string, path: string, query = '') => {
    if (results.length >= requestedCount) return;
    const baseUrl = `https://${mirror}/gh/${normalizedRepo}@${ref}/${path}`;
    const url = query ? `${baseUrl}${query}` : baseUrl;
    if (seen.has(url)) return;
    seen.add(url);
    results.push({
      id: `cdn-${results.length + 1}`,
      mirror,
      ref,
      path,
      url,
      purgeUrl: `https://purge.jsdelivr.net/gh/${normalizedRepo}@${ref}/${path}`,
    });
  };

  for (const mirror of JSDELIVR_CDN_HOSTS) {
    pushLink(mirror, primaryRef, basePath);
  }

  for (const p of candidatePaths) {
    for (const mirror of JSDELIVR_CDN_HOSTS) {
      pushLink(mirror, primaryRef, p);
    }
  }

  for (const r of candidateRefs) {
    for (const p of candidatePaths.slice(0, 3)) {
      for (const mirror of JSDELIVR_CDN_HOSTS) {
        pushLink(mirror, r, p);
      }
    }
  }

  if (options.includeCacheBusters !== false) {
    let salt = 1;
    while (results.length < requestedCount && salt <= 40) {
      const mirror = JSDELIVR_CDN_HOSTS[(salt - 1) % JSDELIVR_CDN_HOSTS.length];
      pushLink(mirror, primaryRef, basePath, `?v=lux${salt}`);
      salt++;
    }
  }

  return { normalizedRepo, links: results };
}

function escapeJsStringLiteral(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, ' ');
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildStandaloneLauncherHtml(options: {
  iframeSrc: string;
  cloakTitle?: string;
  faviconUrl?: string;
}): string {
  const safeSrc = escapeHtmlAttr(options.iframeSrc.trim() || '/');
  const safeTitle = escapeHtmlAttr((options.cloakTitle || 'My Drive - Google Drive').trim());
  const safeFavicon = escapeHtmlAttr(
    (options.faviconUrl || CLOAK_TEMPLATES.drive.faviconUrl).trim(),
  );

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
  <link rel="icon" href="${safeFavicon}" />
  <style>
    html, body, iframe {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      border: 0;
      overflow: hidden;
      background: #000000;
      display: block;
    }
  </style>
</head>
<body>
  <iframe
    src="${safeSrc}"
    title="${safeTitle}"
    allow="autoplay; fullscreen; encrypted-media; clipboard-write; clipboard-read; microphone; camera; gamepad"
    allowfullscreen
  ></iframe>
</body>
</html>`;
}

export function buildDataLauncherUrl(options: {
  iframeSrc: string;
  cloakTitle?: string;
  faviconUrl?: string;
}): string {
  const html = buildStandaloneLauncherHtml(options);
  const bytes = new TextEncoder().encode(html);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return `data:text/html;base64,${b64}`;
}

export function generateGoogleMacroScriptCode(options: GoogleMacroScriptOptions): string {
  const safeTarget =
    options.targetUrl.trim() ||
    `https://cdn.jsdelivr.net/gh/${DEFAULT_GITHUB_REPO}@main/${DEFAULT_ENTRY_PATH}`;
  const cloakTitle = (options.cloakTitle || 'My Drive - Google Drive').trim();
  const mode = options.mode ?? 'svg-fetch';

  const escapedUrl = escapeJsStringLiteral(safeTarget);
  const escapedTitle = escapeJsStringLiteral(cloakTitle);

  if (mode === 'iframe-embed') {
    return `/**
 * Lux Unblocker — Google Apps Script Macro Launcher (Deploy > New deployment > Web app > Anyone)
 */
function doGet(e) {
  var target = (e && e.parameter && e.parameter.src) ? e.parameter.src : '${escapedUrl}';
  var html = '<!doctype html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>${escapedTitle}</title>'
    + '<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;background:#000;}</style>'
    + '</head><body>'
    + '<iframe src="' + target.replace(/"/g, '&quot;') + '" allow="autoplay; fullscreen; encrypted-media; clipboard-write; microphone; gamepad" allowfullscreen></iframe>'
    + '</body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle('${escapedTitle}')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
`;
  }

  return `/**
 * Lux Unblocker — Google Apps Script Macro Auto-Loader
 * 1. Open script.new and replace Code.gs with this script.
 * 2. Click Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 * 3. Paste the generated /exec URL(s) into the verifier above to confirm 200 LIVE status.
 */
function doGet(e) {
  var cdnUrl = (e && e.parameter && e.parameter.src) ? e.parameter.src : '${escapedUrl}';
  var html = '<!doctype html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>${escapedTitle}</title>'
    + '<style>html,body,object,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;background:#000;}</style>'
    + '</head><body>'
    + '<object type="image/svg+xml" data="' + cdnUrl.replace(/"/g, '&quot;') + '">'
    + '<iframe src="' + cdnUrl.replace(/"/g, '&quot;') + '" allow="autoplay; fullscreen; encrypted-media; clipboard-write; microphone; gamepad" allowfullscreen></iframe>'
    + '</object>'
    + '</body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle('${escapedTitle}')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
`;
}

export function extractDeploymentIds(rawInput: string): string[] {
  const tokens = rawInput
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const ids: string[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    let candidate = token;
    const urlMatch = token.match(/\/macros\/s\/([A-Za-z0-9_-]{12,})\/(?:exec|dev)/i);
    if (urlMatch) {
      candidate = urlMatch[1];
    }
    if (/^[A-Za-z0-9_-]{12,180}$/.test(candidate) && !seen.has(candidate)) {
      seen.add(candidate);
      ids.push(candidate);
    }
  }

  return ids;
}

export function generateGoogleMacroLinksBatch(options: GoogleMacroBatchOptions): {
  ids: string[];
  domains: string[];
  links: GeneratedMacroLink[];
} {
  const ids = extractDeploymentIds(options.deploymentIdsRaw);
  const domains = (options.workspaceDomainsRaw || '')
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
    .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d));

  const uniqueDomains = Array.from(new Set(domains));
  const rawQuery = (options.queryParams || '').trim().replace(/^\?+/, '');
  const suffix = rawQuery ? `?${rawQuery}` : '';

  const links: GeneratedMacroLink[] = [];
  for (const id of ids) {
    links.push({
      id: `macro-${links.length + 1}`,
      kind: 'consumer',
      deploymentId: id,
      url: `https://script.google.com/macros/s/${id}/exec${suffix}`,
    });
    for (const domain of uniqueDomains) {
      links.push({
        id: `macro-${links.length + 1}`,
        kind: 'workspace',
        deploymentId: id,
        domain,
        url: `https://script.google.com/a/macros/${domain}/s/${id}/exec${suffix}`,
      });
    }
  }

  return { ids, domains: uniqueDomains, links };
}

export function buildAboutBlankBookmarklet(targetUrl: string, cloakTitle = 'My Drive - Google Drive'): string {
  const urlLit = JSON.stringify(targetUrl.trim());
  const titleLit = JSON.stringify(cloakTitle.trim() || 'My Drive - Google Drive');
  return `javascript:(function(){var w=window.open('about:blank','_blank');if(!w)return;w.document.title=${titleLit};var f=w.document.createElement('iframe');f.src=${urlLit};f.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;border:0;';f.allow='autoplay;fullscreen;encrypted-media;clipboard-write;microphone;gamepad';w.document.body.style.margin='0';w.document.body.appendChild(f);})();`;
}
