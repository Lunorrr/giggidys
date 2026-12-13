import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Clapperboard,
  Command,
  Disc3,
  Gamepad2,
  Globe,
  MessageSquare,
  Monitor,
  Play,
  Search,
  X,
} from 'lucide-react';
import type { CatalogGame } from '../utils/gamesCatalog';
import type { AppItem, PortalTab, QuickTile } from '../utils/portalLogic';

interface HomeViewProps {
  tiles: QuickTile[];
  gamesCount: number;
  games?: CatalogGame[];
  apps?: AppItem[];
  onSubmitSearch: (rawInput: string) => void;
  onLaunchTile: (tile: QuickTile) => void;
  onRemoveTile?: (tileId: string) => void;
  onOpenNewTileModal: () => void;
  onPlayGame?: (game: CatalogGame) => void;
  onOpenApp?: (app: AppItem) => void;
  onOpenGames: () => void;
  onNavigateTab: (tab: PortalTab) => void;
  onOpenCommandPalette: () => void;
}

const HERO_WORDMARK = 'Lux Unblocker';

interface CalligraphyStroke {
  id: string;
  d: string;
  delayMs: number;
  durationMs: number;
}

const CALLIGRAPHY_REVEAL_STROKES: CalligraphyStroke[] = [
  {
    id: 'brush-lux-L',
    d: 'M 148 34 C 138 14, 108 26, 98 58 C 90 86, 80 112, 66 118 C 56 122, 54 102, 74 99 C 98 95, 118 118, 146 106',
    delayMs: 60,
    durationMs: 380,
  },
  {
    id: 'brush-lux-ux',
    d: 'M 146 106 C 156 88, 162 68, 166 104 C 170 114, 184 82, 196 68 C 200 94, 212 114, 232 96',
    delayMs: 420,
    durationMs: 420,
  },
  {
    id: 'brush-lux-xbar',
    d: 'M 224 68 C 210 88, 196 104, 184 114',
    delayMs: 820,
    durationMs: 170,
  },
  {
    id: 'brush-unblocker-1',
    d: 'M 258 46 C 266 24, 286 26, 280 54 C 272 90, 270 114, 294 114 C 316 114, 330 72, 338 28 C 330 72, 326 104, 344 108',
    delayMs: 990,
    durationMs: 430,
  },
  {
    id: 'brush-unblocker-2',
    d: 'M 344 108 C 356 76, 366 60, 376 68 C 380 88, 378 106, 392 106 C 406 106, 422 76, 434 28 C 424 70, 420 104, 444 106 C 460 106, 474 76, 488 28 C 478 70, 474 106, 496 106',
    delayMs: 1400,
    durationMs: 560,
  },
  {
    id: 'brush-unblocker-3',
    d: 'M 496 106 C 514 78, 532 62, 548 72 C 536 94, 546 110, 566 102 C 584 92, 602 46, 610 26 C 602 66, 598 104, 618 104 C 630 104, 636 84, 624 78 C 618 86, 632 104, 646 102',
    delayMs: 1940,
    durationMs: 520,
  },
  {
    id: 'brush-unblocker-4',
    d: 'M 646 102 C 664 88, 676 66, 662 66 C 652 72, 656 104, 674 104 C 690 104, 702 72, 712 70 C 722 70, 720 102, 742 96',
    delayMs: 2440,
    durationMs: 380,
  },
];

export function HomeView({
  gamesCount,
  games = [],
  apps = [],
  onSubmitSearch,
  onPlayGame,
  onOpenApp,
  onOpenGames,
  onNavigateTab,
  onOpenCommandPalette,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [dropdownDismissed, setDropdownDismissed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [penPoint, setPenPoint] = useState<{ x: number; y: number; visible: boolean }>({
    x: 148,
    y: 34,
    visible: false,
  });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const pathRefs = useRef<Array<SVGPathElement | null>>([]);

  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(clockTimer);
  }, []);

  // Track glowing nib spark along the active SVG brush mask path while writing
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const totalEndMs =
      CALLIGRAPHY_REVEAL_STROKES[CALLIGRAPHY_REVEAL_STROKES.length - 1].delayMs +
      CALLIGRAPHY_REVEAL_STROKES[CALLIGRAPHY_REVEAL_STROKES.length - 1].durationMs;
    const startPerf = performance.now();
    let rafId = 0;

    const frame = (nowPerf: number) => {
      const elapsed = nowPerf - startPerf;
      if (elapsed >= totalEndMs + 140) {
        setPenPoint((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      let found = false;
      for (let i = CALLIGRAPHY_REVEAL_STROKES.length - 1; i >= 0; i--) {
        const stroke = CALLIGRAPHY_REVEAL_STROKES[i];
        if (elapsed >= stroke.delayMs && elapsed <= stroke.delayMs + stroke.durationMs) {
          const pathEl = pathRefs.current[i];
          if (pathEl && typeof pathEl.getTotalLength === 'function') {
            const rawT = Math.min(1, Math.max(0, (elapsed - stroke.delayMs) / stroke.durationMs));
            const eased =
              rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
            const totalLen = pathEl.getTotalLength();
            const pt = pathEl.getPointAtLength(eased * totalLen);
            setPenPoint({ x: pt.x, y: pt.y, visible: true });
            found = true;
          }
          break;
        }
      }

      if (!found && elapsed < CALLIGRAPHY_REVEAL_STROKES[0].delayMs) {
        setPenPoint((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        ev.preventDefault();
        inputRef.current?.focus();
      } else if (ev.key === 'Escape' && focused) {
        setDropdownDismissed(true);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focused]);

  useEffect(() => {
    const handleOutside = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setDropdownDismissed(true);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      return { matchedGames: [] as CatalogGame[], matchedApps: [] as AppItem[] };
    }
    const matchedGames: CatalogGame[] = [];
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      if (g.title.toLowerCase().includes(q)) {
        matchedGames.push(g);
        if (matchedGames.length >= 5) break;
      }
    }
    const matchedApps = apps
      .filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.subtitle.toLowerCase().includes(q),
      )
      .slice(0, 2);

    return { matchedGames, matchedApps };
  }, [query, games, apps]);

  const showDropdown =
    focused &&
    !dropdownDismissed &&
    query.trim().length >= 2 &&
    (suggestions.matchedGames.length > 0 || suggestions.matchedApps.length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'lux://admin') {
      setQuery('');
    }
    setDropdownDismissed(true);
    onSubmitSearch(trimmed);
  };

  const timeString = now
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase();
  const dateString = now.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const quickActions: Array<{
    id: string;
    label: string;
    icon: typeof Gamepad2;
    action: () => void;
  }> = [
    { id: 'games', label: 'Games', icon: Gamepad2, action: () => onNavigateTab('games') },
    { id: 'music', label: 'Music', icon: Disc3, action: () => onNavigateTab('music') },
    { id: 'movies', label: 'Movies', icon: Clapperboard, action: () => onNavigateTab('movies') },
    { id: 'ai', label: 'Lux AI', icon: Bot, action: () => onNavigateTab('ai') },
    { id: 'chat', label: 'Chat', icon: MessageSquare, action: () => onNavigateTab('chat') },
    { id: 'winvm', label: 'VMs', icon: Monitor, action: () => onNavigateTab('winvm') },
  ];

  return (
    <section
      aria-label="Lux Unblocker Home"
      className="relative flex-1 lux-enter flex flex-col items-center justify-center px-5 py-10 md:py-16"
    >
      <div className="relative z-10 w-full max-w-[720px] flex flex-col items-center -mt-4">
        {/* Thick, Lush Variable-Width Brush Calligraphy Wordmark With Animated Stroke Mask Reveal */}
        <div className="relative w-full max-w-[660px] flex items-center justify-center mb-3 px-2">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-10 -inset-y-2 rounded-full opacity-75 blur-[46px]"
            style={{
              background:
                'radial-gradient(ellipse 68% 58% at 50% 54%, color-mix(in srgb, var(--lux-accent) 62%, rgba(168, 85, 247, 0.55)), rgba(124, 58, 237, 0.28) 48%, transparent 74%)',
            }}
          />

          <h1 aria-label={HERO_WORDMARK} className="relative w-full select-none">
            <span className="sr-only">{HERO_WORDMARK}</span>
            <svg
              aria-hidden="true"
              viewBox="0 -8 800 166"
              className="lux-calligraphy-svg w-full h-auto overflow-visible block"
            >
              <defs>
                <mask
                  id="luxBrushRevealMask"
                  maskUnits="userSpaceOnUse"
                  x="-40"
                  y="-40"
                  width="880"
                  height="240"
                >
                  <rect x="-40" y="-40" width="880" height="240" fill="black" />
                  {CALLIGRAPHY_REVEAL_STROKES.map((stroke, idx) => (
                    <path
                      key={stroke.id}
                      ref={(el) => {
                        pathRefs.current[idx] = el;
                      }}
                      d={stroke.d}
                      pathLength={1000}
                      fill="none"
                      stroke="white"
                      strokeWidth={116}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="lux-ink-stroke"
                      style={
                        {
                          '--draw-delay': `${stroke.delayMs}ms`,
                          '--draw-dur': `${stroke.durationMs}ms`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </mask>

                <linearGradient id="luxBrushHighlightGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="50%" stopColor="#fcf7ff" />
                  <stop offset="100%" stopColor="#f3e8ff" />
                </linearGradient>

                <filter id="luxBrushBloomFilter" x="-35%" y="-50%" width="170%" height="200%">
                  <feGaussianBlur in="SourceAlpha" stdDeviation="12" result="outerBlur" />
                  <feFlood floodColor="#a855f7" floodOpacity="0.95" result="outerFlood" />
                  <feComposite in="outerFlood" in2="outerBlur" operator="in" result="outerGlow" />
                  <feGaussianBlur in="SourceAlpha" stdDeviation="4.5" result="midBlur" />
                  <feFlood floodColor="#e9d5ff" floodOpacity="0.82" result="midFlood" />
                  <feComposite in="midFlood" in2="midBlur" operator="in" result="midGlow" />
                  <feGaussianBlur in="SourceAlpha" stdDeviation="1.8" result="coreBlur" />
                  <feFlood floodColor="#ffffff" floodOpacity="0.88" result="coreFlood" />
                  <feComposite in="coreFlood" in2="coreBlur" operator="in" result="coreGlow" />
                  <feMerge>
                    <feMergeNode in="outerGlow" />
                    <feMergeNode in="midGlow" />
                    <feMergeNode in="coreGlow" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <filter id="luxNibGlow" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              <g mask="url(#luxBrushRevealMask)" filter="url(#luxBrushBloomFilter)">
                <text
                  x="400"
                  y="108"
                  textAnchor="middle"
                  fill="url(#luxBrushHighlightGrad)"
                  stroke="#ffffff"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                  paintOrder="stroke fill"
                  style={{
                    fontFamily: "'Satisfy', Georgia, cursive",
                    fontSize: '98px',
                    fontWeight: 400,
                    letterSpacing: '0.012em',
                  }}
                >
                  Lux Unblocker
                </text>
              </g>

              {penPoint.visible && (
                <g filter="url(#luxNibGlow)">
                  <circle cx={penPoint.x} cy={penPoint.y} r={9.5} fill="#a855f7" opacity={0.52} />
                  <circle cx={penPoint.x} cy={penPoint.y} r={4} fill="#ffffff" opacity={0.95} />
                </g>
              )}
            </svg>
          </h1>
        </div>

        {/* Sleek Smoked Frosted Command Bar */}
        <div ref={searchBoxRef} className="relative w-full max-w-[540px] mb-4">
          <form
            onSubmit={handleSubmit}
            className="lux-search-glow w-full h-11 rounded-2xl pl-4 pr-1.5 flex items-center gap-3"
          >
            <Search className="w-4 h-4 text-[#8c86a8] shrink-0" />

            <label htmlFor="hero-search-input" className="sr-only">
              Search {gamesCount.toLocaleString()}+ games, apps, or any website URL
            </label>

            <input
              ref={inputRef}
              id="hero-search-input"
              type="text"
              autoComplete="off"
              value={query}
              onFocus={() => {
                setFocused(true);
                setDropdownDismissed(false);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownDismissed(false);
              }}
              placeholder="Search anything..."
              className="relative z-10 w-full bg-transparent text-[13.5px] text-[#f5f3ff] placeholder:text-[#7c7696] focus:outline-none py-0.5"
            />

            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#948eb0] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Command Palette (Ctrl/Cmd + K)"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono-tabular text-[#8f89aa] hover:text-white border border-white/[0.085] rounded-lg select-none cursor-pointer transition-colors whitespace-nowrap shrink-0 bg-white/[0.03]"
            >
              <Command className="w-2.5 h-2.5" />
              <span>K</span>
            </button>

            <button
              type="submit"
              aria-label="Submit search or URL"
              className="w-8 h-8 rounded-xl bg-white/[0.065] hover:bg-purple-500/25 border border-white/[0.09] hover:border-purple-400/40 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-white/50"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {showDropdown && (
            <div
              role="listbox"
              aria-label="Instant launch suggestions"
              className="lux-command-dropdown absolute left-0 right-0 top-[calc(100%+8px)] z-40 rounded-2xl p-2 flex flex-col gap-0.5 max-h-[320px] overflow-y-auto"
            >
              {suggestions.matchedGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDropdownDismissed(true);
                    setQuery('');
                    if (onPlayGame) onPlayGame(g);
                    else onOpenGames();
                  }}
                  className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-white/[0.08] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Gamepad2 className="w-4 h-4 text-[var(--lux-accent)] shrink-0" />
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#F5F8FF] truncate">
                        {g.title}
                      </span>
                      <span className="block text-[11px] text-[#938eb0] truncate">
                        {g.category}
                        {g.author ? ` · ${g.author}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#b8b1d6] group-hover:text-white shrink-0">
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play</span>
                  </span>
                </button>
              ))}

              {suggestions.matchedApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDropdownDismissed(true);
                    setQuery('');
                    if (onOpenApp) onOpenApp(app);
                    else onSubmitSearch(app.url);
                  }}
                  className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Globe className="w-4 h-4 text-[#a8a1c7] shrink-0" />
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#F5F8FF] truncate">
                        {app.title}
                      </span>
                      <span className="block text-[11px] text-[#938eb0] truncate">
                        {app.subtitle}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[10.5px] text-[#938eb0] shrink-0">
                    App
                  </span>
                </button>
              ))}

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setDropdownDismissed(true);
                  onSubmitSearch(query.trim());
                }}
                className="w-full rounded-xl px-3 py-2 mt-0.5 border-t border-white/[0.08] flex items-center justify-between gap-3 text-left hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#938eb0] shrink-0" />
                  <span className="text-xs text-[#e3ddf8] truncate">
                    Search web or open <strong className="text-white">&ldquo;{query.trim()}&rdquo;</strong>
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-[#938eb0] shrink-0" />
              </button>
            </div>
          )}
        </div>

        {/* Single Sleek Row of Pitch Obsidian Quick Actions */}
        <nav
          aria-label="Quick Launch Dock"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          {quickActions.map(({ id, label, icon: Icon, action }) => (
            <button
              key={id}
              type="button"
              onClick={action}
              className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-[#e7e2f8] hover:text-white bg-[#07070c]/88 hover:bg-[#131022]/90 border border-white/[0.085] hover:border-purple-400/35 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_28px_-14px_rgba(0,0,0,0.92)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_0_24px_-10px_var(--lux-glow)] transition-all cursor-pointer whitespace-nowrap"
            >
              <Icon className="w-3.5 h-3.5 opacity-85" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Subtle Unboxed Time & Catalog Whisper (Leaves Aurora Mist Clean) */}
      <div
        aria-label="Current Local Time"
        className="pointer-events-none absolute bottom-4 right-5 hidden sm:flex items-center gap-2 text-[11px] text-white/60 tabular-nums select-none"
      >
        <span>{timeString}</span>
        <span aria-hidden="true">·</span>
        <span>{dateString}</span>
        <span aria-hidden="true">·</span>
        <span>{gamesCount.toLocaleString()}+ games</span>
      </div>
    </section>
  );
}
