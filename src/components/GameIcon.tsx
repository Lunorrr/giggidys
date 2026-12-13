import { useEffect, useState } from 'react';

interface GameIconProps {
  title: string;
  src: string;
  className?: string;
  aspectSquare?: boolean;
}

/**
 * Renders real high-res game cover artwork with lazy loading, no-referrer policy,
 * and a minimalist obsidian typographic monogram fallback on network failure.
 */
export function GameIcon({
  title,
  src,
  className = '',
  aspectSquare = false,
}: GameIconProps) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center bg-[#101218] border border-white/[0.08] text-[#A1A1AA] font-semibold select-none ${
          aspectSquare ? 'aspect-square' : 'aspect-[4/3]'
        } ${className}`}
        aria-label={title}
      >
        <span className="text-sm tracking-tight">{initials || 'LX'}</span>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#101218] ${
        aspectSquare ? 'aspect-square' : 'aspect-[4/3]'
      } ${className}`}
    >
      <img
        src={src}
        alt={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover block"
      />
    </div>
  );
}
