import type { EndpointHealthState } from '../utils/proxyEngine';
import { formatHealthStateLabel } from '../utils/proxyEngine';

interface FooterBarProps {
  healthState: EndpointHealthState;
  modeLabel: string;
  aboutBlankEnabled: boolean;
  settingsEnabled: boolean;
  ambientActive?: boolean;
  onOpenSettings: () => void;
  onOpenTools: () => void;
  onOpenCloak: () => void;
  onOpenBookmarks: () => void;
  onOpenCommandPalette: () => void;
  onTriggerPanic: () => void;
}

export function FooterBar({
  healthState,
  modeLabel,
  aboutBlankEnabled,
  settingsEnabled,
  ambientActive = false,
  onOpenSettings,
  onOpenTools,
  onOpenCloak,
  onOpenBookmarks,
  onOpenCommandPalette,
  onTriggerPanic,
}: FooterBarProps) {
  const statusLabel = formatHealthStateLabel(healthState);
  const dotColor =
    healthState === 'connected' || healthState === 'fast' || healthState === 'ready'
      ? 'bg-[var(--lux-accent)]'
      : healthState === 'slow'
        ? 'bg-amber-400'
        : 'bg-[#787196]';

  return (
    <footer className="relative z-20 flex items-center justify-between gap-4 px-4 sm:px-6 h-9 border-t border-white/[0.045] bg-black/20 backdrop-blur-md text-[11.5px] text-white/65">
      <div className="flex items-center gap-3">
        {settingsEnabled ? (
          <button
            type="button"
            onClick={onOpenSettings}
            title={modeLabel}
            className="inline-flex items-center gap-2 hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white/40 rounded"
          >
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
            <span>Gateway: {statusLabel}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
            <span>Gateway: {statusLabel}</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-3.5 sm:gap-4">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden sm:inline-block hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white/40 rounded font-mono-tabular"
        >
          Ctrl+K
        </button>

        <button
          type="button"
          onClick={onOpenTools}
          className={`transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white/40 rounded ${
            ambientActive
              ? 'lux-accent-text font-medium'
              : 'hover:text-white'
          }`}
        >
          {ambientActive ? 'Tools · Audio On' : 'Tools'}
        </button>

        <button
          type="button"
          onClick={onTriggerPanic}
          title="Instant Panic Cloak (Shift+Esc)"
          className="hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white/40 rounded"
        >
          Panic (Shift+Esc)
        </button>

        {aboutBlankEnabled && (
          <button
            type="button"
            onClick={onOpenCloak}
            className="hidden sm:inline-block hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white/40 rounded"
          >
            about:blank
          </button>
        )}

        <button
          type="button"
          onClick={onOpenBookmarks}
          className="hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white/40 rounded"
        >
          Bookmarks
        </button>
      </div>
    </footer>
  );
}
