export type CinemaMediaType = 'movie' | 'series';

export interface CinemaTitleItem {
  id: string;
  imdbId: string;
  tmdbId: string;
  mediaType: CinemaMediaType;
  title: string;
  year: string;
  rating: string;
  runtime: string;
  genres: string[];
  genre: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  trailerYtId: string;
  archiveId?: string;
  source: 'cinemeta' | 'imdb' | 'archive';
}

export interface CinemaRow {
  id: string;
  title: string;
  subtitle?: string;
  kind?: 'ranked' | 'standard' | 'wide';
  items: CinemaTitleItem[];
}

export interface CinemaEpisodeInfo {
  episode: number;
  title: string;
  overview?: string;
}

export interface CinemaSeasonInfo {
  season: number;
  episodes: CinemaEpisodeInfo[];
}

export interface CinemaMetaDetails {
  imdbId: string;
  tmdbId: string;
  mediaType: CinemaMediaType;
  title: string;
  year: string;
  rating: string;
  runtime: string;
  genres: string[];
  description: string;
  cast: string[];
  director: string[];
  posterUrl: string;
  backdropUrl: string;
  trailerYtId: string;
  seasons: CinemaSeasonInfo[];
}

export interface RawCinemetaItem {
  id?: string;
  imdb_id?: string;
  moviedb_id?: number | string;
  type?: string;
  name?: string;
  year?: string | number;
  releaseInfo?: string;
  imdbRating?: string;
  runtime?: string;
  genres?: string[];
  genre?: string[];
  description?: string;
  poster?: string;
  background?: string;
  trailerStreams?: Array<{ ytId?: string }>;
  trailers?: Array<{ source?: string }>;
}

export interface RawImdbSuggestion {
  id?: string;
  l?: string;
  q?: string;
  qid?: string;
  s?: string;
  y?: number;
  i?: {
    imageUrl?: string;
    width?: number;
    height?: number;
  };
}

export function buildMediaImageProxyUrl(rawUrl: string, title: string): string {
  const cleanUrl = rawUrl.trim();
  const cleanTitle = title.trim().slice(0, 60);
  if (!cleanUrl) {
    return `/api/media/image?title=${encodeURIComponent(cleanTitle || 'Lux Cinema')}`;
  }
  return `/api/media/image?url=${encodeURIComponent(cleanUrl)}&title=${encodeURIComponent(cleanTitle || 'Lux Cinema')}`;
}

export function optimizeAmazonPosterUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.includes('media-amazon.com/images/') && trimmed.includes('._V1_')) {
    return trimmed.replace(/\._V1_[^.]*\./i, '._V1_UX420_.');
  }
  return trimmed;
}

export function normalizeCinemetaItem(
  m: RawCinemetaItem,
  fallbackType: CinemaMediaType = 'movie',
): CinemaTitleItem | null {
  if (!m || (!m.name && !m.id && !m.imdb_id)) return null;
  const imdbId = String(m.imdb_id || m.id || '').trim();
  const tmdbId = m.moviedb_id ? String(m.moviedb_id).trim() : '';
  const title = String(m.name || imdbId).trim();
  if (!title) return null;

  const mediaType: CinemaMediaType =
    m.type === 'series' || fallbackType === 'series' ? 'series' : 'movie';

  const genres = Array.isArray(m.genres)
    ? m.genres.filter(Boolean)
    : Array.isArray(m.genre)
      ? m.genre.filter(Boolean)
      : [];

  const rawPoster =
    typeof m.poster === 'string' && m.poster.startsWith('http')
      ? m.poster.replace('/poster/small/', '/poster/medium/')
      : imdbId.startsWith('tt')
        ? `https://images.metahub.space/poster/medium/${encodeURIComponent(imdbId)}/img`
        : '';

  const rawBackdrop =
    typeof m.background === 'string' && m.background.startsWith('http')
      ? m.background
      : rawPoster;

  const trailerYtId = (
    m.trailerStreams?.[0]?.ytId ||
    m.trailers?.[0]?.source ||
    ''
  ).replace(/[^a-zA-Z0-9_-]/g, '');

  const yearStr = String(m.year || m.releaseInfo || '').trim().slice(0, 12);
  const rawRuntime = m.runtime ? String(m.runtime).trim() : '';
  const cleanRuntime = /^feature$/i.test(rawRuntime) ? '' : rawRuntime;

  return {
    id: imdbId || tmdbId || title,
    imdbId,
    tmdbId,
    mediaType,
    title,
    year: yearStr || 'New',
    rating: m.imdbRating ? String(m.imdbRating).trim() : '',
    runtime: cleanRuntime,
    genres,
    genre: genres.slice(0, 3).join(' · ') || (mediaType === 'series' ? 'Series' : 'Cinema'),
    description: String(
      m.description ||
        (mediaType === 'series'
          ? 'Stream every season and episode across Lux Cinema relays.'
          : 'Stream across Lux Cinema relays.'),
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 340),
    posterUrl: buildMediaImageProxyUrl(rawPoster, title),
    backdropUrl: rawBackdrop ? buildMediaImageProxyUrl(rawBackdrop, title) : '',
    trailerYtId,
    source: 'cinemeta',
  };
}

export function normalizeImdbSuggestionItem(raw: RawImdbSuggestion): CinemaTitleItem | null {
  if (!raw || !raw.id || !raw.l) return null;
  const imdbId = String(raw.id).trim();
  if (!/^tt\d+$/i.test(imdbId)) return null;

  const qid = (raw.qid || '').toLowerCase();
  const q = (raw.q || '').toLowerCase();
  if (qid === 'videogame' || q.includes('video game')) return null;

  const isSeries =
    qid === 'tvseries' ||
    qid === 'tvminiseries' ||
    qid === 'tvspecial' ||
    q.includes('tv series') ||
    q.includes('tv mini');

  const mediaType: CinemaMediaType = isSeries ? 'series' : 'movie';
  const title = String(raw.l).trim();
  const year = raw.y ? String(raw.y) : '';
  const rawPoster = raw.i?.imageUrl
    ? optimizeAmazonPosterUrl(raw.i.imageUrl)
    : `https://images.metahub.space/poster/medium/${encodeURIComponent(imdbId)}/img`;
  const castText = raw.s ? String(raw.s).trim() : '';

  return {
    id: imdbId,
    imdbId,
    tmdbId: '',
    mediaType,
    title,
    year: year || 'Film',
    rating: '',
    runtime: '',
    genres: [],
    genre: isSeries ? 'TV Series' : 'Movie',
    description: castText
      ? `Featuring ${castText}. Stream directly through Lux Cinema.`
      : 'Indexed from the global 500,000+ cinema catalog.',
    posterUrl: buildMediaImageProxyUrl(rawPoster, title),
    backdropUrl: buildMediaImageProxyUrl(rawPoster, title),
    trailerYtId: '',
    source: 'imdb',
  };
}

export function mergeCinemaCatalogItems(
  primary: CinemaTitleItem[],
  secondary: CinemaTitleItem[],
): CinemaTitleItem[] {
  const byKey = new Map<string, CinemaTitleItem>();

  const upsert = (item: CinemaTitleItem) => {
    const key = item.imdbId
      ? item.imdbId.toLowerCase()
      : `${item.title.toLowerCase().trim()}::${item.year}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      return;
    }
    byKey.set(key, {
      ...existing,
      tmdbId: existing.tmdbId || item.tmdbId,
      rating: existing.rating || item.rating,
      runtime: existing.runtime || item.runtime,
      genres: existing.genres.length > 0 ? existing.genres : item.genres,
      genre: existing.genre !== 'Movie' && existing.genre !== 'Cinema' ? existing.genre : item.genre,
      description:
        existing.description.length >= item.description.length
          ? existing.description
          : item.description,
      backdropUrl: existing.backdropUrl || item.backdropUrl,
      trailerYtId: existing.trailerYtId || item.trailerYtId,
    });
  };

  for (const item of primary) upsert(item);
  for (const item of secondary) upsert(item);

  return Array.from(byKey.values());
}

export interface CinemaSubtitleTrack {
  id: string;
  label: string;
  lang: string;
  url: string;
}

export interface CinemaNativeStreamResult {
  ok: boolean;
  provider: string;
  language: string;
  streamUrl: string;
  rawUrl?: string;
  subtitles: CinemaSubtitleTrack[];
}

export function convertSrtToVtt(raw: string): string {
  const clean = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (clean.startsWith('WEBVTT')) return `${clean}\n`;

  const lines = clean.split('\n');
  const out: string[] = ['WEBVTT', ''];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Convert SRT cue timestamps: 00:01:23,450 --> 00:01:25,000 => 00:01:23.450 --> 00:01:25.000
    if (/^\d{1,2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2},\d{3}/.test(line)) {
      out.push(line.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2'));
    } else if (/^\d+$/.test(line.trim()) && (i === 0 || lines[i - 1].trim() === '')) {
      // Skip numeric SRT cue index lines
      continue;
    } else {
      out.push(line);
    }
  }

  return `${out.join('\n')}\n`;
}

export function rewriteHlsPlaylistForRelay(
  playlistText: string,
  baseUrl: string,
  referer = '',
): string {
  const buildRelayUrl = (rawUri: string): string => {
    const trimmed = rawUri.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
      return rawUri;
    }
    try {
      const abs = new URL(trimmed, baseUrl).toString();
      const params = new URLSearchParams();
      params.set('u', abs);
      if (referer) params.set('r', referer);
      return `/api/cinema/hls?${params.toString()}`;
    } catch {
      return rawUri;
    }
  };

  return playlistText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI=(["'])([^"']+)\1/gi, (_full, q: string, uri: string) => {
          return `URI=${q}${buildRelayUrl(uri)}${q}`;
        });
      }
      return buildRelayUrl(trimmed);
    })
    .join('\n');
}

