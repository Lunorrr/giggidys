import { getCachedBackendState, isKnownStaticHostname } from './runtimeEnv';

export interface MusicCatalogItem {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  category?: string;
  description: string;
  coverUrl: string;
  durationSec?: number;
  fullTrack?: boolean;
}

export interface MusicTrackItem {
  index: number;
  title: string;
  length: string;
  audioUrl: string;
  isFullTrack?: boolean;
}

export interface ResolvedMusicRelease {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  coverUrl: string;
  tracks: MusicTrackItem[];
  isFullTrack?: boolean;
  sourceLabel?: string;
}

export type MusicSourceMode = 'popular' | 'trending' | 'archive';

export interface SaavnSongRaw {
  id?: string;
  name?: string;
  title?: string;
  type?: string;
  year?: string | number;
  duration?: string | number;
  language?: string;
  label?: string;
  primaryArtists?: string;
  artists?: {
    primary?: Array<{ name?: string }>;
  };
  album?: {
    id?: string;
    name?: string;
  };
  image?: Array<{ quality?: string; url?: string; link?: string }>;
  downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
}

export function formatMusicDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export function upgradeItunesArtworkUrl(rawUrl: string): string {
  const clean = rawUrl.trim();
  if (!clean) return '';
  return clean.replace(/\/\d+x\d+bb\.(jpg|png|webp)/i, '/600x600bb.$1');
}

export function pickBestSaavnUrl(
  entries?: Array<{ quality?: string; url?: string; link?: string }>,
): string {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const preferredOrder = ['320kbps', '160kbps', '96kbps', '500x500', '150x150'];
  for (const q of preferredOrder) {
    const match = entries.find(
      (e) => e?.quality?.toLowerCase() === q && (e.url || e.link),
    );
    if (match) return String(match.url || match.link || '').replace(/^http:\/\//i, 'https://');
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    const u = entries[i]?.url || entries[i]?.link;
    if (u) return String(u).replace(/^http:\/\//i, 'https://');
  }
  return '';
}

export function extractSaavnArtist(song: SaavnSongRaw): string {
  if (song.artists?.primary?.length) {
    const names = song.artists.primary
      .map((a) => decodeHtmlEntities(String(a?.name || '')))
      .filter(Boolean);
    if (names.length > 0) return names.slice(0, 3).join(', ');
  }
  if (typeof song.primaryArtists === 'string' && song.primaryArtists.trim()) {
    return decodeHtmlEntities(song.primaryArtists);
  }
  return 'Featured Artist';
}

export function normalizeSaavnSongItem(song: SaavnSongRaw): MusicCatalogItem | null {
  const id = String(song.id || '').trim();
  const title = decodeHtmlEntities(String(song.name || song.title || '').trim());
  const audioUrl = pickBestSaavnUrl(song.downloadUrl);
  if (!id || !title || !audioUrl) return null;

  const albumId = song.album?.id ? String(song.album.id).trim() : '0';
  const artist = extractSaavnArtist(song);
  const durSec = Number(song.duration || 0);
  const durLabel = formatMusicDuration(durSec);
  const year = song.year ? String(song.year) : 'Full Track';
  const coverUrl = pickBestSaavnUrl(song.image);

  return {
    id: `sv:${id}:${albumId}`,
    title,
    artist,
    year: durLabel ? `${year} · ${durLabel}` : year,
    genre: decodeHtmlEntities(String(song.album?.name || 'Full Track Hi-Res')).slice(0, 32),
    category: 'Full Tracks',
    description: `${title} by ${artist} — Full-length 320kbps studio audio (${durLabel || 'Full Song'}).`,
    coverUrl,
    durationSec: durSec > 0 ? durSec : undefined,
    fullTrack: true,
  };
}

export const CURATED_ARCHIVE_RELEASES: MusicCatalogItem[] = [
  {
    id: 'gd1977-05-08.sbd.hicks.4982.sbeok.shnf',
    title: 'Cornell 5/8/77 (Live Soundboard)',
    artist: 'Grateful Dead',
    year: '1977',
    genre: 'Classic Rock',
    category: 'Archive',
    description: 'Legendary live concert recording streaming in full-length MP3.',
    coverUrl: 'https://archive.org/services/img/gd1977-05-08.sbd.hicks.4982.sbeok.shnf',
    fullTrack: true,
  },
  {
    id: 'Classical_Music_Piano_Favorites',
    title: 'Midnight Piano & Nocturnes',
    artist: 'Chopin & Debussy',
    year: '2024',
    genre: 'Classical Focus',
    category: 'Archive',
    description: 'Full-length acoustic piano nocturnes and atmospheric solo compositions.',
    coverUrl: 'https://archive.org/services/img/Classical_Music_Piano_Favorites',
    fullTrack: true,
  },
  {
    id: 'OTRR_Jazz_Singles_Collection',
    title: 'Late Night Vinyl Jazz Sessions',
    artist: 'Archive Jazz Collective',
    year: '2023',
    genre: 'Lo-Fi & Jazz',
    category: 'Archive',
    description: 'Warm analog jazz standards and brass instrumentals.',
    coverUrl: 'https://archive.org/services/img/OTRR_Jazz_Singles_Collection',
    fullTrack: true,
  },
  {
    id: 'synthwave_chill_cc',
    title: 'Obsidian Synthwave Radio',
    artist: 'Open Electronic Collective',
    year: '2025',
    genre: 'Electronic',
    category: 'Archive',
    description: 'Full-length analog synthwave & ambient electronic sessions.',
    coverUrl: 'https://archive.org/services/img/synthwave_chill_cc',
    fullTrack: true,
  },
];

interface DeezerTrackRaw {
  id?: number;
  title?: string;
  duration?: number;
  preview?: string;
  artist?: { name?: string };
  album?: { id?: number; title?: string; cover_big?: string; cover_xl?: string };
}

interface AudiusTrackRaw {
  id?: string;
  title?: string;
  genre?: string;
  duration?: number;
  play_count?: number;
  release_date?: string;
  description?: string;
  user?: { name?: string };
  artwork?: { '480x480'?: string; '150x150'?: string };
  stream?: { url?: string };
}

const saavnTrackMemory = new Map<string, SaavnSongRaw>();
const audiusTrackMemory = new Map<string, { track: AudiusTrackRaw; host: string }>();

const SAAVN_SEARCH_ENDPOINTS = [
  (q: string, limit: number) =>
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=${limit}`,
  (q: string, limit: number) =>
    `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=${limit}`,
];

const SAAVN_SONG_ENDPOINTS = [
  (id: string) =>
    `https://jiosaavn-api-privatecvc2.vercel.app/songs?id=${encodeURIComponent(id)}`,
  (id: string) =>
    `https://saavn.sumit.co/api/songs/${encodeURIComponent(id)}`,
];

const SAAVN_ALBUM_ENDPOINTS = [
  (albumId: string) =>
    `https://jiosaavn-api-privatecvc2.vercel.app/albums?id=${encodeURIComponent(albumId)}`,
  (albumId: string) =>
    `https://saavn.sumit.co/api/albums?id=${encodeURIComponent(albumId)}`,
];

const DEFAULT_POPULAR_QUERIES = [
  'The Weeknd Blinding Lights Starboy',
  'Kendrick Lamar Not Like Us',
  'Billie Eilish BIRDS OF A FEATHER',
  'SZA Kill Bill Snooze',
  'Drake Travis Scott Sabotage',
  'Sabrina Carpenter Espresso',
];

async function searchSaavnRaw(term: string, limit = 20): Promise<SaavnSongRaw[]> {
  for (const buildUrl of SAAVN_SEARCH_ENDPOINTS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5800);
    try {
      const res = await fetch(buildUrl(term, limit), { signal: ctrl.signal });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: { results?: SaavnSongRaw[] } | SaavnSongRaw[];
      };
      const list = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.data?.results)
          ? json.data.results
          : [];
      if (list.length > 0) {
        for (const s of list) {
          if (s.id) saavnTrackMemory.set(String(s.id), s);
        }
        return list;
      }
    } catch {
      // try next mirror
    } finally {
      clearTimeout(timer);
    }
  }
  return [];
}

export function pickBestMatchingSaavnSong(
  candidates: SaavnSongRaw[],
  targetTitle: string,
  targetArtist: string,
): SaavnSongRaw | null {
  if (candidates.length === 0) return null;
  const cleanTitle = targetTitle.toLowerCase().replace(/\([^)]*\)/g, '').trim();
  const cleanArtist = targetArtist.toLowerCase().split(/[,&]/)[0].trim();

  let best: SaavnSongRaw | null = null;
  let bestScore = -1;

  for (const s of candidates) {
    const dl = pickBestSaavnUrl(s.downloadUrl);
    if (!dl) continue;
    const dur = Number(s.duration || 0);
    if (dur > 0 && dur < 45) continue;

    const name = decodeHtmlEntities(String(s.name || s.title || '')).toLowerCase();
    const artist = extractSaavnArtist(s).toLowerCase();

    let score = 0;
    if (name === cleanTitle) score += 6;
    else if (name.includes(cleanTitle) || cleanTitle.includes(name)) score += 3;

    if (cleanArtist && artist.includes(cleanArtist)) score += 4;
    if (name.includes('nightcore') && !cleanTitle.includes('nightcore')) score -= 5;
    if (name.includes('sped up') && !cleanTitle.includes('sped up')) score -= 5;
    if (name.includes('instrumental') && !cleanTitle.includes('instrumental')) score -= 4;
    if (dur >= 90) score += 2;

    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }

  return best || candidates.find((c) => Boolean(pickBestSaavnUrl(c.downloadUrl))) || null;
}

export async function fetchSaavnFullTracks(query: string, limit = 30): Promise<MusicCatalogItem[]> {
  const cleanQ = query.trim();
  const seen = new Set<string>();
  const items: MusicCatalogItem[] = [];

  if (cleanQ) {
    const list = await searchSaavnRaw(cleanQ, limit);
    for (const s of list) {
      const normalized = normalizeSaavnSongItem(s);
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      items.push(normalized);
    }
    return items;
  }

  const settled = await Promise.allSettled(
    DEFAULT_POPULAR_QUERIES.map((q) => searchSaavnRaw(q, 6)),
  );
  for (const entry of settled) {
    if (entry.status !== 'fulfilled') continue;
    for (const s of entry.value) {
      const normalized = normalizeSaavnSongItem(s);
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      items.push(normalized);
      if (items.length >= limit) break;
    }
    if (items.length >= limit) break;
  }
  return items;
}

/**
 * Browser-safe JSONP loader so Deezer public charts/search work on static hosts without CORS issues.
 */
function loadJsonp<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const cbName = `__lux_jp_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      delete (window as unknown as Record<string, unknown>)[cbName];
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    (window as unknown as Record<string, unknown>)[cbName] = (payload: T) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(payload);
    };

    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}output=jsonp&callback=${encodeURIComponent(cbName)}`;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    document.head.appendChild(script);
  });
}

async function fetchDeezerPopular(query: string): Promise<MusicCatalogItem[]> {
  const endpoint = query.trim()
    ? `https://api.deezer.com/search?q=${encodeURIComponent(query.trim())}&limit=24`
    : 'https://api.deezer.com/chart/0/tracks?limit=24';
  const payload = await loadJsonp<{ data?: DeezerTrackRaw[] }>(endpoint);
  const rawList = payload?.data ?? [];
  const items: MusicCatalogItem[] = [];
  const seen = new Set<string>();

  for (const t of rawList) {
    if (!t.id || !t.title) continue;
    const albumId = t.album?.id ? String(t.album.id) : '0';
    const id = `dz:${t.id}:${albumId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const durLabel = formatMusicDuration(t.duration);
    items.push({
      id,
      title: t.title,
      artist: t.artist?.name || 'Chart Artist',
      year: durLabel ? `Charts · ${durLabel}` : 'Popular Charts',
      genre: t.album?.title ? String(t.album.title).slice(0, 28) : 'Top Hits',
      category: 'Popular Charts',
      description: `${t.title} by ${t.artist?.name || 'Artist'} — Plays full-length studio stream when matched.`,
      coverUrl: t.album?.cover_xl || t.album?.cover_big || '',
      durationSec: t.duration,
      fullTrack: true,
    });
  }
  return items;
}

async function resolveAudiusHostClient(): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch('https://api.audius.co', { signal: ctrl.signal });
    if (!res.ok) return 'https://discoveryprovider.audius.co';
    const data = (await res.json()) as { data?: string[] };
    const host = data.data?.find((u) => typeof u === 'string' && u.startsWith('https://'));
    return host ? host.replace(/\/+$/, '') : 'https://discoveryprovider.audius.co';
  } catch {
    return 'https://discoveryprovider.audius.co';
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAudiusCatalogClient(query: string): Promise<MusicCatalogItem[]> {
  const host = await resolveAudiusHostClient();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6500);
  try {
    const url = query.trim()
      ? `${host}/v1/tracks/search?query=${encodeURIComponent(query.trim())}&app_name=LuxPortal&limit=36`
      : `${host}/v1/tracks/trending?app_name=LuxPortal&limit=36`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const payload = (await res.json()) as { data?: AudiusTrackRaw[] };
    const items: MusicCatalogItem[] = [];
    for (const t of payload.data ?? []) {
      if (!t.id || !t.title) continue;
      audiusTrackMemory.set(String(t.id), { track: t, host });
      const dur = formatMusicDuration(t.duration);
      const yr = t.release_date ? String(t.release_date).slice(0, 4) : '2026';
      const art = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';
      items.push({
        id: `au:${t.id}`,
        title: String(t.title).trim(),
        artist: String(t.user?.name || 'Audius Artist').trim(),
        year: dur ? `${yr} · ${dur}` : yr,
        genre: String(t.genre || 'Trending').trim(),
        category: 'Full Trending',
        description: String(
          t.description || `Full-length streaming track by ${t.user?.name || 'Artist'}.`,
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 180),
        coverUrl: art,
        durationSec: t.duration,
        fullTrack: true,
      });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchArchiveMusicCatalog(query: string): Promise<MusicCatalogItem[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7500);
  try {
    const q = query.trim()
      ? `(${query.trim()}) AND mediatype:(audio) AND format:(MP3)`
      : 'mediatype:(audio) AND format:(MP3) AND (collection:(etree) OR collection:(opensource_audio) OR collection:(netlabels))';
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      q,
    )}&fl[]=identifier,title,creator,year,subject,description&sort[]=downloads+desc&rows=28&output=json`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return CURATED_ARCHIVE_RELEASES;
    const data = (await res.json()) as {
      response?: {
        docs?: Array<{
          identifier?: string;
          title?: string;
          creator?: string | string[];
          year?: string | number;
          subject?: string | string[];
          description?: string | string[];
        }>;
      };
    };
    const docs = data.response?.docs ?? [];
    const items = docs
      .filter((d) => typeof d.identifier === 'string' && /^[a-zA-Z0-9._-]+$/.test(d.identifier))
      .map((d) => {
        const id = d.identifier as string;
        const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator;
        const subj = Array.isArray(d.subject) ? d.subject[0] : d.subject;
        const desc = Array.isArray(d.description) ? d.description[0] : d.description;
        return {
          id,
          title: String(d.title || id).trim(),
          artist: String(creator || 'Open Archive Artist').trim().slice(0, 48),
          year: d.year ? String(d.year) : 'Archive',
          genre: subj ? String(subj).split(';')[0].trim().slice(0, 26) : 'Full Album',
          category: 'Archive',
          description: String(desc || 'Full-length open Creative Commons release.')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 180),
          coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          fullTrack: true,
        };
      });
    return items.length > 0 ? items : CURATED_ARCHIVE_RELEASES;
  } catch {
    return CURATED_ARCHIVE_RELEASES;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchMusicCatalogClient(
  source: MusicSourceMode,
  query = '',
): Promise<MusicCatalogItem[]> {
  const cleanQ = query.trim();
  if (source === 'archive') {
    return fetchArchiveMusicCatalog(cleanQ);
  }

  if (source === 'trending') {
    const [audiusItems, saavnHits, archiveFull] = await Promise.all([
      fetchAudiusCatalogClient(cleanQ),
      fetchSaavnFullTracks(cleanQ || 'top trending 2026 electronic rap pop', 16),
      cleanQ ? Promise.resolve([]) : fetchArchiveMusicCatalog('synthwave hip hop lofi'),
    ]);
    const combined: MusicCatalogItem[] = [...audiusItems];
    for (const item of saavnHits) {
      if (!combined.some((x) => x.title.toLowerCase() === item.title.toLowerCase())) {
        combined.push(item);
      }
    }
    if (combined.length > 0) return combined.slice(0, 42);
    return archiveFull.length > 0 ? archiveFull : CURATED_ARCHIVE_RELEASES;
  }

  // Popular Charts: prioritize full-length Saavn 320kbps mainstream catalog + Deezer Top Charts (auto-upgraded to full tracks on play)
  const [saavnFull, deezerCharts] = await Promise.all([
    fetchSaavnFullTracks(cleanQ, 32),
    fetchDeezerPopular(cleanQ),
  ]);

  const merged: MusicCatalogItem[] = [];
  const seenKeys = new Set<string>();
  const pushUnique = (item: MusicCatalogItem) => {
    const key = `${item.title.toLowerCase().replace(/\([^)]*\)/g, '').trim()}::${item.artist.toLowerCase().split(',')[0].trim()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    merged.push(item);
  };

  for (const s of saavnFull) pushUnique(s);
  for (const d of deezerCharts) pushUnique(d);

  return merged.length > 0 ? merged.slice(0, 42) : CURATED_ARCHIVE_RELEASES;
}

async function resolveSaavnSongAndAlbumQueue(
  songId: string,
  albumIdHint?: string,
  cachedSong?: SaavnSongRaw,
): Promise<ResolvedMusicRelease | null> {
  let primarySong = cachedSong || saavnTrackMemory.get(songId);
  if (!primarySong || !pickBestSaavnUrl(primarySong.downloadUrl)) {
    for (const buildSongUrl of SAAVN_SONG_ENDPOINTS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const r = await fetch(buildSongUrl(songId), { signal: ctrl.signal });
        if (!r.ok) continue;
        const j = (await r.json()) as { data?: SaavnSongRaw[] | SaavnSongRaw };
        const found = Array.isArray(j.data) ? j.data[0] : j.data;
        if (found?.id && pickBestSaavnUrl(found.downloadUrl)) {
          primarySong = found;
          saavnTrackMemory.set(String(found.id), found);
          break;
        }
      } catch {
        // try next
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (!primarySong) return null;
  const primaryAudio = pickBestSaavnUrl(primarySong.downloadUrl);
  if (!primaryAudio) return null;

  const primaryTitle = decodeHtmlEntities(String(primarySong.name || primarySong.title || 'Track'));
  const artist = extractSaavnArtist(primarySong);
  const albumTitle = decodeHtmlEntities(String(primarySong.album?.name || primaryTitle));
  const coverUrl = pickBestSaavnUrl(primarySong.image);
  const year = primarySong.year ? String(primarySong.year) : 'Full Track';
  const albumId = albumIdHint && albumIdHint !== '0' ? albumIdHint : String(primarySong.album?.id || '');

  const tracks: MusicTrackItem[] = [
    {
      index: 0,
      title: primaryTitle,
      length: formatMusicDuration(Number(primarySong.duration || 0)),
      audioUrl: primaryAudio,
      isFullTrack: true,
    },
  ];

  if (albumId) {
    for (const buildAlbumUrl of SAAVN_ALBUM_ENDPOINTS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const r = await fetch(buildAlbumUrl(albumId), { signal: ctrl.signal });
        if (!r.ok) continue;
        const j = (await r.json()) as { data?: { songs?: SaavnSongRaw[] } };
        const albumSongs = j.data?.songs ?? [];
        for (const tr of albumSongs) {
          if (!tr.id || String(tr.id) === songId) continue;
          const url = pickBestSaavnUrl(tr.downloadUrl);
          if (!url) continue;
          tracks.push({
            index: tracks.length,
            title: decodeHtmlEntities(String(tr.name || tr.title || `Track ${tracks.length + 1}`)),
            length: formatMusicDuration(Number(tr.duration || 0)),
            audioUrl: url,
            isFullTrack: true,
          });
          if (tracks.length >= 20) break;
        }
        if (tracks.length > 1) break;
      } catch {
        // keep single full track
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return {
    id: `sv:${songId}:${albumId || '0'}`,
    title: albumTitle,
    artist,
    year,
    genre: '320kbps Full Track',
    coverUrl,
    tracks,
    isFullTrack: true,
    sourceLabel: 'Full Studio Stream',
  };
}

export async function resolveMusicStreamClient(
  id: string,
  metaHint?: { title?: string; artist?: string; coverUrl?: string },
): Promise<ResolvedMusicRelease | null> {
  // 1. Direct Full-Length Saavn Track + Album Queue (sv:<songId>:<albumId>)
  if (id.startsWith('sv:')) {
    const [, songId, albumId] = id.split(':');
    return resolveSaavnSongAndAlbumQueue(songId, albumId);
  }

  // 2. Direct Full-Length Audius Track (au:<trackId>)
  if (id.startsWith('au:')) {
    const trackId = id.slice(3);
    const cached = audiusTrackMemory.get(trackId);
    const host = cached?.host || (await resolveAudiusHostClient());
    let track = cached?.track;

    if (!track) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5500);
      try {
        const r = await fetch(`${host}/v1/tracks/${encodeURIComponent(trackId)}?app_name=LuxPortal`, {
          signal: ctrl.signal,
        });
        if (r.ok) {
          const p = (await r.json()) as { data?: AudiusTrackRaw };
          track = p.data;
        }
      } catch {
        // fallback to direct stream endpoint below
      } finally {
        clearTimeout(timer);
      }
    }

    const title = String(track?.title || metaHint?.title || 'Trending Track').trim();
    const artist = String(track?.user?.name || metaHint?.artist || 'Audius Artist').trim();
    const coverUrl =
      track?.artwork?.['480x480'] ||
      track?.artwork?.['150x150'] ||
      metaHint?.coverUrl ||
      '';
    const rawStream =
      track?.stream?.url ||
      `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=LuxPortal`;

    return {
      id,
      title,
      artist,
      year: track?.release_date ? String(track.release_date).slice(0, 4) : '2026',
      genre: track?.genre || 'Full Track',
      coverUrl,
      isFullTrack: true,
      sourceLabel: 'Full Studio Stream',
      tracks: [
        {
          index: 0,
          title,
          length: formatMusicDuration(track?.duration) || '',
          audioUrl: rawStream,
          isFullTrack: true,
        },
      ],
    };
  }

  // 3. Deezer Chart Item -> Auto-upgrade to FULL-LENGTH 320kbps Audio via Saavn Match BEFORE falling back to preview!
  if (id.startsWith('dz:')) {
    const [, trackId, albumId] = id.split(':');
    const trackData = await loadJsonp<{
      id?: number;
      title?: string;
      duration?: number;
      preview?: string;
      release_date?: string;
      artist?: { name?: string };
      album?: { id?: number; title?: string; cover_big?: string; cover_xl?: string };
    }>(`https://api.deezer.com/track/${encodeURIComponent(trackId)}`);

    const targetTitle = trackData?.title || metaHint?.title || '';
    const targetArtist = trackData?.artist?.name || metaHint?.artist || '';
    const deezerCover =
      trackData?.album?.cover_xl || trackData?.album?.cover_big || metaHint?.coverUrl || '';

    if (targetTitle) {
      const candidates = await searchSaavnRaw(`${targetTitle} ${targetArtist}`.trim(), 8);
      const matched = pickBestMatchingSaavnSong(candidates, targetTitle, targetArtist);
      if (matched?.id) {
        const fullRelease = await resolveSaavnSongAndAlbumQueue(
          matched.id,
          matched.album?.id,
          matched,
        );
        if (fullRelease && fullRelease.tracks.length > 0) {
          return {
            ...fullRelease,
            id,
            coverUrl: fullRelease.coverUrl || deezerCover,
          };
        }
      }
    }

    // Fallback: Deezer preview if no full stream match exists
    if (!trackData?.preview) return null;
    const resolvedAlbumId =
      albumId && albumId !== '0'
        ? albumId
        : trackData.album?.id
          ? String(trackData.album.id)
          : '';

    const tracks: MusicTrackItem[] = [
      {
        index: 0,
        title: trackData.title || 'Selected Track',
        length: '0:30 Preview',
        audioUrl: trackData.preview,
        isFullTrack: false,
      },
    ];

    if (resolvedAlbumId) {
      const albumTracks = await loadJsonp<{ data?: DeezerTrackRaw[] }>(
        `https://api.deezer.com/album/${encodeURIComponent(resolvedAlbumId)}/tracks?limit=15`,
      );
      for (const tr of albumTracks?.data ?? []) {
        if (!tr.preview || String(tr.id) === trackId) continue;
        tracks.push({
          index: tracks.length,
          title: tr.title || `Track ${tracks.length + 1}`,
          length: '0:30 Preview',
          audioUrl: tr.preview,
          isFullTrack: false,
        });
      }
    }

    return {
      id,
      title: trackData.album?.title || trackData.title || 'Top Hit',
      artist: trackData.artist?.name || 'Chart Artist',
      year: trackData.release_date ? trackData.release_date.slice(0, 4) : 'Charts',
      genre: 'Chart Preview',
      coverUrl: deezerCover,
      tracks,
      isFullTrack: false,
      sourceLabel: '30s Chart Preview',
    };
  }

  // 4. Internet Archive full-length MP3 album
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      metadata?: {
        title?: string | string[];
        creator?: string | string[];
        year?: string | number;
        subject?: string | string[];
      };
      files?: Array<{ name?: string; title?: string; length?: string; track?: string }>;
    };
    const mp3s = (data.files ?? [])
      .filter((f) => typeof f.name === 'string' && f.name.toLowerCase().endsWith('.mp3'))
      .slice(0, 24);

    if (mp3s.length === 0) return null;

    const rawTitle = Array.isArray(data.metadata?.title)
      ? data.metadata?.title[0]
      : data.metadata?.title;
    const rawCreator = Array.isArray(data.metadata?.creator)
      ? data.metadata?.creator[0]
      : data.metadata?.creator;
    const rawGenre = Array.isArray(data.metadata?.subject)
      ? data.metadata?.subject[0]
      : data.metadata?.subject;

    return {
      id,
      title: String(rawTitle || id).trim(),
      artist: String(rawCreator || 'Open Archive Artist').trim(),
      year: data.metadata?.year ? String(data.metadata.year) : 'Archive',
      genre: rawGenre ? String(rawGenre).split(';')[0].trim().slice(0, 24) : 'Full Album',
      coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
      isFullTrack: true,
      sourceLabel: 'Full Archive LP',
      tracks: mp3s.map((f, idx) => ({
        index: idx,
        title: String(f.title || f.name || `Track ${idx + 1}`)
          .replace(/\.mp3$/i, '')
          .replace(/_/g, ' '),
        length: f.length || '',
        audioUrl: `https://archive.org/download/${encodeURIComponent(id)}/${encodeURI(f.name!)}`,
        isFullTrack: true,
      })),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function shouldUseStaticMusicMode(): boolean {
  return isKnownStaticHostname() || getCachedBackendState() === false;
}
