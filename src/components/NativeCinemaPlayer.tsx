import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Captions,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CinemaSubtitleTrack } from '../utils/cinemaCatalog';

interface NativeCinemaPlayerProps {
  src: string;
  title: string;
  posterUrl?: string;
  providerLabel?: string;
  subtitles?: CinemaSubtitleTrack[];
  onFallbackToMirror?: () => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function NativeCinemaPlayer({
  src,
  title,
  posterUrl,
  providerLabel = 'Lux Native HD',
  subtitles = [],
  onFallbackToMirror,
}: NativeCinemaPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const fallbackCalledRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const [levels, setLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [selectedLevel, setSelectedLevel] = useState(-1);
  const [activeSubId, setActiveSubId] = useState<string>('off');
  const [ccMenuOpen, setCcMenuOpen] = useState(false);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);

  const scheduleHideControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      const video = videoRef.current;
      if (video && !video.paused && !ccMenuOpen && !qualityMenuOpen) {
        setControlsVisible(false);
      }
    }, 3200);
  }, [ccMenuOpen, qualityMenuOpen]);

  // Attach HLS.js or direct MP4 source cleanly
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    fallbackCalledRef.current = false;
    setBuffering(true);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setLevels([]);
    setSelectedLevel(-1);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHlsSource = src.includes('/api/cinema/hls') || /\.m3u8(\?|$)/i.test(src);

    if (isHlsSource && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60,
        maxBufferLength: 45,
        maxMaxBufferLength: 90,
        startLevel: -1,
      });
      hlsRef.current = hls;

      let mediaRecoveries = 0;
      let networkRecoveries = 0;

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        const mapped = data.levels
          .map((lvl, index) => ({
            index,
            label: lvl.height ? `${lvl.height}p` : `Tier ${index + 1}`,
          }))
          .reverse();
        setLevels(mapped);
        setBuffering(false);
        video.play().catch(() => {
          // Autoplay may be blocked by browser policy until user clicks Play
        });
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRecoveries < 2) {
          networkRecoveries += 1;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
          mediaRecoveries += 1;
          hls.recoverMediaError();
          return;
        }
        hls.destroy();
        hlsRef.current = null;
        if (!fallbackCalledRef.current) {
          fallbackCalledRef.current = true;
          onFallbackToMirror?.();
        }
      });

      hls.loadSource(src);
      hls.attachMedia(video);
    } else {
      video.src = src;
      video.play().catch(() => {
        // user can click play
      });
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, onFallbackToMirror]);

  // Sync HTML5 TextTrack display state when English subtitles are toggled
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      const matchSub = subtitles[i];
      track.mode =
        activeSubId !== 'off' && matchSub && matchSub.id === activeSubId
          ? 'showing'
          : 'hidden';
    }
  }, [activeSubId, subtitles]);

  useEffect(() => {
    const onFsChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    scheduleHideControls();
  }, [scheduleHideControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const next = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + delta));
      video.currentTime = next;
      setCurrentTime(next);
      scheduleHideControls();
    },
    [scheduleHideControls],
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    scheduleHideControls();
  }, [scheduleHideControls]);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen denied
    }
    scheduleHideControls();
  }, [scheduleHideControls]);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const key = e.key.toLowerCase();
    if (key === ' ' || key === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (key === 'arrowleft' || key === 'j') {
      e.preventDefault();
      seekBy(-10);
    } else if (key === 'arrowright' || key === 'l') {
      e.preventDefault();
      seekBy(10);
    } else if (key === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (key === 'f') {
      e.preventDefault();
      void toggleFullscreen();
    } else if (key === 'c' && subtitles.length > 0) {
      e.preventDefault();
      setActiveSubId((prev) => (prev === 'off' ? subtitles[0].id : 'off'));
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={scheduleHideControls}
      onMouseLeave={() => {
        if (playing && !ccMenuOpen && !qualityMenuOpen) setControlsVisible(false);
      }}
      className="relative w-full h-full bg-black select-none group focus:outline-none overflow-hidden"
    >
      <video
        ref={videoRef}
        poster={posterUrl}
        playsInline
        crossOrigin="anonymous"
        preload="auto"
        onClick={togglePlay}
        onDoubleClick={() => void toggleFullscreen()}
        onPlay={() => {
          setPlaying(true);
          setBuffering(false);
          scheduleHideControls();
        }}
        onPause={() => {
          setPlaying(false);
          setControlsVisible(true);
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration)) setDuration(v.duration);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (Number.isFinite(v.duration) && v.duration > 0) {
            setDuration(v.duration);
          }
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        onVolumeChange={(e) => {
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
        }}
        onError={() => {
          if (!src.includes('/api/cinema/hls') && !fallbackCalledRef.current) {
            fallbackCalledRef.current = true;
            onFallbackToMirror?.();
          }
        }}
        className="w-full h-full object-contain bg-black cursor-pointer"
      >
        {subtitles.map((sub) => (
          <track
            key={sub.id}
            kind="subtitles"
            srcLang={sub.lang}
            label={sub.label}
            src={sub.url}
          />
        ))}
      </video>

      {/* Center Buffering Spinner / Paused Play Cue */}
      {buffering && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/35 backdrop-blur-[2px]">
          <div className="w-14 h-14 rounded-full bg-black/75 border border-white/15 flex items-center justify-center shadow-[0_0_40px_rgba(229,9,20,0.45)]">
            <Loader2 className="w-7 h-7 animate-spin text-[#e50914]" />
          </div>
          <span className="text-xs font-mono-tabular text-[#E5E3DC] tracking-wide">
            Streaming English HD via Lux Zero-Sandbox Relay...
          </span>
        </div>
      )}

      {!buffering && !playing && (
        <button
          type="button"
          aria-label="Play video"
          onClick={togglePlay}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-18 h-18 rounded-full bg-[#e50914]/92 hover:bg-[#f6121d] text-white shadow-[0_14px_44px_rgba(229,9,20,0.68)] border border-white/25 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Play className="w-7 h-7 fill-current ml-1" />
        </button>
      )}

      {/* Top Glass HUD Strip */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 p-4 sm:p-5 bg-gradient-to-b from-black/88 via-black/45 to-transparent flex items-center justify-between gap-3 transition-opacity duration-200 ${
          controlsVisible || !playing ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-mono-tabular font-semibold text-emerald-200 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{providerLabel} · ENGLISH</span>
          </span>
          <span className="text-sm font-semibold text-white truncate drop-shadow">
            {title}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {/* English Subtitles CC Toggle */}
          {subtitles.length > 0 && (
            <div className="relative">
              <button
                type="button"
                aria-label="English subtitles"
                onClick={() => {
                  setCcMenuOpen((v) => !v);
                  setQualityMenuOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium border backdrop-blur-md cursor-pointer transition-colors ${
                  activeSubId !== 'off'
                    ? 'bg-[#e50914] border-[#e50914] text-white'
                    : 'bg-black/60 border-white/20 text-[#E4E2DD] hover:bg-black/85'
                }`}
              >
                <Captions className="w-3.5 h-3.5" />
                <span>{activeSubId !== 'off' ? 'CC: EN' : 'CC'}</span>
              </button>

              {ccMenuOpen && (
                <div className="absolute right-0 mt-2 w-44 rounded-xl border border-white/15 bg-[#0c0d12]/95 p-1.5 shadow-2xl backdrop-blur-xl z-30 flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubId('off');
                      setCcMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                      activeSubId === 'off'
                        ? 'bg-white/15 text-white font-semibold'
                        : 'text-[#B5B2AA] hover:bg-white/10'
                    }`}
                  >
                    Subtitles Off
                  </button>
                  {subtitles.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setActiveSubId(sub.id);
                        setCcMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                        activeSubId === sub.id
                          ? 'bg-[#e50914] text-white font-semibold'
                          : 'text-[#E4E2DD] hover:bg-white/10'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quality Selector */}
          {levels.length > 0 && (
            <div className="relative">
              <button
                type="button"
                aria-label="Video quality"
                onClick={() => {
                  setQualityMenuOpen((v) => !v);
                  setCcMenuOpen(false);
                }}
                className="rounded-lg px-2.5 py-1 text-xs font-mono-tabular bg-black/60 border border-white/20 text-[#E4E2DD] hover:bg-black/85 backdrop-blur-md cursor-pointer"
              >
                {selectedLevel === -1
                  ? 'Auto HD'
                  : levels.find((l) => l.index === selectedLevel)?.label || 'HD'}
              </button>

              {qualityMenuOpen && (
                <div className="absolute right-0 mt-2 w-32 rounded-xl border border-white/15 bg-[#0c0d12]/95 p-1.5 shadow-2xl backdrop-blur-xl z-30 flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (hlsRef.current) hlsRef.current.currentLevel = -1;
                      setSelectedLevel(-1);
                      setQualityMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                      selectedLevel === -1
                        ? 'bg-[#e50914] text-white font-semibold'
                        : 'text-[#E4E2DD] hover:bg-white/10'
                    }`}
                  >
                    Auto HD
                  </button>
                  {levels.map((lvl) => (
                    <button
                      key={lvl.index}
                      type="button"
                      onClick={() => {
                        if (hlsRef.current) hlsRef.current.currentLevel = lvl.index;
                        setSelectedLevel(lvl.index);
                        setQualityMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono-tabular cursor-pointer ${
                        selectedLevel === lvl.index
                          ? 'bg-[#e50914] text-white font-semibold'
                          : 'text-[#E4E2DD] hover:bg-white/10'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Glass Control Bar */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 p-3 sm:p-5 bg-gradient-to-t from-black/95 via-black/72 to-transparent flex flex-col gap-2.5 transition-opacity duration-200 ${
          controlsVisible || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Interactive Scrub Timeline */}
        <div
          className="relative h-2 w-full rounded-full bg-white/18 cursor-pointer group/scrub flex items-center"
          onClick={(e) => {
            const video = videoRef.current;
            if (!video || duration <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            video.currentTime = ratio * duration;
            setCurrentTime(video.currentTime);
            scheduleHideControls();
          }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/25 transition-all"
            style={{ width: `${bufferedPct}%` }}
          />
          <div
            className="relative h-full rounded-full bg-[#e50914] shadow-[0_0_14px_rgba(229,9,20,0.85)]"
            style={{ width: `${progressPct}%` }}
          >
            <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md scale-0 group-hover/scrub:scale-100 transition-transform" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={togglePlay}
              className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/22 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {playing ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              aria-label="Rewind 10 seconds"
              onClick={() => seekBy(-10)}
              className="w-8 h-8 rounded-full hover:bg-white/12 text-[#E4E2DD] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              aria-label="Forward 10 seconds"
              onClick={() => seekBy(10)}
              className="w-8 h-8 rounded-full hover:bg-white/12 text-[#E4E2DD] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
                onClick={toggleMute}
                className="w-8 h-8 rounded-full hover:bg-white/12 text-[#E4E2DD] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = videoRef.current;
                  if (!v) return;
                  const nextVol = Number(e.target.value);
                  v.volume = nextVol;
                  v.muted = nextVol === 0;
                  setVolume(nextVol);
                  setMuted(nextVol === 0);
                }}
                className="lux-slider hidden sm:block w-20"
              />
            </div>

            <span className="text-[11.5px] font-mono-tabular text-[#D6D2C9] ml-1">
              {formatClock(currentTime)} / {formatClock(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {document.pictureInPictureEnabled && (
              <button
                type="button"
                aria-label="Picture in Picture"
                onClick={() => void togglePiP()}
                className="w-8 h-8 rounded-full hover:bg-white/12 text-[#E4E2DD] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={() => void toggleFullscreen()}
              className="w-8 h-8 rounded-full hover:bg-white/12 text-[#E4E2DD] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {fullscreen ? (
                <Minimize className="w-4 h-4" />
              ) : (
                <Maximize className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
