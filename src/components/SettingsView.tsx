import {
  Check,
  EyeOff,
  Gauge,
  Globe,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  type PortalSettings,
  type TabCloakPreset,
} from '../utils/portalLogic';
import {
  CORS_RELAY_PRESETS,
  WISP_BARE_PRESETS,
  formatHealthStateLabel,
  type EndpointHealthState,
  type ProxyEngineType,
  type SearchEngineType,
  type TransportStatus,
} from '../utils/proxyEngine';
import {
  DEFAULT_THEME_SETTINGS,
  THEME_PRESETS,
  getPresetThemeSettings,
  type ThemeSettings,
} from '../utils/themes';

interface SettingsViewProps {
  settings: PortalSettings;
  theme: ThemeSettings;
  transportStatus: TransportStatus;
  probing: boolean;
  onProbeTransport: () => void;
  onUpdateSettings: (next: PortalSettings) => void;
  onUpdateTheme: (next: ThemeSettings) => void;
}

const CLOAK_OPTIONS: Array<{ value: TabCloakPreset; label: string }> = [
  { value: 'default', label: 'Lux Unblocker' },
  { value: 'drive', label: 'Google Drive' },
  { value: 'docs', label: 'Google Docs' },
  { value: 'canvas', label: 'Canvas LMS' },
  { value: 'classroom', label: 'Google Classroom' },
  { value: 'wikipedia', label: 'Wikipedia' },
  { value: 'khan', label: 'Khan Academy' },
];

const PROXY_ENGINES: Array<{ value: ProxyEngineType; label: string }> = [
  { value: 'cors-rewriter', label: 'Auto Relay' },
  { value: 'scramjet', label: 'Scramjet' },
  { value: 'ultraviolet', label: 'Ultraviolet' },
  { value: 'custom', label: 'Custom' },
];

const SEARCH_ENGINES: Array<{ value: SearchEngineType; label: string }> = [
  { value: 'duckduckgo', label: 'DuckDuckGo' },
  { value: 'google', label: 'Google' },
  { value: 'brave', label: 'Brave' },
];

function getStatusDotClass(state: EndpointHealthState, isProbing = false): string {
  if (isProbing || state === 'testing') return 'bg-[#D6E1F5] opacity-75';
  if (state === 'connected' || state === 'fast' || state === 'ready') {
    return 'bg-[var(--lux-accent)]';
  }
  if (state === 'slow') return 'bg-amber-400';
  return 'bg-[#60708D]';
}

export function SettingsView({
  settings,
  theme,
  transportStatus,
  probing,
  onProbeTransport,
  onUpdateSettings,
  onUpdateTheme,
}: SettingsViewProps) {
  const update = <K extends keyof PortalSettings>(key: K, value: PortalSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: value });
  };

  const handleCustomColorChange = (
    field: 'bgColor' | 'surfaceColor' | 'accentColor',
    value: string,
  ) => {
    onUpdateTheme({
      ...theme,
      presetId: 'custom',
      [field]: value,
    });
  };

  return (
    <section
      aria-label="Lux Unblocker Settings"
      className="lux-enter flex-1 w-full max-w-[840px] mx-auto px-5 md:px-8 py-9 flex flex-col gap-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#f8faff]">
            Settings
          </h2>
          <p className="text-xs text-[#9690b2] mt-1">
            Blurry frost themes, proxy routing, and stealth presets.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings(DEFAULT_SETTINGS)}
          className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Proxy Defaults</span>
        </button>
      </div>

      {/* Card 1: Custom Frosted Themes */}
      <div className="lux-card rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 lux-accent-text" />
            <div>
              <h3 className="text-sm font-semibold text-[#f8faff]">
                Frosted Atmosphere Themes
              </h3>
              <p className="text-[11px] text-[#9690b2]">
                Instant live switching across blurry surfaces and highlights. Saved automatically.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateTheme(DEFAULT_THEME_SETTINGS)}
            className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Theme</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {THEME_PRESETS.map((preset) => {
            const active = theme.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateTheme(getPresetThemeSettings(preset.id))}
                className={`rounded-xl p-3 text-left transition-all cursor-pointer border backdrop-blur-xl ${
                  active
                    ? 'bg-white/[0.11] border-white/30 shadow-[0_0_24px_-8px_var(--lux-glow)]'
                    : 'bg-white/[0.035] border-white/[0.08] hover:bg-white/[0.06] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: preset.bgColor }}
                      className="w-3.5 h-3.5 rounded-full border border-white/25"
                    />
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: preset.surfaceColor }}
                      className="w-3.5 h-3.5 rounded-full border border-white/25"
                    />
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: preset.accentColor }}
                      className="w-3.5 h-3.5 rounded-full border border-white/30"
                    />
                  </div>
                  {active && <Check className="w-3.5 h-3.5 lux-accent-text" />}
                </div>
                <p className="text-xs font-semibold text-[#f8faff] truncate">
                  {preset.name}
                </p>
                <p className="text-[11px] text-[#938eb0] truncate mt-0.5">
                  {preset.tagline}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/[0.07]">
          {(
            [
              { id: 'theme-bg-picker', key: 'bgColor', label: 'Background' },
              { id: 'theme-surface-picker', key: 'surfaceColor', label: 'Surface' },
              { id: 'theme-accent-picker', key: 'accentColor', label: 'Accent' },
            ] as const
          ).map((picker) => (
            <label
              key={picker.key}
              htmlFor={picker.id}
              className="rounded-xl px-3 py-2 bg-white/[0.035] border border-white/[0.08] flex items-center justify-between gap-2 cursor-pointer hover:bg-white/[0.06] hover:border-white/20 transition-colors"
            >
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[#c7c0e6]">
                  {picker.label}
                </span>
                <span className="font-mono-tabular text-[11px] text-[#8e88ac] uppercase">
                  {theme[picker.key]}
                </span>
              </div>
              <input
                id={picker.id}
                type="color"
                aria-label={`${picker.label} color`}
                value={theme[picker.key]}
                onChange={(e) => handleCustomColorChange(picker.key, e.target.value)}
                className="w-8 h-7 rounded border-0 bg-transparent cursor-pointer shrink-0"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Card 2: Connection & Speed */}
      <div className="lux-card rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 lux-accent-text" />
            <h3 className="text-sm font-semibold text-[#f8faff]">
              Connection &amp; Diagnostics
            </h3>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-mono-tabular text-[#c7c0e6]">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${getStatusDotClass(
                  transportStatus.healthState,
                  probing,
                )}`}
              />
              <span>{probing ? 'Testing endpoints...' : transportStatus.modeLabel}</span>
            </span>

            <button
              type="button"
              onClick={onProbeTransport}
              disabled={probing}
              aria-label="Test transport speed"
              className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3 h-3 ${probing ? 'animate-spin' : ''}`} />
              <span>Test Speed</span>
            </button>
          </div>
        </div>

        {transportStatus.endpoints.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {transportStatus.endpoints.map((ep) => (
              <div
                key={ep.id}
                className="lux-surface-interactive rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDotClass(ep.status)}`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#f8faff] truncate">
                      {ep.label}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-[#938eb0] truncate">
                      {ep.detail}
                    </p>
                  </div>
                </div>

                <span className="relative z-10 font-mono-tabular text-[11px] text-[#c7c0e6] shrink-0">
                  {ep.latencyMs !== null
                    ? `${ep.latencyMs}ms`
                    : formatHealthStateLabel(ep.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Card 3: Proxy & Transport */}
      <div className="lux-card rounded-2xl p-5 flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 lux-accent-text" />
          <h3 className="text-sm font-semibold text-[#F3F8FF]">
            Proxy &amp; Transport
          </h3>
        </div>

        {/* Engine Segmented Control */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[#c7c0e6]">
            Routing Engine
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/[0.08]">
            {PROXY_ENGINES.map((opt) => {
              const active = settings.proxyEngine === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('proxyEngine', opt.value)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-all ${
                    active
                      ? 'lux-btn-primary font-semibold'
                      : 'text-[#a8a1c7] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Relay Preset */}
        <div className="flex flex-col gap-2 pt-4 border-t border-white/[0.07]">
          <label
            htmlFor="cors-relay-input"
            className="text-xs font-medium text-[#c7c0e6]"
          >
            Primary Relay Endpoint
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CORS_RELAY_PRESETS.map((preset) => {
              const active = settings.corsRelayUrl === preset.template;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update('corsRelayUrl', preset.template)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    active ? 'lux-btn-primary font-semibold' : 'lux-btn-ghost text-[#c7c0e6]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <input
            id="cors-relay-input"
            type="text"
            value={settings.corsRelayUrl}
            onChange={(e) => update('corsRelayUrl', e.target.value)}
            placeholder="/api/proxy?url={url}"
            className="w-full rounded-xl px-3.5 py-2.5 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none focus:border-purple-400/45"
          />
        </div>

        {/* Wisp / Bare Node */}
        <div className="flex flex-col gap-2 pt-4 border-t border-white/[0.07]">
          <label
            htmlFor="wisp-endpoint-input"
            className="text-xs font-medium text-[#c7c0e6]"
          >
            Live Wisp / Bare Endpoint
          </label>
          <div className="flex flex-wrap gap-1.5">
            {WISP_BARE_PRESETS.map((preset) => {
              const active = settings.wispUrl === preset.url;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update('wispUrl', preset.url)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    active ? 'lux-btn-primary font-semibold' : 'lux-btn-ghost text-[#c7c0e6]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-[#8e88ac] shrink-0" />
            <input
              id="wisp-endpoint-input"
              type="text"
              value={settings.wispUrl}
              onChange={(e) => update('wispUrl', e.target.value)}
              placeholder="wss://..."
              className="w-full rounded-xl px-3.5 py-2.5 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none focus:border-purple-400/45"
            />
          </div>
        </div>

        {settings.proxyEngine === 'custom' && (
          <div className="flex flex-col gap-2 pt-4 border-t border-white/[0.07]">
            <label
              htmlFor="custom-proxy-input"
              className="text-xs font-medium text-[#c7c0e6]"
            >
              Custom Proxy URL
            </label>
            <input
              id="custom-proxy-input"
              type="text"
              value={settings.customProxyUrl}
              onChange={(e) => update('customProxyUrl', e.target.value)}
              placeholder="https://proxy.example.com/?url={url}"
              className="w-full rounded-xl px-3.5 py-2.5 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none focus:border-purple-400/45"
            />
          </div>
        )}
      </div>

      {/* Card 4: Search & Tab Cloak */}
      <div className="lux-card rounded-2xl p-5 flex flex-col gap-5">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 lux-accent-text" />
            <h3 className="text-sm font-semibold text-[#f8faff]">
              Search Engine
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/[0.08]">
            {SEARCH_ENGINES.map((opt) => {
              const active = settings.searchEngine === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('searchEngine', opt.value)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-all ${
                    active
                      ? 'lux-btn-primary font-semibold'
                      : 'text-[#a8a1c7] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 pt-4 border-t border-white/[0.07]">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 lux-accent-text" />
            <h3 className="text-sm font-semibold text-[#f8faff]">
              Tab Cloak Preset
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/[0.08]">
            {CLOAK_OPTIONS.map((opt) => {
              const active = settings.tabCloak === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('tabCloak', opt.value)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-all ${
                    active
                      ? 'lux-btn-primary font-semibold'
                      : 'text-[#a8a1c7] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
