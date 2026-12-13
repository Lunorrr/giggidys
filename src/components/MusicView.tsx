import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Disc3,
  LayoutGrid,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { type MusicCatalogItem, type MusicSourceMode } from '../utils/clientMusicEngine';
import { useMusicPlayer } from '../utils/musicContext';
import { ConcaveDomeGrid, type ConcaveDomeItem } from './ConcaveDomeGrid';

export type { MusicCatalogItem, MusicTrackItem, ResolvedMusicRelease } from '../utils/clientMusicEngine';

const MUSIC_SOURCES = [
  { id: 'popular', label: 'Popular Charts (Full)' },
  { id: 'trending', label: 'Trending Full' },
  { id: 'archive', label: 'Archive Albums' },
] as const;

function toDomeMusicItem(m: MusicCatalogItem): ConcaveDomeItem {
  return {
    id: m.id,
    title: m.title,
    subtitle: m.artist,
    meta: `${m.artist} · ${m.year}`,
    imageUrl: m.coverUrl,
    description: m.description,
  };
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function AlbumCover({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (!src || broken) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1b1430] via-[#090714] to-[#040409] p-4 text-center ${className}`}
      >
        <Disc3 className="w-8 h-8 text-[var(--lux-accent)] opacity-80" />
        <span className="text-xs font-semibold text-[#f8faff] line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={className}
    />
  );
}

export function MusicView() {
  const {
    sourceMode,
    setSourceMode,
    submittedQuery,
    setSubmittedQuery,
    catalog,
    loadingCatalog,
    activeRelease,
    currentTrack,
    trackIndex,
    loadingRelease,
    musicError,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    muted,
    shuffleMode,
    repeatMode,
    setVolume,
    setMuted,
    setShuffleMode,
    setRepeatMode,
    playRelease,
    selectTrackIndex,
    stepTrack,
    togglePlayPause,
    seekTo,
    closePlayer,
    playRandomPick,
  } = useMusicPlayer();

  const [viewMode, setViewMode] = useState<'dome' | 'grid'>('dome');
  const [query, setQuery] = useState(submittedQuery);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const bars = 28;
    const heights = new Float32Array(bars).fill(0.18);

    const draw = (time: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const accent =
        getComputedStyle(document.documentElement)
          .getPropertyValue('--lux-accent')
          .trim() || '#38bdf8';

      const barGap = 4;
      const barWidth = (w - barGap * (bars - 1)) / bars;

      for (let i = 0; i < bars; i++) {
        const target =
          isPlaying && !reducedMotion
            ? 0.2 +
              0.42 * Math.abs(Math.sin(time * 0.0042 + i * 0.55)) +
              0.35 * Math.abs(Math.cos(time * 0.0068 + i * 0.31))
            : 0.14 + 0.08 * Math.sin(i * 0.45);
        heights[i] += (target - heights[i]) * 0.18;

        const barH = Math.max(4, heights[i] * (h - 4));
        const x = i * (barWidth + barGap);
        const y = h - barH;

        ctx.fillStyle = accent;
        ctx.globalAlpha = isPlaying ? 0.92 : 0.32;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (isPlaying && !reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, currentTrack?.audioUrl]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
  };

  return (
    <section
      aria-label="Lux Music 3D Discovery"
      className="lux-enter flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4"
    >
      {/* Studio Header + Chart Source Tabs + Layout Switcher + Search */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 px-1">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F3F8FF] flex items-center gap-2.5">
            <Disc3 className="w-5 h-5 text-[var(--lux-accent)]" />
            <span>Music Studio</span>
          </h2>
          <span className="text-xs font-mono-tabular text-[#9690b2]">
            {catalog.length}{' '}
            {sourceMode === 'popular'
              ? 'full-length tracks'
              : sourceMode === 'trending'
                ? 'trending streams'
                : 'archive albums'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Music catalog sources"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/[0.1] backdrop-blur-md"
          >
            {MUSIC_SOURCES.map((src) => {
              const active = sourceMode === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSourceMode(src.id as MusicSourceMode)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold shadow-sm'
                      : 'text-[#B2C6E2] hover:text-white'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Music display mode"
            className="flex items-center p-0.5 rounded-xl bg-black/30 border border-white/[0.1] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setViewMode('dome')}
              aria-pressed={viewMode === 'dome'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'dome'
                  ? 'lux-btn-primary font-semibold'
                  : 'text-[#9AB4D6] hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D Dome</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'lux-btn-primary font-semibold'
                  : 'text-[#9AB4D6] hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
          </div>

          <form
            onSubmit={handleSearch}
            className="lux-search-glow w-full sm:w-[250px] rounded-xl px-3 py-1.5 flex items-center gap-2"
          >
            <Search className="w-3.5 h-3.5 text-[#9690b2] shrink-0" />
            <label htmlFor="music-search-input" className="sr-only">
              Search any song, artist, or album
            </label>
            <input
              id="music-search-input"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim() && submittedQuery) {
                  setSubmittedQuery('');
                }
              }}
              placeholder="Search any song or artist..."
              className="w-full bg-transparent text-xs text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none"
            />
            <button
              type="submit"
              className="lux-btn-primary rounded-lg px-2 py-0.5 text-[11px] font-semibold cursor-pointer shrink-0"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={playRandomPick}
            disabled={catalog.length === 0 || loadingRelease}
            className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle Pick</span>
          </button>
        </div>
      </div>

      {musicError && (
        <div role="alert" className="lux-card rounded-xl px-4 py-3 text-xs text-rose-300">
          {musicError}
        </div>
      )}

      {/* Active Frosted Audio Deck with Spinning Vinyl Sleeve & Reactive Waveform */}
      {activeRelease && currentTrack && (
        <div className="relative lux-tactile-deck rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row gap-5 border border-[var(--lux-border-strong)] overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-16 w-80 h-80 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--lux-accent)_22%,transparent),transparent_70%)] blur-3xl"
          />
          <button
            type="button"
            aria-label="Close music player deck"
            onClick={closePlayer}
            className="absolute top-3 right-3 z-20 w-7 h-7 rounded-lg bg-black/45 border border-white/[0.12] text-[#B8CCE8] hover:text-white hover:bg-black/75 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          <div className="relative z-10 flex-1 flex flex-col sm:flex-row gap-5 items-center sm:items-stretch">
            <div className="relative flex items-center shrink-0 pr-5">
              <div
                aria-hidden="true"
                className={`absolute right-0 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[radial-gradient(circle_at_center,#1b172c_0%,#080710_24%,#151224_26%,#06050c_48%,#141122_50%,#030307_100%)] border border-white/15 shadow-2xl flex items-center justify-center transition-transform duration-500 ${
                  isPlaying ? 'translate-x-2 lux-spin-vinyl' : 'translate-x-0'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-[var(--lux-accent)] border-4 border-[#06050c]" />
              </div>

              <div className="relative z-10 w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-white/[0.18] bg-[#040408] shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
                <AlbumCover
                  src={activeRelease.coverUrl}
                  alt={activeRelease.title}
                  className="w-full h-full object-cover"
                />
                {isBuffering && (
                  <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--lux-accent)]" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 w-full flex flex-col justify-between gap-3 min-w-0">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[var(--lux-accent)]">
                    <Music2 className="w-3 h-3" />
                    <span>
                      {activeRelease.sourceLabel || 'Full Studio Stream'} · {trackIndex + 1} /{' '}
                      {activeRelease.tracks.length}
                    </span>
                  </span>
                  <h3 className="text-lg sm:text-xl font-bold text-[#F3F8FF] truncate mt-0.5">
                    {currentTrack.title}
                  </h3>
                  <p className="text-xs text-[#9AB4D6] truncate">
                    {activeRelease.artist} — {activeRelease.title}
                  </p>
                </div>

                <canvas
                  ref={canvasRef}
                  width={180}
                  height={42}
                  aria-hidden="true"
                  className="hidden sm:block shrink-0 rounded-lg"
                />
              </div>

              {/* Scrubber Bar */}
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-[11px] text-[#9AB4D6] w-10 text-right">
                  {formatAudioTime(currentTime)}
                </span>
                <input
                  type="range"
                  aria-label="Seek track position"
                  min={0}
                  max={duration || 100}
                  step={0.5}
                  value={Math.min(currentTime, duration || 100)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="lux-slider flex-1"
                />
                <span className="font-mono-tabular text-[11px] text-[#9AB4D6] w-10">
                  {duration > 0 ? formatAudioTime(duration) : currentTrack.length || '0:00'}
                </span>
              </div>

              {/* Transport Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Toggle shuffle"
                    onClick={() => setShuffleMode((s) => !s)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                      shuffleMode
                        ? 'border-[var(--lux-accent)] text-[var(--lux-accent)] bg-white/[0.08]'
                        : 'border-white/[0.1] text-[#9690b2] hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    aria-label="Previous track"
                    onClick={() => stepTrack(-1)}
                    className="lux-btn-ghost w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    onClick={togglePlayPause}
                    className="lux-btn-primary w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label="Next track"
                    onClick={() => stepTrack(1)}
                    className="lux-btn-ghost w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label="Toggle repeat track"
                    onClick={() => setRepeatMode((r) => !r)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                      repeatMode
                        ? 'border-[var(--lux-accent)] text-[var(--lux-accent)] bg-white/[0.08]'
                        : 'border-white/[0.1] text-[#9690b2] hover:text-white'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    onClick={() => setMuted((m) => !m)}
                    className="text-[#9AB4D6] hover:text-white cursor-pointer"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="Audio volume"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setVolume(val);
                      if (val > 0 && muted) setMuted(false);
                    }}
                    className="lux-slider w-24"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Tracklist Queue */}
          <div className="relative z-10 w-full lg:w-[300px] lg:pr-7 border-t lg:border-t-0 lg:border-l border-white/[0.1] pt-3 lg:pt-0 lg:pl-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs text-[#9AB4D6]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#F3F8FF]">
                <ListMusic className="w-3.5 h-3.5 text-[var(--lux-accent)]" />
                <span>Queue</span>
              </span>
              <span className="font-mono-tabular">{activeRelease.tracks.length} tracks</span>
            </div>
            <div className="max-h-[126px] overflow-y-auto pr-1 flex flex-col gap-1">
              {activeRelease.tracks.map((tr, i) => {
                const selected = i === trackIndex;
                return (
                  <button
                    key={`${tr.index}-${tr.title}`}
                    type="button"
                    onClick={() => selectTrackIndex(i)}
                    className={`w-full rounded-xl px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                        : 'hover:bg-white/[0.08] text-[#D7E6FB]'
                    }`}
                  >
                    <span className="truncate flex items-center gap-2 min-w-0">
                      {selected && isPlaying ? (
                        <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                          <span className="w-[2px] h-2 bg-current rounded-sm lux-eq-bar" />
                          <span
                            className="w-[2px] h-3 bg-current rounded-sm lux-eq-bar"
                            style={{ animationDelay: '0.18s' }}
                          />
                        </span>
                      ) : (
                        <span className="font-mono-tabular opacity-75 shrink-0">
                          {(i + 1).toString().padStart(2, '0')}
                        </span>
                      )}
                      <span className="truncate">{tr.title}</span>
                    </span>
                    {tr.length && (
                      <span className="font-mono-tabular text-[11px] opacity-80 shrink-0">
                        {tr.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3D Inverted Concave Album Cover Dome OR Studio Grid */}
      {loadingCatalog ? (
        <div className="h-[600px] rounded-3xl border border-white/[0.1] bg-black/25 backdrop-blur-xl flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--lux-accent)]" />
          <span className="text-xs font-mono-tabular text-[#9690b2]">
            Loading Full-Track Music Studio...
          </span>
        </div>
      ) : catalog.length === 0 ? (
        <div className="lux-surface rounded-3xl p-12 text-center flex flex-col items-center gap-3">
          <Disc3 className="w-8 h-8 text-[#9690b2]" />
          <p className="text-sm text-[#B2C6E2]">
            No songs matched &ldquo;{submittedQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSubmittedQuery('');
            }}
            className="lux-btn-ghost rounded-xl px-4 py-2 text-xs cursor-pointer"
          >
            Reset Search
          </button>
        </div>
      ) : viewMode === 'dome' ? (
        <ConcaveDomeGrid
          items={catalog.map(toDomeMusicItem)}
          variant="album"
          activeItemId={activeRelease?.id}
          ariaLabel="Interactive 3D Concave Album Art Dome"
          onSelect={(item) => {
            const matched = catalog.find((m) => m.id === item.id);
            if (matched) void playRelease(matched);
          }}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 pb-8">
          {catalog.map((item) => {
            const selected = activeRelease?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void playRelease(item)}
                className={`group relative flex flex-col text-left rounded-2xl overflow-hidden border transition-all duration-200 cursor-pointer bg-[var(--lux-surface)]/75 backdrop-blur-md ${
                  selected
                    ? 'border-[var(--lux-accent)] shadow-[0_18px_40px_-14px_var(--lux-glow)]'
                    : 'border-white/[0.1] hover:border-white/30 hover:-translate-y-0.5'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#040a16]">
                  <AlbumCover
                    src={item.coverUrl}
                    alt={item.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60 group-hover:opacity-90 transition-opacity"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] flex items-center justify-center shadow-lg opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                </div>
                <div className="p-3 flex flex-col gap-0.5 min-w-0">
                  <p className="text-xs font-semibold text-[#F3F8FF] truncate">{item.title}</p>
                  <p className="text-[11px] text-[#9690b2] truncate">
                    {item.artist} · {item.year}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
