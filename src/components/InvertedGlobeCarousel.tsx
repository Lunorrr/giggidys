import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Film, Play, Volume2 } from 'lucide-react';
import {
  computeInvertedGlobeCardTransform,
  computePointerTilt,
} from '../utils/carousel3d';

export interface GlobeCarouselItem {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  imageUrl: string;
  description?: string;
}

interface InvertedGlobeCarouselProps {
  title: string;
  subtitle?: string;
  items: GlobeCarouselItem[];
  variant: 'poster' | 'album';
  activeItemId?: string | null;
  actionLabel?: string;
  onSelect: (item: GlobeCarouselItem) => void;
}

interface CardVisualState {
  normalizedOffset: number;
}

export function InvertedGlobeCarousel({
  title,
  subtitle,
  items,
  variant,
  activeItemId,
  actionLabel = 'Play',
  onSelect,
}: InvertedGlobeCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [offsets, setOffsets] = useState<CardVisualState[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pointerTilt, setPointerTilt] = useState<{
    id: string;
    rotateXDeg: number;
    rotateYDeg: number;
    spotXPercent: number;
    spotYPercent: number;
  } | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [reducedMotion, setReducedMotion] = useState(false);

  const dragStateRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const recomputeOffsets = useCallback(() => {
    const container = scrollerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const viewportCenter = rect.left + rect.width / 2;
    const halfSpan = Math.max(220, rect.width * 0.54);

    const next: CardVisualState[] = items.map((_, idx) => {
      const card = cardRefs.current[idx];
      if (!card) return { normalizedOffset: 0 };
      const cr = card.getBoundingClientRect();
      const cardCenter = cr.left + cr.width / 2;
      return {
        normalizedOffset: (cardCenter - viewportCenter) / halfSpan,
      };
    });
    setOffsets(next);
  }, [items]);

  useEffect(() => {
    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(recomputeOffsets);
    };
    schedule();
    const container = scrollerRef.current;
    container?.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(rafId);
      container?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [recomputeOffsets]);

  const scrollByStep = (direction: -1 | 1) => {
    const container = scrollerRef.current;
    if (!container) return;
    const step = Math.max(260, Math.round(container.clientWidth * 0.62));
    container.scrollBy({ left: direction * step, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const container = scrollerRef.current;
    if (!container) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.clientX,
      scrollLeft: container.scrollLeft,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.isDown) return;
    const container = scrollerRef.current;
    if (!container) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragStateRef.current.moved = true;
    }
    container.scrollLeft = dragStateRef.current.scrollLeft - dx;
  };

  const handlePointerUp = () => {
    dragStateRef.current.isDown = false;
  };

  if (items.length === 0) return null;

  const isPoster = variant === 'poster';

  return (
    <section className="flex flex-col gap-3">
      {/* Row Header */}
      <div className="flex items-end justify-between gap-4 px-1">
        <div>
          <h3 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F5F3EF]">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[#84858D] mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label={`Scroll ${title} left`}
            className="lux-btn-ghost w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label={`Scroll ${title} right`}
            className="lux-btn-ghost w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3D Inverted-Globe Concave Stage */}
      <div className="relative lux-globe-stage overflow-hidden rounded-2xl">
        {/* Subtle edge depth scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-16 z-30 bg-gradient-to-r from-[var(--lux-bg)]/85 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-16 z-30 bg-gradient-to-l from-[var(--lux-bg)]/85 to-transparent"
        />

        <div
          ref={scrollerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="lux-globe-track flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar px-8 sm:px-14 py-8 cursor-grab active:cursor-grabbing select-none"
        >
          {items.map((item, idx) => {
            const offset = offsets[idx]?.normalizedOffset ?? 0;
            const isHovered = hoveredId === item.id;
            const isActive = activeItemId === item.id;
            const globeTransform = computeInvertedGlobeCardTransform({
              normalizedOffset: offset,
              isHovered,
              isActive,
              reducedMotion,
              strength: 1.2,
            });

            const activeTilt = pointerTilt?.id === item.id ? pointerTilt : null;
            const combinedTransform = activeTilt && !reducedMotion
              ? `${globeTransform.cssTransform} rotateX(${activeTilt.rotateXDeg}deg) rotateY(${activeTilt.rotateYDeg}deg)`
              : globeTransform.cssTransform;

            const showFallbackIcon = Boolean(brokenImages[item.id]);

            return (
              <button
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => {
                  setHoveredId((prev) => (prev === item.id ? null : prev));
                  setPointerTilt((prev) => (prev?.id === item.id ? null : prev));
                }}
                onMouseMove={(e) => {
                  if (reducedMotion) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const relX = (e.clientX - r.left) / r.width - 0.5;
                  const relY = (e.clientY - r.top) / r.height - 0.5;
                  const tilt = computePointerTilt(relX, relY, 8);
                  setPointerTilt({ id: item.id, ...tilt });
                }}
                onClick={() => {
                  if (dragStateRef.current.moved) {
                    dragStateRef.current.moved = false;
                    return;
                  }
                  onSelect(item);
                }}
                style={{
                  transform: combinedTransform,
                  opacity: globeTransform.opacity,
                  zIndex: globeTransform.zIndex,
                }}
                className={`lux-poster-card group shrink-0 text-left rounded-xl overflow-hidden bg-[#0A0B0F] border ${
                  isActive
                    ? 'border-[var(--lux-accent)]'
                    : 'border-white/[0.09]'
                } ${
                  isPoster ? 'w-[172px] sm:w-[196px]' : 'w-[186px] sm:w-[210px]'
                } cursor-pointer focus-visible:outline-2 focus-visible:outline-white/60`}
              >
                {/* Dynamic specular cursor spotlight */}
                {activeTilt && !reducedMotion && (
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(240px circle at ${activeTilt.spotXPercent}% ${activeTilt.spotYPercent}%, rgba(255,255,255,0.16), transparent 60%)`,
                    }}
                    className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-150"
                  />
                )}

                {/* Cover Artwork */}
                <div
                  className={`relative w-full overflow-hidden bg-[#0E1016] flex items-center justify-center ${
                    isPoster ? 'aspect-[2/3]' : 'aspect-square'
                  }`}
                >
                  {showFallbackIcon ? (
                    <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                      {isPoster ? (
                        <Film className="w-8 h-8 text-white/25" />
                      ) : (
                        <Disc3 className="w-9 h-9 text-white/25" />
                      )}
                      <span className="text-xs font-medium text-[#D6D2C9] line-clamp-2">
                        {item.title}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                    />
                  )}

                  {/* Bottom gradient + Hover Play Prompt */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent opacity-80 group-hover:opacity-95 transition-opacity"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-3 flex flex-col gap-1 z-10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono-tabular text-[#D6D2C9] truncate">
                        {item.meta}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 shrink-0 ${
                          isActive
                            ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] scale-100'
                            : 'bg-white/15 text-white opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-hover:bg-[var(--lux-accent)] group-hover:text-[var(--lux-accent-fg)]'
                        }`}
                      >
                        {isActive && !isPoster ? (
                          <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </span>
                    </div>

                    <h4 className="text-sm font-semibold text-white leading-tight line-clamp-1">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-[#A1A1AA] line-clamp-1">
                      {item.subtitle}
                    </p>
                  </div>

                  {/* Quick Hover Action Tooltip */}
                  <span className="sr-only">{actionLabel} {item.title}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
