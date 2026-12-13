/**
 * Runtime environment detection for dual-mode (Express backend vs. GitHub Pages / jsDelivr SVG static host).
 */

let cachedBackendState: boolean | null = null;
let pendingProbe: Promise<boolean> | null = null;

export function isKnownStaticHostname(hostname?: string, protocol?: string): boolean {
  const host = (
    hostname ??
    (typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '')
  ).toLowerCase();
  const proto = (
    protocol ??
    (typeof window !== 'undefined' ? window.location.protocol.toLowerCase() : '')
  ).toLowerCase();

  if (proto === 'blob:' || proto === 'data:' || proto === 'file:' || proto === 'about:') {
    return true;
  }
  if (!host) {
    return typeof window !== 'undefined';
  }
  return (
    host === 'github.io' ||
    host.endsWith('.github.io') ||
    host.endsWith('.jsdelivr.net') ||
    host === 'cdn.jsdelivr.net' ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.githack.com') ||
    host.endsWith('.statically.io')
  );
}

export async function isBackendAvailable(): Promise<boolean> {
  if (cachedBackendState !== null) return cachedBackendState;
  if (isKnownStaticHostname()) {
    cachedBackendState = false;
    return false;
  }
  if (pendingProbe) return pendingProbe;

  pendingProbe = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1400);
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        signal: ctrl.signal,
        headers: { Accept: 'application/json' },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) {
        cachedBackendState = false;
        return false;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      cachedBackendState = Boolean(data?.ok);
      return cachedBackendState;
    } catch {
      cachedBackendState = false;
      return false;
    } finally {
      clearTimeout(timer);
      pendingProbe = null;
    }
  })();

  return pendingProbe;
}

export function getCachedBackendState(): boolean | null {
  if (isKnownStaticHostname()) return false;
  return cachedBackendState;
}

export function markBackendUnavailable(): void {
  cachedBackendState = false;
}

/**
 * Resolves a media poster/cover URL appropriately for both Express backend and static hosts.
 * On static hosts (GitHub Pages / jsDelivr .svg), never route through /api/media/image.
 */
export function resolveDirectOrProxyImage(
  rawUrl: string,
  title: string,
  useProxy: boolean,
): string {
  const cleanUrl = rawUrl.trim();
  if (!useProxy || isKnownStaticHostname()) {
    return cleanUrl;
  }
  const cleanTitle = title.trim().slice(0, 60);
  if (!cleanUrl) {
    return `/api/media/image?title=${encodeURIComponent(cleanTitle || 'Lux Media')}`;
  }
  return `/api/media/image?url=${encodeURIComponent(cleanUrl)}&title=${encodeURIComponent(cleanTitle || 'Lux Media')}`;
}
