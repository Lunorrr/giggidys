import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Disc3, Film, Play, Star } from 'lucide-react';
import { clampNumber, computeConcaveBowlCellTransform } from '../utils/carousel3d';

export interface ConcaveDomeItem {
  id: string;
  title: string;
  subtitle: string;
  meta?: string;
  rating?: string;
  imageUrl: string;
  description?: string;
}

interface ConcaveDomeGridProps {
  items: ConcaveDomeItem[];
  variant: 'poster' | 'album';
  activeItemId?: string | null;
  onSelect: (item: ConcaveDomeItem) => void;
  ariaLabel?: string;
}

export function ConcaveDomeGrid({
  items,
  variant,
  activeItemId,
  onSelect,
  ariaLabel = 'Interactive 3D Concave Media Dome',
}: ConcaveDomeGridProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const didDragRef = useRef(false);
  const startPointerRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const [panCols, setPanCols] = useState(0);
  const [panRows, setPanRows] = useState(0);
  const [mouseTilt, setMouseTilt] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [stageWidth, setStageWidth] = useState(1280);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => setStageWidth(el.clientWidth || 1280);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset pan smoothly when catalog length changes significantly
  useEffect(() => {
    setPanCols(0);
    setPanRows(0);
  }, [items.length, variant]);

  const cols = useMemo(() => {
    if (stageWidth < 540) return Math.min(3, Math.max(2, items.length));
    if (stageWidth < 920) return Math.min(5, Math.max(3, items.length));
    if (items.length <= 12) return Math.max(3, Math.min(5, items.length));
    if (items.length <= 24) return 6;
    return 7;
  }, [items.length, stageWidth]);

  const rows = Math.max(1, Math.ceil(items.length / cols));

  const cardWidth = stageWidth < 540 ? 108 : stageWidth < 920 ? 132 : 148;
  const cardHeight =
    variant === 'poster' ? Math.round(cardWidth * 1.46) : cardWidth;

  const cellSpacingX = cardWidth + (stageWidth < 540 ? 14 : 20);
  const cellSpacingY = cardHeight + (stageWidth < 540 ? 14 : 20);

  const maxPanCols = Math.max(0.9, (cols - 1) * 0.44);
  const maxPanRows = Math.max(0.8, (rows - 1) * 0.48);

  const effectivePanCols = clampNumber(
    panCols + (reducedMotion ? 0 : mouseTilt.x * 0.28),
    -maxPanCols - 0.35,
    maxPanCols + 0.35,
  );
  const effectivePanRows = clampNumber(
    panRows + (reducedMotion ? 0 : mouseTilt.y * 0.24),
    -maxPanRows - 0.35,
    maxPanRows + 0.35,
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    draggingRef.current = true;
    didDragRef.current = false;
    startPointerRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: panCols,
      panY: panRows,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0 && !draggingRef.current) {
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      setMouseTilt({ x: -nx, y: -ny });
    }

    if (!draggingRef.current) return;
    const dx = e.clientX - startPointerRef.current.x;
    const dy = e.clientY - startPointerRef.current.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      didDragRef.current = true;
    }
    const nextCols = clampNumber(
      startPointerRef.current.panX + dx / cellSpacingX,
      -maxPanCols,
      maxPanCols,
    );
    const nextRows = clampNumber(
      startPointerRef.current.panY + dy / cellSpacingY,
      -maxPanRows,
      maxPanRows,
    );
    setPanCols(nextCols);
    setPanRows(nextRows);
  };

  const endDrag = () => {
    draggingRef.current = false;
  };

  const handleResetView = useCallback(() => {
    setPanCols(0);
    setPanRows(0);
    setMouseTilt({ x: 0, y: 0 });
  }, []);

  const stageHeight = Math.min(760, Math.max(540, stageWidth < 540 ? 540 : 710));

  return (
    <div className="relative w-full">
      <div
        ref={stageRef}
        data-testid="concave-dome-stage"
        aria-label={ariaLabel}
        role="region"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => {
          endDrag();
          setMouseTilt({ x: 0, y: 0 });
          setHoveredId(null);
        }}
        style={{
          height: `${stageHeight}px`,
          perspective: stageWidth < 540 ? '820px' : '1060px',
          perspectiveOrigin: '50% 50%',
        }}
        className="relative w-full overflow-hidden rounded-3xl border border-white/[0.12] bg-[#040e1f]/70 backdrop-blur-xl cursor-grab active:cursor-grabbing select-none touch-pan-y"
      >
        {/* Subtle depth vignette amplifying the sunken center bowl */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              'radial-gradient(ellipse 58% 54% at 50% 50%, color-mix(in srgb, var(--lux-accent) 14%, transparent) 0%, rgba(8, 22, 48, 0.35) 54%, rgba(3, 9, 22, 0.88) 100%)',
          }}
        />

        {/* Edge fade mask so posters emerging at the rim feel wrapped around the viewer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30"
          style={{
            boxShadow: 'inset 0 0 90px 28px rgba(3, 10, 24, 0.85)',
          }}
        />

        {/* Centered 3D Scene Anchor */}
        <div
          className="absolute left-1/2 top-1/2 w-0 h-0"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {items.map((item, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const isHovered = hoveredId === item.id;
            const isSelected = activeItemId === item.id;

            const t = computeConcaveBowlCellTransform({
              col,
              row,
              cols,
              rows,
              panCols: effectivePanCols,
              panRows: effectivePanRows,
              cellSpacingX,
              cellSpacingY,
              bowlDepthPx: stageWidth < 540 ? 210 : 320,
              maxYawDeg: stageWidth < 540 ? 22 : 28,
              maxPitchDeg: stageWidth < 540 ? 18 : 22,
              isHovered,
              isSelected,
              reducedMotion,
            });

            const imageFailed = brokenImages[item.id];
            const ratingNum =
              item.rating && item.rating !== 'Open' && item.rating !== 'N/A'
                ? item.rating
                : '';

            return (
              <button
                key={item.id}
                type="button"
                data-testid="concave-dome-card"
                data-z={t.translateZPx}
                aria-label={`${item.title}${item.subtitle ? ` · ${item.subtitle}` : ''}`}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() =>
                  setHoveredId((prev) => (prev === item.id ? null : prev))
                }
                onFocus={() => setHoveredId(item.id)}
                onBlur={() =>
                  setHoveredId((prev) => (prev === item.id ? null : prev))
                }
                onClick={() => {
                  if (didDragRef.current) return;
                  onSelect(item);
                }}
                style={{
                  width: `${cardWidth}px`,
                  height: `${cardHeight}px`,
                  marginLeft: `${-cardWidth / 2}px`,
                  marginTop: `${-cardHeight / 2}px`,
                  transform: t.cssTransform,
                  opacity: t.opacity,
                  zIndex: t.zIndex,
                  transition: draggingRef.current
                    ? 'box-shadow 140ms ease, border-color 140ms ease'
                    : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1), opacity 220ms ease, box-shadow 180ms ease',
                }}
                className={`group absolute left-0 top-0 rounded-xl overflow-hidden text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lux-accent)] ${
                  isSelected
                    ? 'border border-[var(--lux-accent)] shadow-[0_26px_64px_rgba(0,0,0,0.95)]'
                    : isHovered
                      ? 'border border-white/40 shadow-[0_32px_72px_rgba(0,0,0,0.98)]'
                      : 'border border-white/[0.11] shadow-[0_18px_40px_rgba(0,0,0,0.9)]'
                } bg-[#0B0C10]`}
              >
                {!imageFailed && item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading={idx < 21 ? 'eager' : 'lazy'}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() =>
                      setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-[#171820] to-[#08090C] gap-2">
                    {variant === 'poster' ? (
                      <Film className="w-6 h-6 text-[#84858D]" />
                    ) : (
                      <Disc3 className="w-6 h-6 text-[#84858D]" />
                    )}
                    <span className="text-[11px] font-semibold text-[#E2E0DA] line-clamp-3">
                      {item.title}
                    </span>
                  </div>
                )}

                {/* Contrast scrim revealed strongly on hover/active */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-200 bg-gradient-to-t from-black/92 via-black/35 to-transparent ${
                    isHovered || isSelected ? 'opacity-100' : 'opacity-60'
                  }`}
                />

                {/* Quick Play center affordance on hover */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-150 ${
                    isHovered ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.85)]">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </div>
                </div>

                {/* Clean bottom title & quiet metadata */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 flex flex-col gap-0.5">
                  <p className="text-xs font-semibold text-[#F5F3EF] leading-tight line-clamp-1">
                    {item.title}
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#B4B1AA] truncate">
                    {ratingNum && (
                      <span className="inline-flex items-center gap-0.5 text-[var(--lux-accent)] font-mono-tabular shrink-0">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        <span>{ratingNum}</span>
                      </span>
                    )}
                    {ratingNum && <span aria-hidden="true">·</span>}
                    <span className="truncate">{item.meta || item.subtitle}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Minimal Floating Navigation Hint + Reset View */}
        <div className="pointer-events-none absolute bottom-3.5 inset-x-4 z-40 flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono-tabular text-[#9E9B94]/90 bg-black/55 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/[0.08]">
            Drag to rotate 3D dome · Click any {variant === 'poster' ? 'poster' : 'cover'}
          </span>

          {(Math.abs(panCols) > 0.06 || Math.abs(panRows) > 0.06) && (
            <button
              type="button"
              onClick={handleResetView}
              className="pointer-events-auto lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer"
            >
              <Compass className="w-3 h-3" />
              <span>Reset Angle</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
