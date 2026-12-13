export type VideoServerKind = 'direct' | 'archive' | 'external';

export interface VideoServerSource {
  id: string;
  label: string;
  host: string;
  kind: VideoServerKind;
  moviePathTemplate?: string;
  tvPathTemplate?: string;
  animePathTemplate?: string;
  note: string;
}

export const DEFAULT_EXTERNAL_SERVER_ID = 'vidzee';

export const VIDEO_EMBED_SERVERS: VideoServerSource[] = [
  {
    id: 'direct',
    label: 'Direct MP4 Stream',
    host: 'lux.stream',
    kind: 'direct',
    note: 'Fast Range-seeking native MP4 player',
  },
  {
    id: 'archive',
    label: 'Archive Player',
    host: 'archive.org',
    kind: 'archive',
    note: 'Internet Archive built-in player via Lux gateway',
  },
  {
    id: 'vidzee',
    label: 'vidzee.wtf',
    host: 'vidzee.wtf',
    kind: 'external',
    moviePathTemplate: 'https://player.vidzee.wtf/embed/movie/{id}',
    tvPathTemplate: 'https://player.vidzee.wtf/embed/tv/{id}/{s}/{e}',
    note: 'Recommended · Acme & English streams (TMDB/IMDb ID)',
  },
  {
    id: 'vidlink',
    label: 'vidlink.pro',
    host: 'vidlink.pro',
    kind: 'external',
    moviePathTemplate: 'https://vidlink.pro/movie/{id}?autoplay=true',
    tvPathTemplate: 'https://vidlink.pro/tv/{id}/{s}/{e}?autoplay=true',
    animePathTemplate: 'https://vidlink.pro/anime/{id}/{e}/{lang}?autoplay=true',
    note: 'Clean 4K player · Movies & TV',
  },
  {
    id: 'vidfast',
    label: 'vidfast.pro',
    host: 'vidfast.pro',
    kind: 'external',
    moviePathTemplate: 'https://vidfast.pro/movie/{id}?autoPlay=true',
    tvPathTemplate: 'https://vidfast.pro/tv/{id}/{s}/{e}?autoPlay=true',
    note: 'Fast adaptive mirror · Movies & TV',
  },
  {
    id: 'cinemaos',
    label: 'cinemaos.in',
    host: 'cinemaos.in',
    kind: 'external',
    moviePathTemplate: 'https://cinemaos.in/player/{id}',
    tvPathTemplate: 'https://cinemaos.in/player/{id}/{s}/{e}',
    animePathTemplate: 'https://cinemaos.in/player/{id}',
    note: 'Multi-source mirror (TMDB/IMDb)',
  },
  {
    id: 'vidnest',
    label: 'vidnest.fun',
    host: 'vidnest.fun',
    kind: 'external',
    moviePathTemplate: 'https://vidnest.fun/movie/{id}',
    tvPathTemplate: 'https://vidnest.fun/tv/{id}/{s}/{e}',
    animePathTemplate: 'https://vidnest.fun/anime/{id}/{e}/{lang}',
    note: 'Multi-mirror Movies & TV',
  },
  {
    id: 'vidzee-v2',
    label: 'vidzee.wtf/v2/',
    host: 'vidzee.wtf/v2/',
    kind: 'external',
    moviePathTemplate: 'https://player.vidzee.wtf/v2/embed/movie/{id}',
    tvPathTemplate: 'https://player.vidzee.wtf/v2/embed/tv/{id}/{s}/{e}',
    note: 'External embed server v2 (TMDB/IMDb ID)',
  },
  {
    id: 'mappletv-uk',
    label: 'mappletv.uk',
    host: 'mappletv.uk',
    kind: 'external',
    moviePathTemplate: 'https://mappletv.uk/watch/movie/{id}',
    tvPathTemplate: 'https://mappletv.uk/watch/tv/{id}-{s}-{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'embed-filmu',
    label: 'embed.filmu.in',
    host: 'embed.filmu.in',
    kind: 'external',
    moviePathTemplate: 'https://embed.filmu.in/embed/movie/{id}',
    tvPathTemplate: 'https://embed.filmu.in/embed/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB/IMDb ID)',
  },
  {
    id: 'vidsrc-to',
    label: 'vidsrc.to',
    host: 'vidsrc.to',
    kind: 'external',
    moviePathTemplate: 'https://vidsrc.to/embed/movie/{id}',
    tvPathTemplate: 'https://vidsrc.to/embed/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB/IMDb ID)',
  },
  {
    id: 'mapple-uk',
    label: 'mapple.uk',
    host: 'mapple.uk',
    kind: 'external',
    moviePathTemplate: 'https://mapple.uk/watch/movie/{id}',
    tvPathTemplate: 'https://mapple.uk/watch/tv/{id}-{s}-{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'mapplee-com',
    label: 'mapplee.com',
    host: 'mapplee.com',
    kind: 'external',
    moviePathTemplate: 'https://mapplee.com/watch/movie/{id}',
    tvPathTemplate: 'https://mapplee.com/watch/tv/{id}-{s}-{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'mapple-rip',
    label: 'mapple.rip',
    host: 'mapple.rip',
    kind: 'external',
    moviePathTemplate: 'https://mapple.rip/watch/movie/{id}',
    tvPathTemplate: 'https://mapple.rip/watch/tv/{id}-{s}-{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'moviesapi-to',
    label: 'moviesapi.to',
    host: 'moviesapi.to',
    kind: 'external',
    moviePathTemplate: 'https://moviesapi.to/movie/{id}',
    tvPathTemplate: 'https://moviesapi.to/tv/{id}-{s}-{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'vidrock-ru',
    label: 'vidrock.ru',
    host: 'vidrock.ru',
    kind: 'external',
    moviePathTemplate: 'https://vidrock.ru/movie/{id}',
    tvPathTemplate: 'https://vidrock.ru/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'nxsha-space',
    label: 'nxsha.space',
    host: 'nxsha.space',
    kind: 'external',
    moviePathTemplate: 'https://nxsha.space/movie/{id}',
    tvPathTemplate: 'https://nxsha.space/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'vidsuper-net',
    label: 'vidsuper.net',
    host: 'vidsuper.net',
    kind: 'external',
    moviePathTemplate: 'https://vidsuper.net/movie/{id}',
    tvPathTemplate: 'https://vidsuper.net/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'vidcore-net',
    label: 'vidcore.net',
    host: 'vidcore.net',
    kind: 'external',
    moviePathTemplate: 'https://vidcore.net/movie/{id}',
    tvPathTemplate: 'https://vidcore.net/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB ID)',
  },
  {
    id: 'vidfast-vc',
    label: 'vidfast.vc',
    host: 'vidfast.vc',
    kind: 'external',
    moviePathTemplate: 'https://vidfast.vc/movie/{id}',
    tvPathTemplate: 'https://vidfast.vc/tv/{id}/{s}/{e}',
    note: 'External embed server (TMDB/IMDb ID)',
  },
];

export function sanitizeExternalMediaId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
}

export function buildServerTargetUrl(options: {
  serverId: string;
  externalId: string;
  mediaType?: 'movie' | 'tv' | 'anime';
  season?: number;
  episode?: number;
  animeAudio?: 'sub' | 'dub';
  proxyThroughLuxGateway?: boolean;
}): { rawUrl: string | null; frameUrl: string | null; server: VideoServerSource } {
  const server =
    VIDEO_EMBED_SERVERS.find((s) => s.id === options.serverId) || VIDEO_EMBED_SERVERS[0];

  if (server.kind !== 'external') {
    return { rawUrl: null, frameUrl: null, server };
  }

  const cleanId = sanitizeExternalMediaId(options.externalId);
  if (!cleanId) {
    const baseHome = `https://${server.host.replace(/\/+$/, '')}`;
    const frameUrl = options.proxyThroughLuxGateway
      ? `/gw/https/${server.host.replace(/\/+$/, '')}`
      : baseHome;
    return { rawUrl: baseHome, frameUrl, server };
  }

  const mediaType = options.mediaType || 'movie';
  const template =
    mediaType === 'anime'
      ? server.animePathTemplate || server.tvPathTemplate || server.moviePathTemplate
      : mediaType === 'tv'
        ? server.tvPathTemplate || server.moviePathTemplate
        : server.moviePathTemplate;

  const sNum = Math.max(1, Math.floor(options.season || 1));
  const eNum = Math.max(1, Math.floor(options.episode || 1));
  const lang = options.animeAudio === 'dub' ? 'dub' : 'sub';

  const rawUrl = (template || `https://${server.host}`)
    .replace('{id}', encodeURIComponent(cleanId))
    .replace('{s}', String(sNum))
    .replace('{e}', String(eNum))
    .replace('{lang}', lang);

  let frameUrl = rawUrl;
  if (options.proxyThroughLuxGateway) {
    try {
      const parsed = new URL(rawUrl);
      const scheme = parsed.protocol.replace(':', '');
      frameUrl = `/gw/${scheme}/${parsed.host}${parsed.pathname}${parsed.search}`;
    } catch {
      frameUrl = rawUrl;
    }
  }

  return { rawUrl, frameUrl, server };
}
