import {
  mergeCinemaCatalogItems,
  type CinemaMediaType,
  type CinemaMetaDetails,
  type CinemaRow,
  type CinemaSeasonInfo,
  type CinemaTitleItem,
  type RawCinemetaItem,
} from './cinemaCatalog';
import { getCachedBackendState, isKnownStaticHostname } from './runtimeEnv';

const CINEMETA_GENRE_MAP: Record<string, string> = {
  popular: '',
  action: 'Action',
  'sci-fi': 'Sci-Fi',
  horror: 'Horror',
  thriller: 'Thriller',
  comedy: 'Comedy',
  drama: 'Drama',
  crime: 'Crime',
  animation: 'Animation',
  documentary: 'Documentary',
};

export interface ArchiveCinemaPreset {
  id: string;
  title: string;
  year: string;
  runtime: string;
  genre: string;
  description: string;
  imdbId: string;
}

export const CURATED_ARCHIVE_FILMS: ArchiveCinemaPreset[] = [
  {
    id: 'night_of_the_living_dead',
    title: 'Night of the Living Dead',
    year: '1968',
    runtime: '96 min',
    genre: 'Horror · Classic',
    description:
      'George A. Romero’s landmark survival horror classic restored in crisp open-archive HD.',
    imdbId: 'tt0063350',
  },
  {
    id: 'his_girl_friday',
    title: 'His Girl Friday',
    year: '1940',
    runtime: '92 min',
    genre: 'Comedy · Noir',
    description:
      'Razor-sharp screwball newsroom classic starring Cary Grant and Rosalind Russell.',
    imdbId: 'tt0032599',
  },
  {
    id: 'Charade1963',
    title: 'Charade',
    year: '1963',
    runtime: '113 min',
    genre: 'Mystery · Thriller',
    description:
      'Audrey Hepburn and Cary Grant star in Stanley Donen’s glittering Parisian espionage thriller.',
    imdbId: 'tt0056923',
  },
  {
    id: 'house_on_haunted_hill_1959',
    title: 'House on Haunted Hill',
    year: '1959',
    runtime: '75 min',
    genre: 'Horror · Mystery',
    description:
      'Vincent Price invites five strangers to survive one night inside a locked mansion.',
    imdbId: 'tt0051744',
  },
  {
    id: 'the_little_shop_of_horrors_1960',
    title: 'The Little Shop of Horrors',
    year: '1960',
    runtime: '72 min',
    genre: 'Dark Comedy',
    description:
      'Cult classic comedy directed by Roger Corman featuring an early Jack Nicholson appearance.',
    imdbId: 'tt0054033',
  },
  {
    id: 'carnival_of_souls',
    title: 'Carnival of Souls',
    year: '1962',
    runtime: '78 min',
    genre: 'Psychological Horror',
    description:
      'Atmospheric cult psychological thriller following an organist drawn to an abandoned pavilion.',
    imdbId: 'tt0055830',
  },
];

export const CURATED_FALLBACK_MOVIES: CinemaTitleItem[] = [
  {
    id: 'tt1375666',
    imdbId: 'tt1375666',
    tmdbId: '27205',
    mediaType: 'movie',
    title: 'Inception',
    year: '2010',
    rating: '8.8',
    runtime: '148 min',
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    genre: 'Action · Sci-Fi · Thriller',
    description:
      'A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea.',
    posterUrl: 'https://images.metahub.space/poster/medium/tt1375666/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt1375666/img',
    trailerYtId: 'YoHD9XEInc0',
    source: 'cinemeta',
  },
  {
    id: 'tt0816692',
    imdbId: 'tt0816692',
    tmdbId: '157336',
    mediaType: 'movie',
    title: 'Interstellar',
    year: '2014',
    rating: '8.7',
    runtime: '169 min',
    genres: ['Adventure', 'Drama', 'Sci-Fi'],
    genre: 'Adventure · Drama · Sci-Fi',
    description:
      'A team of explorers travel through a wormhole in space in an attempt to ensure humanity’s survival.',
    posterUrl: 'https://images.metahub.space/poster/medium/tt0816692/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt0816692/img',
    trailerYtId: 'zSWdZVtXT7E',
    source: 'cinemeta',
  },
  {
    id: 'tt0468569',
    imdbId: 'tt0468569',
    tmdbId: '155',
    mediaType: 'movie',
    title: 'The Dark Knight',
    year: '2008',
    rating: '9.0',
    runtime: '152 min',
    genres: ['Action', 'Crime', 'Drama'],
    genre: 'Action · Crime · Drama',
    description:
      'Batman raises the stakes in his war on crime as the Joker plunges Gotham into chaos.',
    posterUrl: 'https://images.metahub.space/poster/medium/tt0468569/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt0468569/img',
    trailerYtId: 'EXeTwQWrcwY',
    source: 'cinemeta',
  },
  {
    id: 'tt0903747',
    imdbId: 'tt0903747',
    tmdbId: '1396',
    mediaType: 'series',
    title: 'Breaking Bad',
    year: '2008',
    rating: '9.5',
    runtime: '49 min',
    genres: ['Crime', 'Drama', 'Thriller'],
    genre: 'Crime · Drama · Thriller',
    description:
      'A chemistry teacher diagnosed with terminal lung cancer turns to manufacturing and selling methamphetamine.',
    posterUrl: 'https://images.metahub.space/poster/medium/tt0903747/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt0903747/img',
    trailerYtId: 'HhesaQXLuRY',
    source: 'cinemeta',
  },
  {
    id: 'tt4574334',
    imdbId: 'tt4574334',
    tmdbId: '66732',
    mediaType: 'series',
    title: 'Stranger Things',
    year: '2016',
    rating: '8.7',
    runtime: '51 min',
    genres: ['Drama', 'Fantasy', 'Horror'],
    genre: 'Drama · Fantasy · Horror',
    description:
      'When a young boy vanishes, a small town uncovers a mystery involving secret experiments and supernatural forces.',
    posterUrl: 'https://images.metahub.space/poster/medium/tt4574334/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt4574334/img',
    trailerYtId: 'b9EkMc79ZSU',
    source: 'cinemeta',
  },
  {
    id: 'tt15239678',
    imdbId: 'tt15239678',
    tmdbId: '693134',
    mediaType: 'movie',
    title: 'Dune: Part Two',
    year: '2024',
    rating: '8.5',
    runtime: '166 min',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    genre: 'Action · Adventure · Sci-Fi',
    description:
      'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
    posterUrl: 'https://images.metahub.space/poster/medium/tt15239678/img',
    backdropUrl: 'https://images.metahub.space/background/medium/tt15239678/img',
    trailerYtId: 'Way9Dexny3w',
    source: 'cinemeta',
  },
];

export function normalizeDirectCinemetaItem(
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

  const posterUrl =
    typeof m.poster === 'string' && m.poster.startsWith('http')
      ? m.poster.replace('/poster/small/', '/poster/medium/')
      : imdbId.startsWith('tt')
        ? `https://images.metahub.space/poster/medium/${encodeURIComponent(imdbId)}/img`
        : '';

  const backdropUrl =
    typeof m.background === 'string' && m.background.startsWith('http')
      ? m.background
      : imdbId.startsWith('tt')
        ? `https://images.metahub.space/background/medium/${encodeURIComponent(imdbId)}/img`
        : posterUrl;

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
    posterUrl,
    backdropUrl,
    trailerYtId,
    source: 'cinemeta',
  };
}

export function getStaticArchiveCinemaItems(): CinemaTitleItem[] {
  return CURATED_ARCHIVE_FILMS.map((m) => ({
    id: m.id,
    imdbId: m.imdbId,
    tmdbId: '',
    mediaType: 'movie',
    title: m.title,
    year: m.year,
    rating: 'Open',
    runtime: m.runtime,
    genres: [m.genre],
    genre: m.genre,
    description: m.description,
    posterUrl: `https://archive.org/services/img/${encodeURIComponent(m.id)}`,
    backdropUrl: `https://archive.org/services/img/${encodeURIComponent(m.id)}`,
    trailerYtId: '',
    archiveId: m.id,
    source: 'archive',
  }));
}

/**
 * Rewrites any relative `/api/media/image?url=...` paths back to direct CDN URLs when static.
 */
export function unwrapStaticImageUrl(url: string, fallbackImdbId = ''): string {
  const trimmed = url.trim();
  if (!trimmed) {
    return fallbackImdbId.startsWith('tt')
      ? `https://images.metahub.space/poster/medium/${encodeURIComponent(fallbackImdbId)}/img`
      : '';
  }
  if (trimmed.startsWith('/api/media/image')) {
    try {
      const parsed = new URL(trimmed, 'https://lux.local');
      const inner = parsed.searchParams.get('url');
      if (inner && inner.startsWith('http')) return inner;
    } catch {
      // fall through
    }
    if (fallbackImdbId.startsWith('tt')) {
      return `https://images.metahub.space/poster/medium/${encodeURIComponent(fallbackImdbId)}/img`;
    }
    return '';
  }
  return trimmed;
}

export function sanitizeCinemaRowForStatic(row: CinemaRow): CinemaRow {
  return {
    ...row,
    items: row.items.map((item) => ({
      ...item,
      posterUrl: unwrapStaticImageUrl(item.posterUrl, item.imdbId),
      backdropUrl: unwrapStaticImageUrl(item.backdropUrl || item.posterUrl, item.imdbId),
    })),
  };
}

async function fetchCinemetaDirect(
  url: string,
  fallbackType: CinemaMediaType,
  limit = 40,
): Promise<CinemaTitleItem[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { metas?: RawCinemetaItem[] };
    const out: CinemaTitleItem[] = [];
    for (const raw of data.metas ?? []) {
      const item = normalizeDirectCinemetaItem(raw, fallbackType);
      if (item) {
        out.push(item);
        if (out.length >= limit) break;
      }
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchArchiveCinemaSearch(queryText: string, limit = 18): Promise<CinemaTitleItem[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const q = queryText.trim()
      ? `(${queryText.trim()}) AND mediatype:(movies) AND format:(MPEG4)`
      : 'collection:(feature_films) AND mediatype:(movies) AND format:(MPEG4)';
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      q,
    )}&fl[]=identifier,title,year,description,subject&sort[]=downloads+desc&rows=${limit}&output=json`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      response?: {
        docs?: Array<{
          identifier?: string;
          title?: string;
          year?: string | number;
          description?: string | string[];
          subject?: string | string[];
        }>;
      };
    };
    const docs = data.response?.docs ?? [];
    return docs
      .filter((d) => typeof d.identifier === 'string' && /^[a-zA-Z0-9._-]+$/.test(d.identifier))
      .map((d) => {
        const id = d.identifier as string;
        const descRaw = Array.isArray(d.description) ? d.description[0] : d.description;
        const subjRaw = Array.isArray(d.subject) ? d.subject[0] : d.subject;
        const genre = subjRaw ? String(subjRaw).split(';')[0].trim().slice(0, 24) : 'Open Archive';
        return {
          id,
          imdbId: '',
          tmdbId: '',
          mediaType: 'movie' as const,
          title: String(d.title || id).trim(),
          year: d.year ? String(d.year) : 'Archive',
          rating: 'Open',
          runtime: 'HD',
          genres: [genre],
          genre,
          description: String(descRaw || 'Open-access film streaming directly from Internet Archive.')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 240),
          posterUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          backdropUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          trailerYtId: '',
          archiveId: id,
          source: 'archive' as const,
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCinemaRowsClient(): Promise<CinemaRow[]> {
  const specs: Array<{
    id: string;
    title: string;
    subtitle: string;
    kind: 'ranked' | 'standard';
    type: CinemaMediaType;
    url: string;
    limit: number;
  }> = [
    {
      id: 'trending-top10',
      title: 'Top 10 Trending Now',
      subtitle: 'Most streamed movies worldwide right now',
      kind: 'ranked',
      type: 'movie',
      url: 'https://v3-cinemeta.strem.io/catalog/movie/top.json',
      limit: 10,
    },
    {
      id: 'top-rated',
      title: 'Top Rated All-Time',
      subtitle: 'Highest IMDb rated cinema icons',
      kind: 'standard',
      type: 'movie',
      url: 'https://v3-cinemeta.strem.io/catalog/movie/imdbRating.json',
      limit: 24,
    },
    {
      id: 'series-binge',
      title: 'Binge-Worthy TV Series',
      subtitle: 'Full seasons and episodes unlocked',
      kind: 'standard',
      type: 'series',
      url: 'https://v3-cinemeta.strem.io/catalog/series/top.json',
      limit: 24,
    },
    {
      id: 'action',
      title: 'Adrenaline Action',
      subtitle: 'Blockbusters, heists, and high-octane thrillers',
      kind: 'standard',
      type: 'movie',
      url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Action.json',
      limit: 22,
    },
    {
      id: 'sci-fi',
      title: 'Sci-Fi & Cyberpunk',
      subtitle: 'Future worlds, space odysseys, and time loops',
      kind: 'standard',
      type: 'movie',
      url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Sci-Fi.json',
      limit: 22,
    },
    {
      id: 'horror',
      title: 'Dark Horror & Thrillers',
      subtitle: 'Midnight slashers, mysteries, and cult terror',
      kind: 'standard',
      type: 'movie',
      url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Horror.json',
      limit: 22,
    },
  ];

  const results = await Promise.all(
    specs.map((s) => fetchCinemetaDirect(s.url, s.type, s.limit)),
  );

  const rows: CinemaRow[] = [];
  specs.forEach((spec, idx) => {
    const items = results[idx];
    if (items && items.length > 0) {
      rows.push({
        id: spec.id,
        title: spec.title,
        subtitle: spec.subtitle,
        kind: spec.kind,
        items,
      });
    }
  });

  rows.push({
    id: 'archive',
    title: 'Direct Archive Originals',
    subtitle: 'Instant direct MP4 & open cinema classics',
    kind: 'standard',
    items: getStaticArchiveCinemaItems(),
  });

  if (rows.length <= 1) {
    rows.unshift({
      id: 'featured-fallback',
      title: 'Featured Cinema',
      subtitle: 'Ready to stream across Lux mirrors',
      kind: 'ranked',
      items: CURATED_FALLBACK_MOVIES,
    });
  }

  return rows;
}

export async function discoverCinemaClient(options: {
  category: string;
  q?: string;
  letter?: string;
  skip?: number;
}): Promise<{ items: CinemaTitleItem[]; hasMore: boolean }> {
  const cat = (options.category || 'popular').toLowerCase();
  const rawQ = (options.q || '').trim();
  const skip = Math.max(0, options.skip || 0);

  if (cat === 'archive' && !rawQ) {
    const liveArchive = await fetchArchiveCinemaSearch('', 28);
    const merged = mergeCinemaCatalogItems(getStaticArchiveCinemaItems(), liveArchive);
    return { items: merged, hasMore: false };
  }

  if (rawQ) {
    const [movies, series, archiveMatches] = await Promise.all([
      fetchCinemetaDirect(
        `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(rawQ)}.json`,
        'movie',
        36,
      ),
      fetchCinemetaDirect(
        `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(rawQ)}.json`,
        'series',
        24,
      ),
      fetchArchiveCinemaSearch(rawQ, 8),
    ]);
    const combined = mergeCinemaCatalogItems(
      mergeCinemaCatalogItems(movies, series),
      archiveMatches,
    );
    if (combined.length > 0) {
      return { items: combined, hasMore: false };
    }
    const lowered = rawQ.toLowerCase();
    return {
      items: [...CURATED_FALLBACK_MOVIES, ...getStaticArchiveCinemaItems()].filter(
        (m) => m.title.toLowerCase().includes(lowered) || m.genre.toLowerCase().includes(lowered),
      ),
      hasMore: false,
    };
  }

  if (cat === 'vault') {
    const letter = (options.letter || 'A').toUpperCase();
    const [searchMovies, searchSeries, topPage] = await Promise.all([
      fetchCinemetaDirect(
        `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(letter)}.json`,
        'movie',
        32,
      ),
      fetchCinemetaDirect(
        `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(letter)}.json`,
        'series',
        16,
      ),
      fetchCinemetaDirect(
        skip > 0
          ? `https://v3-cinemeta.strem.io/catalog/movie/top/skip=${skip}.json`
          : 'https://v3-cinemeta.strem.io/catalog/movie/top.json',
        'movie',
        36,
      ),
    ]);
    const combined = mergeCinemaCatalogItems(
      mergeCinemaCatalogItems(searchMovies, searchSeries),
      topPage,
    );
    return { items: combined, hasMore: skip < 800 && combined.length >= 16 };
  }

  if (cat === 'series') {
    const url =
      skip > 0
        ? `https://v3-cinemeta.strem.io/catalog/series/top/skip=${skip}.json`
        : 'https://v3-cinemeta.strem.io/catalog/series/top.json';
    const items = await fetchCinemetaDirect(url, 'series', 45);
    return { items, hasMore: items.length >= 20 };
  }

  if (cat === 'top-rated') {
    const url =
      skip > 0
        ? `https://v3-cinemeta.strem.io/catalog/movie/imdbRating/skip=${skip}.json`
        : 'https://v3-cinemeta.strem.io/catalog/movie/imdbRating.json';
    const items = await fetchCinemetaDirect(url, 'movie', 45);
    return { items, hasMore: items.length >= 20 };
  }

  const genreParam = CINEMETA_GENRE_MAP[cat] ?? '';
  let url = 'https://v3-cinemeta.strem.io/catalog/movie/top.json';
  if (genreParam && skip > 0) {
    url = `https://v3-cinemeta.strem.io/catalog/movie/top/genre=${encodeURIComponent(
      genreParam,
    )}&skip=${skip}.json`;
  } else if (genreParam) {
    url = `https://v3-cinemeta.strem.io/catalog/movie/top/genre=${encodeURIComponent(
      genreParam,
    )}.json`;
  } else if (skip > 0) {
    url = `https://v3-cinemeta.strem.io/catalog/movie/top/skip=${skip}.json`;
  }
  const items = await fetchCinemetaDirect(url, 'movie', 45);
  return {
    items: items.length > 0 ? items : CURATED_FALLBACK_MOVIES,
    hasMore: items.length >= 20,
  };
}

export async function fetchCinemaMetaClient(
  imdbId: string,
  mediaType: CinemaMediaType,
): Promise<CinemaMetaDetails | null> {
  if (!/^tt\d+$/i.test(imdbId)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7500);
  try {
    const res = await fetch(
      `https://v3-cinemeta.strem.io/meta/${mediaType}/${encodeURIComponent(imdbId)}.json`,
      { signal: ctrl.signal },
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      meta?: RawCinemetaItem & {
        cast?: string[];
        director?: string[];
        videos?: Array<{
          season?: number;
          episode?: number;
          number?: number;
          title?: string;
          name?: string;
          overview?: string;
        }>;
      };
    };
    const m = payload.meta;
    if (!m) return null;
    const normalized = normalizeDirectCinemetaItem(m, mediaType);
    const seasonMap = new Map<
      number,
      Array<{ episode: number; title: string; overview?: string }>
    >();
    for (const v of m.videos ?? []) {
      const sNum = Number(v.season ?? 0);
      const eNum = Number(v.episode ?? v.number ?? 0);
      if (sNum > 0 && eNum > 0) {
        const list = seasonMap.get(sNum) ?? [];
        list.push({
          episode: eNum,
          title: String(v.name || v.title || `Episode ${eNum}`).trim(),
          overview: v.overview ? String(v.overview).trim() : undefined,
        });
        seasonMap.set(sNum, list);
      }
    }
    const seasons: CinemaSeasonInfo[] = Array.from(seasonMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([seasonNum, episodes]) => ({
        season: seasonNum,
        episodes: episodes.sort((a, b) => a.episode - b.episode),
      }));

    return {
      imdbId: normalized?.imdbId || imdbId,
      tmdbId: normalized?.tmdbId || '',
      mediaType,
      title: normalized?.title || imdbId,
      year: normalized?.year || '',
      rating: normalized?.rating || '',
      runtime: normalized?.runtime || '',
      genres: normalized?.genres || [],
      description: normalized?.description || '',
      cast: Array.isArray(m.cast) ? m.cast.slice(0, 8) : [],
      director: Array.isArray(m.director) ? m.director.slice(0, 3) : [],
      posterUrl: normalized?.posterUrl || '',
      backdropUrl: normalized?.backdropUrl || normalized?.posterUrl || '',
      trailerYtId: normalized?.trailerYtId || '',
      seasons,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveArchiveStreamClient(archiveId: string): Promise<{
  id: string;
  title: string;
  year: string;
  runtime: string;
  imdbId: string;
  description: string;
  videoUrl: string;
  embedUrl: string;
  posterUrl: string;
} | null> {
  const preset = CURATED_ARCHIVE_FILMS.find((f) => f.id === archiveId);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(archiveId)}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      metadata?: {
        title?: string | string[];
        year?: string | number;
        runtime?: string;
        description?: string | string[];
      };
      files?: Array<{ name?: string; format?: string; size?: string | number }>;
    };
    const files = data.files ?? [];
    const mp4Files = files.filter(
      (f) =>
        typeof f.name === 'string' &&
        f.name.toLowerCase().endsWith('.mp4') &&
        !f.name.toLowerCase().includes('.thumbs'),
    );
    mp4Files.sort((a, b) => {
      const aH264 = String(a.format || '').toLowerCase().includes('mpeg4') ? 0 : 1;
      const bH264 = String(b.format || '').toLowerCase().includes('mpeg4') ? 0 : 1;
      if (aH264 !== bH264) return aH264 - bH264;
      return Number(b.size || 0) - Number(a.size || 0);
    });
    const bestFile = mp4Files[0]?.name;
    const rawTitle = Array.isArray(data.metadata?.title)
      ? data.metadata?.title[0]
      : data.metadata?.title;
    const rawDesc = Array.isArray(data.metadata?.description)
      ? data.metadata?.description[0]
      : data.metadata?.description;

    return {
      id: archiveId,
      title: String(rawTitle || preset?.title || archiveId).trim(),
      year: String(data.metadata?.year || preset?.year || 'Archive'),
      runtime: String(data.metadata?.runtime || preset?.runtime || 'HD'),
      imdbId: preset?.imdbId || '',
      description: String(
        rawDesc || preset?.description || 'Direct open-archive movie stream.',
      )
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 320),
      videoUrl: bestFile
        ? `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodeURI(bestFile)}`
        : '',
      embedUrl: `https://archive.org/embed/${encodeURIComponent(archiveId)}`,
      posterUrl: `https://archive.org/services/img/${encodeURIComponent(archiveId)}`,
    };
  } catch {
    if (!preset) return null;
    return {
      id: preset.id,
      title: preset.title,
      year: preset.year,
      runtime: preset.runtime,
      imdbId: preset.imdbId,
      description: preset.description,
      videoUrl: '',
      embedUrl: `https://archive.org/embed/${encodeURIComponent(preset.id)}`,
      posterUrl: `https://archive.org/services/img/${encodeURIComponent(preset.id)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function shouldUseStaticCinemaMode(): boolean {
  return isKnownStaticHostname() || getCachedBackendState() === false;
}
