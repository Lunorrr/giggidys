import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Box,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ExternalLink,
  EyeOff,
  Film,
  Info,
  LayoutGrid,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Shuffle,
  Star,
  Tv,
  X,
} from 'lucide-react';
import type {
  CinemaMetaDetails,
  CinemaNativeStreamResult,
  CinemaRow,
  CinemaSubtitleTrack,
  CinemaTitleItem,
} from '../utils/cinemaCatalog';
import {
  discoverCinemaClient,
  fetchCinemaMetaClient,
  fetchCinemaRowsClient,
  resolveArchiveStreamClient,
  sanitizeCinemaRowForStatic,
  shouldUseStaticCinemaMode,
  unwrapStaticImageUrl,
} from '../utils/clientCinemaEngine';
import {
  DEFAULT_EXTERNAL_SERVER_ID,
  VIDEO_EMBED_SERVERS,
  buildServerTargetUrl,
  type VideoServerSource,
} from '../utils/mediaServers';
import { isBackendAvailable, markBackendUnavailable } from '../utils/runtimeEnv';
import { launchInAboutBlank } from '../utils/proxyEngine';
import { ConcaveDomeGrid, type ConcaveDomeItem } from './ConcaveDomeGrid';
import { NativeCinemaPlayer } from './NativeCinemaPlayer';
import { ServerDropdown } from './ServerDropdown';

export type DiscoverMovieItem = CinemaTitleItem;

interface ResolvedStream {
  id: string;
  title: string;
  year: string;
  runtime: string;
  rating?: string;
  imdbId?: string;
  tmdbId?: string;
  mediaType?: 'movie' | 'series';
  description: string;
  videoUrl: string;
  embedUrl: string;
  posterUrl: string;
  backdropUrl?: string;
  nativeProvider?: string;
  subtitles?: CinemaSubtitleTrack[];
  source: 'cinemeta' | 'imdb' | 'archive';
}

interface MoviesViewProps {
  onOpenExternalUrl: (url: string, title: string) => void;
}

const DISCOVER_CATEGORIES = [
  { id: 'all', label: 'All Cinema' },
  { id: 'vault', label: '500K+ Vault' },
  { id: 'popular', label: 'Popular' },
  { id: 'top-rated', label: 'Top Rated' },
  { id: 'series', label: 'TV Series' },
  { id: 'action', label: 'Action' },
  { id: 'sci-fi', label: 'Sci-Fi' },
  { id: 'horror', label: 'Horror' },
  { id: 'thriller', label: 'Thriller' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'drama', label: 'Drama' },
  { id: 'crime', label: 'Crime' },
  { id: 'animation', label: 'Animation' },
  { id: 'documentary', label: 'Documentary' },
  { id: 'archive', label: 'Direct Archive' },
];

const VAULT_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

interface PosterImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

function PosterImage({ src, alt, className = '', priority = false }: PosterImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#161822] via-[#0c0d13] to-[#06070a] p-3 text-center ${className}`}
      >
        <Film className="w-6 h-6 text-white/30" />
        <span className="text-[11px] font-semibold text-[#C8C4BC] line-clamp-3 leading-snug">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

interface CinemaCardProps {
  item: CinemaTitleItem;
  rank?: number;
  index: number;
  onSelect: (item: CinemaTitleItem) => void;
  onQuickPlay?: (item: CinemaTitleItem) => void;
  compactWidth?: boolean;
}

function CinemaPosterCard({
  item,
  rank,
  index,
  onSelect,
  onQuickPlay,
  compactWidth = false,
}: CinemaCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const rx = (0.5 - py) * 9;
    const ry = (px - 0.5) * 11;
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const cardBody = (
    <button
      ref={cardRef as unknown as React.RefObject<HTMLButtonElement>}
      type="button"
      onPointerMove={handlePointerMove as unknown as React.PointerEventHandler<HTMLButtonElement>}
      onPointerLeave={handlePointerLeave}
      onClick={() => onSelect(item)}
      aria-label={`${item.title}${item.year ? ` (${item.year})` : ''}`}
      className="lux-netflix-card group relative block text-left rounded-xl overflow-hidden bg-[#0c0d12] border border-white/[0.09] aspect-[2/3] w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--lux-accent)] select-none"
    >
      <PosterImage
        src={item.posterUrl}
        alt={item.title}
        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
      />

      {/* Specular Cursor Glare + Metallic Sheen Sweep */}
      <div aria-hidden="true" className="lux-card-glare pointer-events-none absolute inset-0 z-10" />
      <div
        aria-hidden="true"
        className="lux-sheen-bar pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent z-10"
      />

      {/* Bottom Cinematic Gradient & Quick Info */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/65 to-transparent opacity-85 group-hover:opacity-100 transition-opacity z-10"
      />

      {/* Hover Visual Play Cue (non-interactive so clicking center opens details cleanly) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#e50914]/92 text-white shadow-[0_10px_28px_rgba(229,9,20,0.6)] flex items-center justify-center opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-200"
      >
        <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
      </span>

      {/* Rating & Type Top Markers (Unboxed Clean Typography) */}
      <div className="pointer-events-none absolute top-2 inset-x-2.5 z-20 flex items-center justify-between text-[10.5px] font-mono-tabular">
        {item.rating && item.rating !== 'Open' ? (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[#f5c518] font-semibold">
            <Star className="w-2.5 h-2.5 fill-current" />
            <span>{item.rating}</span>
          </span>
        ) : (
          <span />
        )}
        {item.mediaType === 'series' && (
          <span className="px-1.5 py-0.5 rounded bg-[#e50914]/90 text-white text-[9.5px] font-bold tracking-wider uppercase">
            Series
          </span>
        )}
      </div>

      {/* Title & Metadata Footer */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 z-20 flex flex-col gap-0.5">
        <h4 className="text-xs sm:text-[13px] font-bold text-[#F5F3EF] leading-tight line-clamp-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
          {item.title}
        </h4>
        <p className="text-[10.5px] font-mono-tabular text-[#B6B3AC] truncate">
          {[item.year, item.runtime || item.genres[0]].filter(Boolean).join(' · ')}
        </p>
      </div>
    </button>
  );

  if (typeof rank === 'number') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.38,
          delay: Math.min(index * 0.035, 0.35),
          ease: [0.22, 1, 0.36, 1],
        }}
        className="group relative flex items-end shrink-0 w-[216px] sm:w-[244px] pl-11 sm:pl-14 snap-start"
      >
        <span
          aria-hidden="true"
          className="lux-top10-numeral pointer-events-none select-none absolute left-0.5 bottom-[-4px] z-0 text-[96px] sm:text-[116px]"
        >
          {rank}
        </span>
        <div className="relative z-10 w-full">{cardBody}</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.34,
        delay: Math.min(index * 0.025, 0.32),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={compactWidth ? 'shrink-0 w-[150px] sm:w-[172px] snap-start' : 'w-full'}
    >
      {cardBody}
    </motion.div>
  );
}

interface CinemaSwimlaneProps {
  row: CinemaRow;
  onSelect: (item: CinemaTitleItem) => void;
  onQuickPlay: (item: CinemaTitleItem) => void;
}

function CinemaSwimlane({ row, onSelect, onQuickPlay }: CinemaSwimlaneProps) {
  const railRef = useRef<HTMLDivElement | null>(null);

  const scrollRail = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const distance = Math.max(320, rail.clientWidth * 0.78);
    rail.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  return (
    <section aria-label={row.title} className="relative flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3 px-1">
        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
          <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#F5F3EF] flex items-center gap-2">
            {row.kind === 'ranked' && (
              <span className="inline-block w-1.5 h-5 rounded-full bg-[#e50914] shadow-[0_0_12px_rgba(229,9,20,0.8)]" />
            )}
            <span>{row.title}</span>
          </h3>
          {row.subtitle && (
            <span className="text-xs text-[#8E8B84]">{row.subtitle}</span>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Scroll ${row.title} left`}
            onClick={() => scrollRail(-1)}
            className="w-8 h-8 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.12] text-[#D6D2C9] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={`Scroll ${row.title} right`}
            onClick={() => scrollRail(1)}
            className="w-8 h-8 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.12] text-[#D6D2C9] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={railRef}
        className="no-scrollbar flex items-stretch gap-3.5 sm:gap-4 overflow-x-auto pb-3 pt-1 px-1 snap-x snap-mandatory scroll-smooth"
      >
        {row.items.map((item, idx) => (
          <CinemaPosterCard
            key={`${row.id}-${item.id}`}
            item={item}
            rank={row.kind === 'ranked' ? idx + 1 : undefined}
            index={idx}
            compactWidth
            onSelect={onSelect}
            onQuickPlay={onQuickPlay}
          />
        ))}
      </div>
    </section>
  );
}

export function MoviesView({ onOpenExternalUrl }: MoviesViewProps) {
  const [category, setCategory] = useState('all');
  const [vaultLetter, setVaultLetter] = useState('a');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  const [rows, setRows] = useState<CinemaRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [catalogSizeLabel, setCatalogSizeLabel] = useState('500,000+');
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const [movies, setMovies] = useState<CinemaTitleItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const [detailMovie, setDetailMovie] = useState<CinemaTitleItem | null>(null);
  const [detailMeta, setDetailMeta] = useState<CinemaMetaDetails | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [modalSeason, setModalSeason] = useState(1);
  const [modalEpisode, setModalEpisode] = useState(1);
  const [showTrailer, setShowTrailer] = useState(false);

  const [selectedStream, setSelectedStream] = useState<ResolvedStream | null>(null);
  const [loadingStream, setLoadingStream] = useState(false);
  const [resolvingNative, setResolvingNative] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [selectedServerId, setSelectedServerId] = useState<string>(DEFAULT_EXTERNAL_SERVER_ID);
  const [customMediaId, setCustomMediaId] = useState<string>('');
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [backendOnline, setBackendOnline] = useState<boolean>(() => !shouldUseStaticCinemaMode());
  const [browseStyle, setBrowseStyle] = useState<'rows' | 'dome'>('rows');
  const [proxyServerEmbed, setProxyServerEmbed] = useState<boolean>(() => !shouldUseStaticCinemaMode());

  const theaterRef = useRef<HTMLDivElement | null>(null);
  const resolveSessionRef = useRef(0);

  const isBrowseMode = category === 'all' && !submittedQuery;

  // Load Netflix-style swimlanes on mount (Express backend or direct CORS Cinemeta/Archive)
  useEffect(() => {
    let active = true;
    setLoadingRows(true);

    (async () => {
      const hasBackend = await isBackendAvailable();
      if (!active) return;
      setBackendOnline(hasBackend);
      if (!hasBackend) {
        setProxyServerEmbed(false);
      }

      if (hasBackend) {
        try {
          const res = await fetch('/api/movies/rows');
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.includes('application/json')) {
            const data = (await res.json()) as {
              ok?: boolean;
              catalogSizeLabel?: string;
              rows?: CinemaRow[];
            };
            if (active && data?.ok && Array.isArray(data.rows) && data.rows.length > 0) {
              setRows(data.rows);
              if (data.catalogSizeLabel) setCatalogSizeLabel(data.catalogSizeLabel);
              return;
            }
          } else {
            markBackendUnavailable();
            if (active) {
              setBackendOnline(false);
              setProxyServerEmbed(false);
            }
          }
        } catch {
          markBackendUnavailable();
          if (active) {
            setBackendOnline(false);
            setProxyServerEmbed(false);
          }
        }
      }

      const clientRows = await fetchCinemaRowsClient();
      if (active) {
        setRows(clientRows.map(sanitizeCinemaRowForStatic));
      }
    })().finally(() => {
      if (active) setLoadingRows(false);
    });

    return () => {
      active = false;
    };
  }, []);

  // Load filtered category grid, 500K+ Vault letter shards, or global live search results
  useEffect(() => {
    if (isBrowseMode) return;
    let active = true;
    setLoadingCatalog(true);

    (async () => {
      const hasBackend = await isBackendAvailable();
      if (hasBackend) {
        try {
          const params = new URLSearchParams();
          params.set('category', category === 'all' ? 'popular' : category);
          if (category === 'vault' && !submittedQuery) {
            params.set('letter', vaultLetter);
          }
          if (submittedQuery) params.set('q', submittedQuery);

          const res = await fetch(`/api/movies/discover?${params.toString()}`);
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.includes('application/json')) {
            const data = (await res.json()) as {
              ok?: boolean;
              items?: CinemaTitleItem[];
              hasMore?: boolean;
            };
            if (active && data?.ok && Array.isArray(data.items)) {
              setMovies(data.items);
              setHasMore(Boolean(data.hasMore));
              return;
            }
          } else {
            markBackendUnavailable();
          }
        } catch {
          markBackendUnavailable();
        }
      }

      const clientRes = await discoverCinemaClient({
        category: category === 'all' ? 'popular' : category,
        q: submittedQuery,
        letter: vaultLetter,
        skip: 0,
      });
      if (active) {
        setMovies(
          clientRes.items.map((item) => ({
            ...item,
            posterUrl: unwrapStaticImageUrl(item.posterUrl, item.imdbId),
            backdropUrl: unwrapStaticImageUrl(item.backdropUrl || item.posterUrl, item.imdbId),
          })),
        );
        setHasMore(clientRes.hasMore);
      }
    })().finally(() => {
      if (active) setLoadingCatalog(false);
    });

    return () => {
      active = false;
    };
  }, [category, vaultLetter, submittedQuery, isBrowseMode]);

  const spotlightItems = useMemo(() => {
    const trending =
      rows.find((r) => r.id === 'trending-top10')?.items ??
      rows.find((r) => r.id === 'trending')?.items ??
      rows.find((r) => r.id === 'top-rated')?.items ??
      rows[0]?.items ??
      [];
    return trending.slice(0, 6);
  }, [rows]);

  // Auto-advance hero spotlight
  useEffect(() => {
    if (!isBrowseMode || spotlightItems.length < 2 || detailMovie || selectedStream || heroPaused) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % spotlightItems.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [isBrowseMode, spotlightItems.length, detailMovie, selectedStream, heroPaused]);

  const activeHero = spotlightItems[heroIndex % Math.max(1, spotlightItems.length)] ?? null;

  // Hydrate full metadata (TMDB ID, cast, director, TV seasons/episodes) when detail modal opens
  const openDetailModal = useCallback((movie: CinemaTitleItem) => {
    setShowTrailer(false);
    setDetailMovie(movie);
    setDetailMeta(null);
    setModalSeason(1);
    setModalEpisode(1);
    if (!movie.imdbId || !/^tt\d+$/i.test(movie.imdbId) || movie.source === 'archive') {
      setLoadingMeta(false);
      return;
    }
    setLoadingMeta(true);
    const metaType = movie.mediaType === 'series' ? 'series' : 'movie';

    (async () => {
      const hasBackend = await isBackendAvailable();
      if (hasBackend) {
        try {
          const res = await fetch(`/api/movies/meta?id=${encodeURIComponent(movie.imdbId)}&type=${metaType}`);
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.includes('application/json')) {
            const data = (await res.json()) as { ok?: boolean; meta?: CinemaMetaDetails };
            if (data?.ok && data.meta) {
              setDetailMeta(data.meta);
              if (data.meta.seasons.length > 0) {
                const firstSeason = data.meta.seasons[0];
                setModalSeason(firstSeason.season);
                setModalEpisode(firstSeason.episodes[0]?.episode ?? 1);
              }
              return;
            }
          }
        } catch {
          // fall through to direct Cinemeta metadata
        }
      }

      const clientMeta = await fetchCinemaMetaClient(movie.imdbId, metaType);
      if (clientMeta) {
        setDetailMeta(clientMeta);
        if (clientMeta.seasons.length > 0) {
          const firstSeason = clientMeta.seasons[0];
          setModalSeason(firstSeason.season);
          setModalEpisode(firstSeason.episodes[0]?.episode ?? 1);
        }
      }
    })().finally(() => {
      setLoadingMeta(false);
    });
  }, []);

  // Escape closes detail modal cleanly
  useEffect(() => {
    if (!detailMovie) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailMovie(null);
        setShowTrailer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailMovie]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
  };

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const hasBackend = await isBackendAvailable();
      if (hasBackend) {
        const params = new URLSearchParams();
        params.set('category', category === 'all' ? 'popular' : category);
        if (category === 'vault' && !submittedQuery) {
          params.set('letter', vaultLetter);
        }
        params.set('skip', String(movies.length));
        const res = await fetch(`/api/movies/discover?${params.toString()}`);
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const data =
          res.ok && ct.includes('application/json')
            ? ((await res.json().catch(() => null)) as {
                ok?: boolean;
                items?: CinemaTitleItem[];
                hasMore?: boolean;
              } | null)
            : null;
        if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
          setMovies((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const appended = data.items!.filter((item) => !seen.has(item.id));
            return [...prev, ...appended];
          });
          setHasMore(Boolean(data.hasMore));
          return;
        }
      }

      const clientRes = await discoverCinemaClient({
        category: category === 'all' ? 'popular' : category,
        q: submittedQuery,
        letter: vaultLetter,
        skip: movies.length,
      });
      if (clientRes.items.length > 0) {
        setMovies((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const appended = clientRes.items.filter((item) => !seen.has(item.id));
          return [...prev, ...appended];
        });
        setHasMore(clientRes.hasMore);
      } else {
        setHasMore(false);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const resolveNativeEnglishStream = useCallback(
    async (opts: {
      sessionId: number;
      type: 'movie' | 'tv';
      tmdbId: string;
      imdbId: string;
      season: number;
      episode: number;
    }) => {
      const hasBackend = await isBackendAvailable();
      if (!hasBackend) {
        // On GitHub Pages / jsDelivr SVG static hosts, go straight to direct external server mirrors
        if (resolveSessionRef.current === opts.sessionId) {
          setSelectedServerId(DEFAULT_EXTERNAL_SERVER_ID);
          setResolvingNative(false);
        }
        return;
      }

      setResolvingNative(true);
      try {
        const params = new URLSearchParams({
          type: opts.type,
          tmdbId: opts.tmdbId,
          imdbId: opts.imdbId,
          season: String(opts.season),
          episode: String(opts.episode),
        });
        const res = await fetch(`/api/cinema/resolve?${params.toString()}`);
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const data =
          res.ok && ct.includes('application/json')
            ? ((await res.json().catch(() => null)) as CinemaNativeStreamResult | null)
            : null;
        if (resolveSessionRef.current !== opts.sessionId) return;
        if (data?.ok && data.streamUrl) {
          setSelectedStream((prev) =>
            prev
              ? {
                  ...prev,
                  videoUrl: data.streamUrl,
                  nativeProvider: data.provider || 'Lux Native HD',
                  subtitles: data.subtitles || [],
                }
              : prev,
          );
          setSelectedServerId('direct');
        } else {
          setSelectedStream((prev) =>
            prev
              ? {
                  ...prev,
                  videoUrl: '',
                  subtitles: data?.subtitles || [],
                }
              : prev,
          );
          setSelectedServerId(DEFAULT_EXTERNAL_SERVER_ID);
        }
      } catch {
        if (resolveSessionRef.current === opts.sessionId) {
          setSelectedServerId(DEFAULT_EXTERNAL_SERVER_ID);
        }
      } finally {
        if (resolveSessionRef.current === opts.sessionId) {
          setResolvingNative(false);
        }
      }
    },
    [],
  );

  const handleWatchMovie = async (
    movie: CinemaTitleItem,
    opts?: { season?: number; episode?: number; overrideTmdbId?: string },
  ) => {
    const sessionId = ++resolveSessionRef.current;
    setDetailMovie(null);
    setShowTrailer(false);
    setStreamError(null);

    const hasBackend = await isBackendAvailable();
    if (!hasBackend) {
      setBackendOnline(false);
      setProxyServerEmbed(false);
    }

    if (movie.source === 'archive' || movie.archiveId) {
      const archiveKey = movie.archiveId || movie.id;
      setLoadingStream(true);
      setResolvingNative(true);
      try {
        if (hasBackend) {
          const res = await fetch(`/api/movies/stream?id=${encodeURIComponent(archiveKey)}`);
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.includes('application/json')) {
            const data = (await res.json().catch(() => null)) as
              | (ResolvedStream & { ok?: boolean; error?: string })
              | null;
            if (resolveSessionRef.current !== sessionId) return;
            if (data?.ok) {
              setSelectedStream({
                ...data,
                source: 'archive',
                mediaType: 'movie',
                nativeProvider: 'Open Archive HD',
              });
              setCustomMediaId(data.imdbId || movie.imdbId || '');
              setMediaType('movie');
              setSelectedServerId(data.videoUrl ? 'direct' : 'archive');
              return;
            }
          }
        }

        const archiveData = await resolveArchiveStreamClient(archiveKey);
        if (resolveSessionRef.current !== sessionId) return;
        if (!archiveData) {
          setStreamError('Unable to load archive film stream.');
          return;
        }
        setSelectedStream({
          ...archiveData,
          source: 'archive',
          mediaType: 'movie',
          nativeProvider: 'Open Archive Direct HD',
        });
        setCustomMediaId(archiveData.imdbId || movie.imdbId || '');
        setMediaType('movie');
        setSelectedServerId(archiveData.videoUrl ? 'direct' : 'archive');
      } catch {
        setStreamError('Unable to reach cinema stream resolver.');
      } finally {
        if (resolveSessionRef.current === sessionId) {
          setLoadingStream(false);
          setResolvingNative(false);
        }
      }
      return;
    }

    let resolvedTmdb = opts?.overrideTmdbId || movie.tmdbId || '';
    const isSeries = movie.mediaType === 'series';
    const targetSeason = opts?.season ?? 1;
    const targetEpisode = opts?.episode ?? 1;

    setResolvingNative(hasBackend);
    setSelectedStream({
      id: movie.id,
      title: movie.title,
      year: movie.year,
      runtime: movie.runtime,
      rating: movie.rating,
      imdbId: movie.imdbId,
      tmdbId: resolvedTmdb,
      mediaType: movie.mediaType,
      description: movie.description,
      videoUrl: '',
      embedUrl: '',
      posterUrl: unwrapStaticImageUrl(movie.posterUrl, movie.imdbId),
      backdropUrl: unwrapStaticImageUrl(movie.backdropUrl || movie.posterUrl, movie.imdbId),
      source: movie.source,
    });
    setMediaType(isSeries ? 'tv' : 'movie');
    if (isSeries) {
      setSeason(targetSeason);
      setEpisode(targetEpisode);
    }

    // Resolve TMDB ID cleanly if missing so Vidzee/Vidlink mirrors target the exact release
    if (!resolvedTmdb && movie.imdbId && /^tt\d+$/i.test(movie.imdbId)) {
      try {
        const metaType = isSeries ? 'series' : 'movie';
        if (hasBackend) {
          const res = await fetch(`/api/movies/meta?id=${encodeURIComponent(movie.imdbId)}&type=${metaType}`);
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          const data =
            res.ok && ct.includes('application/json')
              ? ((await res.json().catch(() => null)) as {
                  ok?: boolean;
                  meta?: CinemaMetaDetails;
                } | null)
              : null;
          if (resolveSessionRef.current !== sessionId) return;
          if (data?.ok && data.meta?.tmdbId) {
            resolvedTmdb = data.meta.tmdbId;
          }
        } else {
          const clientMeta = await fetchCinemaMetaClient(movie.imdbId, metaType);
          if (resolveSessionRef.current !== sessionId) return;
          if (clientMeta?.tmdbId) {
            resolvedTmdb = clientMeta.tmdbId;
          }
        }
        if (resolvedTmdb) {
          setSelectedStream((prev) => (prev ? { ...prev, tmdbId: resolvedTmdb } : prev));
        }
      } catch {
        // Fallback smoothly to IMDb ID
      }
    }

    const bestId = resolvedTmdb || movie.imdbId || movie.id || '';
    setCustomMediaId(bestId);

    await resolveNativeEnglishStream({
      sessionId,
      type: isSeries ? 'tv' : 'movie',
      tmdbId: resolvedTmdb,
      imdbId: movie.imdbId,
      season: targetSeason,
      episode: targetEpisode,
    });
  };

  const handleOpenExternalServerTheater = (serverId = DEFAULT_EXTERNAL_SERVER_ID) => {
    const sessionId = ++resolveSessionRef.current;
    setDetailMovie(null);
    setResolvingNative(false);
    setSelectedStream({
      id: 'external-theater',
      title: 'Lux Stream Theater',
      year: 'Live',
      runtime: `${VIDEO_EMBED_SERVERS.length} Mirrors`,
      description:
        'Stream verified English HD directly through Lux Native Relay or switch across 18 school-safe tunneled mirrors.',
      videoUrl: '',
      embedUrl: '',
      posterUrl: '',
      source: 'cinemeta',
    });
    const activeId = customMediaId || '550';
    setCustomMediaId(activeId);
    setMediaType('movie');
    if (serverId === 'direct') {
      void resolveNativeEnglishStream({
        sessionId,
        type: 'movie',
        tmdbId: activeId,
        imdbId: '',
        season: 1,
        episode: 1,
      });
    } else {
      setSelectedServerId(serverId);
    }
  };

  const handleSelectServer = (server: VideoServerSource) => {
    if (server.id === 'direct' && !selectedStream?.videoUrl && customMediaId) {
      const sessionId = ++resolveSessionRef.current;
      void resolveNativeEnglishStream({
        sessionId,
        type: mediaType,
        tmdbId: selectedStream?.tmdbId || customMediaId,
        imdbId: selectedStream?.imdbId || '',
        season,
        episode,
      });
      return;
    }
    setSelectedServerId(server.id);
  };

  const handleCycleNextServer = () => {
    const playable = VIDEO_EMBED_SERVERS.filter((s) =>
      selectedStream?.videoUrl ? true : s.kind === 'external',
    );
    const list = playable.length > 0 ? playable : VIDEO_EMBED_SERVERS;
    const idx = list.findIndex((s) => s.id === selectedServerId);
    const next = list[(idx + 1) % list.length];
    if (next) handleSelectServer(next);
  };

  const resolvedExternalTarget = useMemo(
    () =>
      buildServerTargetUrl({
        serverId: selectedServerId,
        externalId: customMediaId,
        mediaType,
        season,
        episode,
        proxyThroughLuxGateway: proxyServerEmbed,
      }),
    [selectedServerId, customMediaId, mediaType, season, episode, proxyServerEmbed],
  );

  const handleSurpriseMovie = () => {
    const pool = isBrowseMode
      ? rows.flatMap((r) => r.items)
      : movies;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      openDetailModal(pick);
    }
  };

  const activeModalSeasons = detailMeta?.seasons ?? [];
  const currentModalEpisodes =
    activeModalSeasons.find((s) => s.season === modalSeason)?.episodes ?? [];

  return (
    <section
      aria-label="Lux Cinema"
      className="lux-enter flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-6"
    >
      {selectedStream ? (
        <div ref={theaterRef} className="flex flex-col gap-3.5 max-w-[1360px] w-full mx-auto">
          {/* Theater Top Control Deck */}
          <div className="lux-tactile-deck rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  resolveSessionRef.current += 1;
                  setSelectedStream(null);
                  setStreamError(null);
                  setResolvingNative(false);
                }}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Cinema</span>
              </button>

              {selectedStream.videoUrl && selectedServerId === 'direct' && (
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-1 text-[11px] font-mono-tabular text-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Zero-Sandbox English HLS</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedStream.videoUrl && selectedServerId !== 'direct' && (
                <button
                  type="button"
                  onClick={() => setSelectedServerId('direct')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/45 hover:bg-emerald-500/30 text-emerald-100 px-3 py-2 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Use Native English HD</span>
                </button>
              )}

              <ServerDropdown
                selectedServerId={selectedServerId}
                hasDirectMp4={Boolean(selectedStream.videoUrl)}
                onSelectServer={handleSelectServer}
              />

              <button
                type="button"
                onClick={handleCycleNextServer}
                title="Switch to next server mirror"
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Next Server</span>
              </button>

              {resolvedExternalTarget.rawUrl && (
                <>
                  <a
                    href={resolvedExternalTarget.frameUrl || resolvedExternalTarget.rawUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Full Tab</span>
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      launchInAboutBlank(
                        resolvedExternalTarget.frameUrl || resolvedExternalTarget.rawUrl!,
                        `${selectedStream.title} · Drive`,
                      )
                    }
                    className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">about:blank</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* External Server TMDB / IMDb + Lux Gateway Tunnel Bar */}
          {(resolvedExternalTarget.server.kind === 'external' || mediaType === 'tv') && (
            <div className="lux-tactile-deck rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6D2C9]">
                  <Server className="w-3.5 h-3.5 text-[#e50914]" />
                  <span>
                    {selectedServerId === 'direct'
                      ? selectedStream.nativeProvider || 'Lux Native English HLS'
                      : resolvedExternalTarget.server.label}
                  </span>
                </span>

                <div className="flex items-center rounded-lg border border-white/[0.1] bg-black/40 overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setMediaType('movie')}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${
                      mediaType === 'movie'
                        ? 'bg-[#e50914] text-white font-semibold'
                        : 'text-[#84858D] hover:text-white'
                    }`}
                  >
                    Movie
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaType('tv')}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${
                      mediaType === 'tv'
                        ? 'bg-[#e50914] text-white font-semibold'
                        : 'text-[#84858D] hover:text-white'
                    }`}
                  >
                    TV
                  </button>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-[#84858D]">
                  <span>TMDB / IMDb ID</span>
                  <input
                    type="text"
                    value={customMediaId}
                    onChange={(e) => setCustomMediaId(e.target.value)}
                    placeholder="550 or tt0137523"
                    className="w-36 rounded-lg border border-white/[0.12] bg-black/50 px-2.5 py-1 text-xs font-mono-tabular text-[#F5F3EF] focus:outline-none focus:border-[#e50914]"
                  />
                </label>

                {selectedStream.tmdbId && selectedStream.imdbId && (
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular">
                    <button
                      type="button"
                      onClick={() => setCustomMediaId(selectedStream.tmdbId!)}
                      className={`rounded-md px-2 py-0.5 cursor-pointer border ${
                        customMediaId === selectedStream.tmdbId
                          ? 'border-[#e50914] text-white bg-[#e50914]/20'
                          : 'border-white/10 text-[#84858D] hover:text-white'
                      }`}
                    >
                      TMDB {selectedStream.tmdbId}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomMediaId(selectedStream.imdbId!)}
                      className={`rounded-md px-2 py-0.5 cursor-pointer border ${
                        customMediaId === selectedStream.imdbId
                          ? 'border-[#e50914] text-white bg-[#e50914]/20'
                          : 'border-white/10 text-[#84858D] hover:text-white'
                      }`}
                    >
                      {selectedStream.imdbId}
                    </button>
                  </div>
                )}

                {mediaType === 'tv' && (
                  <div className="flex items-center gap-1.5 text-xs text-[#84858D]">
                    <span>S</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={season}
                      onChange={(e) => {
                        const nextS = Math.max(1, Number(e.target.value) || 1);
                        setSeason(nextS);
                        const sid = ++resolveSessionRef.current;
                        void resolveNativeEnglishStream({
                          sessionId: sid,
                          type: 'tv',
                          tmdbId: selectedStream.tmdbId || customMediaId,
                          imdbId: selectedStream.imdbId || '',
                          season: nextS,
                          episode,
                        });
                      }}
                      className="w-14 rounded-lg border border-white/[0.12] bg-black/50 px-2 py-1 text-xs font-mono-tabular text-white"
                    />
                    <span>E</span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={episode}
                      onChange={(e) => {
                        const nextE = Math.max(1, Number(e.target.value) || 1);
                        setEpisode(nextE);
                        const sid = ++resolveSessionRef.current;
                        void resolveNativeEnglishStream({
                          sessionId: sid,
                          type: 'tv',
                          tmdbId: selectedStream.tmdbId || customMediaId,
                          imdbId: selectedStream.imdbId || '',
                          season,
                          episode: nextE,
                        });
                      }}
                      className="w-14 rounded-lg border border-white/[0.12] bg-black/50 px-2 py-1 text-xs font-mono-tabular text-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {backendOnline && (
                  <button
                    type="button"
                    onClick={() => setProxyServerEmbed((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                      proxyServerEmbed
                        ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-200'
                        : 'border-white/[0.1] bg-white/[0.03] text-[#84858D] hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{proxyServerEmbed ? 'School-Safe Tunnel: ON' : 'Direct Embed'}</span>
                  </button>
                )}
                {resolvedExternalTarget.rawUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExternalUrl(
                        resolvedExternalTarget.rawUrl!,
                        `${selectedStream.title} · ${resolvedExternalTarget.server.label}`,
                      )
                    }
                    className="lux-btn-ghost rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    Open in Lux Browser
                  </button>
                )}
              </div>
            </div>
          )}

          {/* OLED IMAX Theater Stage with Volumetric Aura */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="lux-cinema-aura pointer-events-none absolute -inset-4 rounded-[32px] bg-gradient-to-tr from-[#e50914]/25 via-amber-500/10 to-sky-500/20 blur-3xl"
            />
            <div className="relative lux-cinema-stage rounded-2xl overflow-hidden aspect-video w-full">
              {resolvingNative ? (
                <div className="relative w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-black">
                  {(selectedStream.backdropUrl || selectedStream.posterUrl) && (
                    <PosterImage
                      src={selectedStream.backdropUrl || selectedStream.posterUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-25 blur-sm scale-105"
                    />
                  )}
                  <div className="relative z-10 flex flex-col items-center gap-3">
                    <div className="w-14 h-14 rounded-full bg-black/75 border border-white/15 flex items-center justify-center shadow-[0_0_40px_rgba(229,9,20,0.45)]">
                      <Loader2 className="w-7 h-7 animate-spin text-[#e50914]" />
                    </div>
                    <p className="text-sm font-semibold text-white tracking-tight">
                      Resolving Verified English HD Stream...
                    </p>
                    <span className="text-xs font-mono-tabular text-[#B6B3AC]">
                      Zero-sandbox Lux HLS Relay · English Audio &amp; Captions
                    </span>
                  </div>
                </div>
              ) : selectedServerId === 'direct' && selectedStream.videoUrl ? (
                <NativeCinemaPlayer
                  src={selectedStream.videoUrl}
                  title={selectedStream.title}
                  posterUrl={selectedStream.backdropUrl || selectedStream.posterUrl}
                  providerLabel={selectedStream.nativeProvider || 'Lux Native HD'}
                  subtitles={selectedStream.subtitles}
                  onFallbackToMirror={() => setSelectedServerId(DEFAULT_EXTERNAL_SERVER_ID)}
                />
              ) : selectedServerId === 'archive' && selectedStream.embedUrl ? (
                <iframe
                  key={selectedStream.embedUrl}
                  src={selectedStream.embedUrl}
                  title={selectedStream.title}
                  allow="autoplay; fullscreen; picture-in-picture"
                  className="w-full h-full border-0 block"
                />
              ) : resolvedExternalTarget.frameUrl ? (
                <iframe
                  key={`${selectedServerId}:${resolvedExternalTarget.frameUrl}`}
                  src={resolvedExternalTarget.frameUrl}
                  title={`${selectedStream.title} (${resolvedExternalTarget.server.label})`}
                  allow="autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope"
                  referrerPolicy="no-referrer"
                  className="w-full h-full border-0 block"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
                  <Film className="w-8 h-8 text-white/30" />
                  <p className="text-sm text-[#D6D2C9]">
                    Enter a TMDB or IMDb ID above to play on {resolvedExternalTarget.server.label}.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Movie Info Footer */}
          <div className="lux-tactile-deck rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5 max-w-3xl">
              <div className="flex flex-wrap items-baseline gap-2 text-xs font-mono-tabular text-[#9E9B94]">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F3EF] mr-1">
                  {selectedStream.title}
                </h2>
                {selectedStream.rating && selectedStream.rating !== 'Open' && (
                  <span className="text-[#f5c518]">★ {selectedStream.rating}</span>
                )}
                {selectedStream.year && <span>· {selectedStream.year}</span>}
                {selectedStream.runtime && <span>· {selectedStream.runtime}</span>}
              </div>
              {selectedStream.description && (
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  {selectedStream.description}
                </p>
              )}
            </div>

            {(selectedStream.tmdbId || selectedStream.imdbId) && (
              <span className="font-mono-tabular text-xs text-[#84858D]">
                {[
                  selectedStream.tmdbId ? `TMDB ${selectedStream.tmdbId}` : '',
                  selectedStream.imdbId || '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Netflix-Style Floating Filter & 500K+ Global Search Header */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-3 px-1">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F3EF] flex items-center gap-2.5">
                  <Clapperboard className="w-5 h-5 text-[#e50914]" />
                  <span>Lux Cinema</span>
                </h2>
                <span className="text-xs font-mono-tabular text-[#8E8B84]">
                  {catalogSizeLabel} films &amp; series · Direct Mirrors &amp; Native Player
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={handleSearch}
                  className="lux-search-glow w-full sm:w-[300px] rounded-xl px-3 py-1.5 flex items-center gap-2"
                >
                  <Search className="w-3.5 h-3.5 text-[#8E8B84] shrink-0" />
                  <label htmlFor="movies-search-input" className="sr-only">
                    Search 500,000+ movies and TV shows
                  </label>
                  <input
                    id="movies-search-input"
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (!e.target.value.trim() && submittedQuery) {
                        setSubmittedQuery('');
                      }
                    }}
                    placeholder="Search 500,000+ films & series..."
                    className="w-full bg-transparent text-xs text-[#F5F3EF] placeholder:text-[#787882] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="lux-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Find
                  </button>
                </form>

                {isBrowseMode && (
                  <div
                    role="group"
                    aria-label="Cinema layout mode"
                    className="flex items-center p-0.5 rounded-xl bg-black/40 border border-white/[0.08]"
                  >
                    <button
                      type="button"
                      onClick={() => setBrowseStyle('rows')}
                      aria-pressed={browseStyle === 'rows'}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        browseStyle === 'rows'
                          ? 'lux-btn-primary font-semibold'
                          : 'text-[#8E8B84] hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Rows</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrowseStyle('dome')}
                      aria-pressed={browseStyle === 'dome'}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        browseStyle === 'dome'
                          ? 'lux-btn-primary font-semibold'
                          : 'text-[#8E8B84] hover:text-white'
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>3D Dome</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSurpriseMovie}
                  aria-label="Pick a random movie"
                  className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Random</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenExternalServerTheater(DEFAULT_EXTERNAL_SERVER_ID)}
                  className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5 text-[#e50914]" />
                  <span>{VIDEO_EMBED_SERVERS.length - 1} Mirrors</span>
                </button>
              </div>
            </div>

            {/* Horizontal Category Rail with Animated Active Spring */}
            <div
              role="tablist"
              aria-label="Cinema categories"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1"
            >
              {DISCOVER_CATEGORIES.map((cat) => {
                const active = category === cat.id && !submittedQuery;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSubmittedQuery('');
                      setQuery('');
                      setCategory(cat.id);
                    }}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'text-white font-semibold'
                        : 'bg-white/[0.04] border border-white/[0.08] text-[#A4A19A] hover:text-white hover:bg-white/[0.09]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="cinemaCategoryPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[#e50914] shadow-[0_6px_22px_-4px_rgba(229,9,20,0.7)]"
                      />
                    )}
                    <span className="relative z-10">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {streamError && (
            <div role="alert" className="lux-card rounded-xl px-4 py-3 text-xs text-red-400">
              {streamError}
            </div>
          )}

          {isBrowseMode ? (
            loadingRows && rows.length === 0 ? (
              <div className="h-[540px] rounded-3xl border border-white/[0.08] bg-[#07080c] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#e50914]" />
                <span className="text-xs font-mono-tabular text-[#8E8B84]">
                  Assembling 500,000+ Cinema Rows...
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-9 pb-8">
                {/* Full-Bleed Rotating Hero Billboard with Ken Burns + Volumetric Projector Sweep */}
                {activeHero && (
                  <div className="relative">
                    <div
                      aria-hidden="true"
                      className="lux-cinema-aura pointer-events-none -inset-3 absolute rounded-[36px] bg-gradient-to-tr from-[#e50914]/22 via-amber-400/8 to-sky-500/18 blur-3xl"
                    />
                    <div
                      onMouseEnter={() => setHeroPaused(true)}
                      onMouseLeave={() => setHeroPaused(false)}
                      className="relative rounded-3xl overflow-hidden border border-white/[0.14] bg-[#06070b] min-h-[380px] sm:min-h-[475px] flex items-end shadow-[0_36px_100px_-24px_rgba(0,0,0,0.98),inset_0_1px_0_rgba(255,255,255,0.16)]"
                    >
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeHero.id}
                        initial={{ opacity: 0, scale: 1.04 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0"
                      >
                        <PosterImage
                          src={activeHero.backdropUrl || activeHero.posterUrl}
                          alt={activeHero.title}
                          priority
                          className="lux-ken-burns w-full h-full object-cover object-center opacity-70"
                        />
                      </motion.div>
                    </AnimatePresence>

                    {/* Volumetric Projector Light Beam */}
                    <div
                      aria-hidden="true"
                      className="lux-cinema-beam pointer-events-none absolute -top-1/2 -left-1/4 w-[85%] h-[200%] bg-gradient-to-r from-transparent via-white/[0.065] to-transparent blur-2xl"
                    />

                    {/* Deep Editorial Vignette */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050507] via-[#050507]/82 to-transparent"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/35 to-transparent"
                    />

                    {/* Hero Content */}
                    <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeHero.id}
                          initial={{ opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                          className="max-w-2xl flex flex-col gap-3.5"
                        >
                          <div className="flex items-center gap-2 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-[#e50914] font-semibold">
                            <Film className="w-3.5 h-3.5" />
                            <span>Featured Spotlight · Instant Stream</span>
                          </div>

                          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[0.98] drop-shadow-[0_10px_30px_rgba(0,0,0,0.9)] text-balance">
                            {activeHero.title}
                          </h1>

                          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-mono-tabular text-[#D6D2C9]">
                            {activeHero.rating && (
                              <span className="inline-flex items-center gap-1 text-[#f5c518] font-bold">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                <span>{activeHero.rating}</span>
                              </span>
                            )}
                            {activeHero.rating && <span aria-hidden="true">·</span>}
                            <span>{activeHero.year}</span>
                            {activeHero.runtime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{activeHero.runtime}</span>
                              </>
                            )}
                            {activeHero.genre && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#A4A19A]">{activeHero.genre}</span>
                              </>
                            )}
                          </div>

                          <p className="text-xs sm:text-sm text-[#CECBC3] leading-relaxed line-clamp-3 max-w-xl">
                            {activeHero.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => void handleWatchMovie(activeHero)}
                              className="inline-flex items-center gap-2 rounded-xl bg-[#e50914] hover:bg-[#f6121d] text-white px-5 py-2.5 text-sm font-bold shadow-[0_12px_34px_-6px_rgba(229,9,20,0.75)] transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>Play Now</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openDetailModal(activeHero)}
                              className="inline-flex items-center gap-2 rounded-xl bg-white/[0.12] hover:bg-white/[0.2] border border-white/[0.16] backdrop-blur-md text-white px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                            >
                              <Info className="w-4 h-4" />
                              <span>More Info</span>
                            </button>
                          </div>
                        </motion.div>
                      </AnimatePresence>

                      {/* Spotlight Quick Switcher */}
                      {spotlightItems.length > 1 && (
                        <div className="flex items-center gap-2 self-start lg:self-end">
                          {spotlightItems.map((spot, idx) => {
                            const selected = idx === heroIndex % spotlightItems.length;
                            return (
                              <button
                                key={spot.id}
                                type="button"
                                aria-label={`Spotlight ${spot.title}`}
                                onClick={() => setHeroIndex(idx)}
                                className={`relative w-11 h-16 rounded-lg overflow-hidden border transition-all duration-200 cursor-pointer ${
                                  selected
                                    ? 'border-[#e50914] scale-110 shadow-[0_0_20px_rgba(229,9,20,0.65)]'
                                    : 'border-white/15 opacity-55 hover:opacity-100'
                                }`}
                              >
                                <PosterImage
                                  src={spot.posterUrl}
                                  alt={spot.title}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                  </div>
                )}

                {/* Horizontal Netflix Swimlanes or 3D Concave Poster Dome */}
                {browseStyle === 'dome' ? (
                  <ConcaveDomeGrid
                    items={rows
                      .flatMap((r) => r.items)
                      .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
                      .slice(0, 32)
                      .map(
                        (m): ConcaveDomeItem => ({
                          id: m.id,
                          title: m.title,
                          subtitle: m.genre,
                          meta: [m.year, m.runtime].filter(Boolean).join(' · '),
                          rating: m.rating,
                          imageUrl: m.posterUrl,
                          description: m.description,
                        }),
                      )}
                    variant="poster"
                    ariaLabel="Interactive 3D Concave Cinema Poster Dome"
                    onSelect={(domeItem) => {
                      const found = rows
                        .flatMap((r) => r.items)
                        .find((m) => m.id === domeItem.id);
                      if (found) openDetailModal(found);
                    }}
                  />
                ) : (
                  rows.map((row) => (
                    <CinemaSwimlane
                      key={row.id}
                      row={row}
                      onSelect={openDetailModal}
                      onQuickPlay={(item) => void handleWatchMovie(item)}
                    />
                  ))
                )}
              </div>
            )
          ) : (
            /* Category Filter / 500,000+ Vault A-Z & Global Live Search Responsive Poster Grid */
            <div className="flex flex-col gap-5 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="text-lg font-bold text-[#F5F3EF]">
                    {submittedQuery
                      ? `Search results for "${submittedQuery}"`
                      : category === 'vault'
                        ? `500K+ Vault · Letter "${vaultLetter.toUpperCase()}"`
                        : DISCOVER_CATEGORIES.find((c) => c.id === category)?.label || 'Cinema'}
                  </h3>
                  <span className="text-xs font-mono-tabular text-[#8E8B84]">
                    {movies.length} {movies.length === 1 ? 'title' : 'titles'} loaded
                  </span>
                </div>

                {submittedQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSubmittedQuery('');
                    }}
                    className="lux-btn-ghost rounded-xl px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Back to All Cinema
                  </button>
                )}
              </div>

              {category === 'vault' && !submittedQuery && (
                <div
                  role="navigation"
                  aria-label="500K+ Vault Alphabet Index"
                  className="lux-tactile-deck rounded-2xl p-2.5 flex flex-wrap items-center gap-1"
                >
                  {VAULT_LETTERS.map((letter) => {
                    const lower = letter.toLowerCase();
                    const active = vaultLetter === lower;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setVaultLetter(lower)}
                        className={`w-8 h-8 rounded-lg text-xs font-mono-tabular font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#e50914] text-white shadow-[0_6px_18px_-4px_rgba(229,9,20,0.75)] scale-105'
                            : 'text-[#A4A19A] hover:text-white hover:bg-white/[0.08]'
                        }`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              )}

              {loadingCatalog ? (
                <div className="h-[460px] rounded-3xl border border-white/[0.08] bg-[#07080c] flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-7 h-7 animate-spin text-[#e50914]" />
                  <span className="text-xs font-mono-tabular text-[#8E8B84]">
                    Querying 500,000+ global cinema index...
                  </span>
                </div>
              ) : movies.length === 0 ? (
                <div className="lux-surface rounded-3xl p-12 text-center flex flex-col items-center gap-3">
                  <Film className="w-8 h-8 text-[#787882]" />
                  <p className="text-sm text-[#A1A1AA]">
                    No titles matched &ldquo;{submittedQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSubmittedQuery('');
                      setCategory('all');
                    }}
                    className="lux-btn-ghost rounded-xl px-4 py-2 text-xs cursor-pointer"
                  >
                    Return to All Cinema
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-4">
                    {movies.map((m, idx) => (
                      <CinemaPosterCard
                        key={`${m.id}-${idx}`}
                        item={m}
                        index={idx}
                        onSelect={openDetailModal}
                        onQuickPlay={(item) => void handleWatchMovie(item)}
                      />
                    ))}
                  </div>

                  {hasMore && (
                    <div className="flex justify-center pt-3">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void handleLoadMore()}
                        className="lux-btn-ghost inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-semibold cursor-pointer"
                      >
                        {loadingMore ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Loading More Titles...</span>
                          </>
                        ) : (
                          <span>Load More Films</span>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* Sleek Cinema Detail Overlay Modal (portaled to body so fixed centering ignores scroll/transform) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {detailMovie && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="movie-detail-title"
                onClick={() => {
                  setDetailMovie(null);
                  setShowTrailer(false);
                }}
                className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="lux-card w-full max-w-[820px] max-h-[92vh] overflow-y-auto rounded-3xl border border-white/[0.14] bg-[#090A0F] shadow-[0_36px_110px_rgba(0,0,0,0.98)] my-auto"
                >
                  {/* Backdrop / Trailer Header */}
                  <div className="relative h-[220px] sm:h-[290px] w-full bg-black overflow-hidden">
                    {showTrailer && (detailMeta?.trailerYtId || detailMovie.trailerYtId) ? (
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                          detailMeta?.trailerYtId || detailMovie.trailerYtId,
                        )}?autoplay=1&rel=0`}
                        title={`${detailMovie.title} Trailer`}
                        allow="autoplay; fullscreen; picture-in-picture"
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <>
                        <PosterImage
                          src={detailMeta?.backdropUrl || detailMovie.backdropUrl || detailMovie.posterUrl}
                          alt=""
                          className="lux-ken-burns w-full h-full object-cover opacity-70"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#090A0F] via-[#090A0F]/45 to-transparent"
                        />
                      </>
                    )}

                    <button
                      type="button"
                      aria-label="Close movie details"
                      onClick={() => {
                        setDetailMovie(null);
                        setShowTrailer(false);
                      }}
                      className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Movie Copy + Actions */}
                  <div className="p-6 sm:p-7 flex flex-col gap-5">
                    <div className="flex flex-col sm:flex-row gap-6 items-start">
                      <PosterImage
                        src={detailMeta?.posterUrl || detailMovie.posterUrl}
                        alt={detailMovie.title}
                        className="hidden sm:block w-[132px] aspect-[2/3] rounded-xl object-cover border border-white/15 -mt-20 relative z-10 shadow-2xl shrink-0"
                      />

                      <div className="flex-1 flex flex-col gap-3 min-w-0">
                        <h3
                          id="movie-detail-title"
                          className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F3EF]"
                        >
                          {detailMeta?.title || detailMovie.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                          {(detailMeta?.rating || detailMovie.rating) &&
                            detailMovie.rating !== 'Open' && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular text-[#f5c518] font-semibold">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                <span>{detailMeta?.rating || detailMovie.rating}</span>
                              </span>
                            )}
                          {(detailMeta?.rating || detailMovie.rating) &&
                            detailMovie.rating !== 'Open' && <span aria-hidden="true">·</span>}
                          <span className="font-mono-tabular">{detailMeta?.year || detailMovie.year}</span>
                          {(detailMeta?.runtime || detailMovie.runtime) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                {detailMeta?.runtime || detailMovie.runtime}
                              </span>
                            </>
                          )}
                          {(detailMeta?.genres?.length
                            ? detailMeta.genres.slice(0, 3).join(' · ')
                            : detailMovie.genre) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {detailMeta?.genres?.length
                                  ? detailMeta.genres.slice(0, 3).join(' · ')
                                  : detailMovie.genre}
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-[#C7C4BC] leading-relaxed">
                          {detailMeta?.description || detailMovie.description}
                        </p>

                        {(detailMeta?.cast?.length || detailMeta?.director?.length) && (
                          <div className="text-[11.5px] text-[#8E8B84] flex flex-col gap-0.5">
                            {detailMeta.director.length > 0 && (
                              <span>
                                <strong className="text-[#C7C4BC]">Director:</strong>{' '}
                                {detailMeta.director.join(', ')}
                              </span>
                            )}
                            {detailMeta.cast.length > 0 && (
                              <span>
                                <strong className="text-[#C7C4BC]">Cast:</strong>{' '}
                                {detailMeta.cast.slice(0, 5).join(', ')}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5 pt-2">
                          <button
                            type="button"
                            disabled={loadingStream}
                            onClick={() =>
                              void handleWatchMovie(detailMovie, {
                                season: modalSeason,
                                episode: modalEpisode,
                                overrideTmdbId: detailMeta?.tmdbId || detailMovie.tmdbId,
                              })
                            }
                            className="inline-flex items-center gap-2 rounded-xl bg-[#e50914] hover:bg-[#f6121d] text-white px-5 py-2.5 text-sm font-bold shadow-[0_10px_28px_-6px_rgba(229,9,20,0.7)] cursor-pointer transition-all"
                          >
                            <Play className="w-4 h-4 fill-current" />
                            <span>
                              {loadingStream
                                ? 'Resolving...'
                                : detailMovie.mediaType === 'series'
                                  ? `Watch S${modalSeason} · E${modalEpisode}`
                                  : 'Watch Movie'}
                            </span>
                          </button>

                          {(detailMeta?.trailerYtId || detailMovie.trailerYtId) && (
                            <button
                              type="button"
                              onClick={() => setShowTrailer((v) => !v)}
                              className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium cursor-pointer"
                            >
                              <Tv className="w-3.5 h-3.5" />
                              <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                            </button>
                          )}

                          {loadingMeta && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#84858D]">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Syncing metadata...</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Series Season & Episode Picker */}
                    {activeModalSeasons.length > 0 && (
                      <div className="border-t border-white/[0.08] pt-4 flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F5F3EF]">
                            Episodes
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeModalSeasons.slice(0, 12).map((s) => (
                              <button
                                key={s.season}
                                type="button"
                                onClick={() => {
                                  setModalSeason(s.season);
                                  setModalEpisode(s.episodes[0]?.episode ?? 1);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular cursor-pointer transition-colors ${
                                  modalSeason === s.season
                                    ? 'bg-[#e50914] text-white font-semibold'
                                    : 'bg-white/[0.05] text-[#9E9B94] hover:text-white'
                                }`}
                              >
                                S{s.season}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                          {currentModalEpisodes.map((ep) => {
                            const activeEp = modalEpisode === ep.episode;
                            return (
                              <button
                                key={ep.episode}
                                type="button"
                                onClick={() => {
                                  setModalEpisode(ep.episode);
                                  void handleWatchMovie(detailMovie, {
                                    season: modalSeason,
                                    episode: ep.episode,
                                    overrideTmdbId: detailMeta?.tmdbId || detailMovie.tmdbId,
                                  });
                                }}
                                className={`text-left rounded-xl px-3 py-2 border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                  activeEp
                                    ? 'border-[#e50914]/70 bg-[#e50914]/15 text-white'
                                    : 'border-white/[0.07] bg-white/[0.03] text-[#C8C4BC] hover:bg-white/[0.08]'
                                }`}
                              >
                                <span className="text-xs truncate">
                                  <span className="font-mono-tabular text-[#8E8B84] mr-1.5">
                                    E{ep.episode}
                                  </span>
                                  {ep.title}
                                </span>
                                <Play className="w-3 h-3 shrink-0 opacity-75" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </section>
  );
}
