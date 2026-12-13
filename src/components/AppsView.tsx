import { useState } from 'react';
import { ExternalLink, EyeOff, Search } from 'lucide-react';
import { filterApps, type AppItem } from '../utils/portalLogic';
import { launchInAboutBlank } from '../utils/proxyEngine';
import { GameIcon } from './GameIcon';

interface AppsViewProps {
  apps: AppItem[];
  aboutBlankEnabled?: boolean;
  onOpenApp: (app: AppItem) => void;
}

function renderAppIcon(app: AppItem) {
  if (app.id === 'app-github') {
    return (
      <div className="w-10 h-10 rounded-lg bg-black/50 border border-white/[0.08] flex items-center justify-center shrink-0">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="text-[#F4F4F6]"
          aria-hidden="true"
        >
          <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.38-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
        </svg>
      </div>
    );
  }

  if (app.id === 'app-discord') {
    return (
      <div className="w-10 h-10 rounded-lg bg-black/50 border border-white/[0.08] flex items-center justify-center shrink-0">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="text-[#F4F4F6]"
          aria-hidden="true"
        >
          <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
        </svg>
      </div>
    );
  }

  if (app.id === 'app-tiktok') {
    return (
      <div className="w-10 h-10 rounded-lg bg-black/50 border border-white/[0.08] flex items-center justify-center shrink-0">
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="text-[#F4F4F6]"
          aria-hidden="true"
        >
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52V6.8a4.84 4.84 0 0 1-1-.11z" />
        </svg>
      </div>
    );
  }

  if (app.id === 'app-win11vm') {
    return (
      <div className="w-10 h-10 rounded-lg bg-black/50 border border-white/[0.1] flex items-center justify-center shrink-0">
        <svg
          width="17"
          height="17"
          viewBox="0 0 16 16"
          fill="currentColor"
          className="text-sky-400"
          aria-hidden="true"
        >
          <rect x="1" y="1" width="6.2" height="6.2" rx="0.6" />
          <rect x="8.8" y="1" width="6.2" height="6.2" rx="0.6" />
          <rect x="1" y="8.8" width="6.2" height="6.2" rx="0.6" />
          <rect x="8.8" y="8.8" width="6.2" height="6.2" rx="0.6" />
        </svg>
      </div>
    );
  }

  return (
    <GameIcon
      title={app.title}
      src={app.iconUrl}
      aspectSquare
      className="w-10 h-10 rounded-lg shrink-0"
    />
  );
}

export function AppsView({ apps, aboutBlankEnabled = true, onOpenApp }: AppsViewProps) {
  const [query, setQuery] = useState('');
  const filtered = filterApps(apps, query);

  return (
    <section
      aria-label="Lux Unblocker Apps"
      className="lux-enter flex-1 w-full max-w-[1200px] mx-auto px-5 md:px-8 py-8 flex flex-col gap-7"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#F4F4F6]">
            Web Apps{' '}
            <span className="font-mono-tabular text-sm font-normal text-[#8E8B84]">
              · {apps.length} tools
            </span>
          </h2>
          <p className="text-xs text-[#787882] mt-0.5">
            Streamlined web portals, cloud GPU desktops, and built-in utilities.
          </p>
        </div>

        <div className="lux-search-glow w-full sm:w-[320px] rounded-xl px-3.5 py-2 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#787882] shrink-0" />
          <label htmlFor="apps-search-input" className="sr-only">
            Search web apps
          </label>
          <input
            id="apps-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps..."
            className="w-full bg-transparent text-sm text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="lux-surface rounded-xl p-10 text-center">
          <p className="text-sm text-[#787882]">
            No apps matched &ldquo;{query}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {filtered.map((app) => (
            <div
              key={app.id}
              className="lux-surface-interactive rounded-2xl p-4 flex flex-col justify-between gap-4 group relative overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_10%,color-mix(in_srgb,var(--lux-accent)_10%,transparent),transparent_55%)] opacity-0 group-hover:opacity-100 transition-opacity"
              />
              <div className="relative z-10 flex items-center gap-3 min-w-0">
                {renderAppIcon(app)}
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#F4F4F6] group-hover:text-white truncate transition-colors">
                    {app.title}
                  </h3>
                  <p className="text-xs text-[#787882] group-hover:text-[#A1A1AA] truncate mt-0.5 transition-colors">
                    {app.subtitle}
                  </p>
                </div>
              </div>

              <div className="relative z-10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenApp(app)}
                  aria-label={`Open ${app.title}`}
                  className="lux-btn-ghost flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-white/50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Launch</span>
                </button>
                {aboutBlankEnabled && !app.url.startsWith('lux://') && (
                  <button
                    type="button"
                    onClick={() => launchInAboutBlank(app.url, 'My Drive - Google Drive')}
                    aria-label={`Open ${app.title} in about:blank`}
                    title="Open in about:blank"
                    className="lux-btn-ghost w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
