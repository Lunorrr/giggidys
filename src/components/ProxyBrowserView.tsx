import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ExternalLink,
  EyeOff,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  RotateCw,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { TAB_CLOAK_TITLES, type TabCloakPreset } from '../utils/portalLogic';
import {
  DEFAULT_RELAY_TIMEOUT_MS,
  buildTargetUrl,
  classifyTargetLaunchability,
  decodeGatewayPath,
  fetchProxiedPageHtml,
  formatHealthStateLabel,
  launchHtmlInAboutBlank,
  launchInAboutBlank,
  normalizeProxyPrefixUrl,
  resolveCustomProxyUrl,
  routeThroughProxyEngine,
  type CloudProxyNode,
  type EndpointHealthState,
  type ProxyEngineType,
  type RelayAttemptDiagnostic,
  type SearchEngineType,
  type TransportStatus,
} from '../utils/proxyEngine';

export interface BrowserTabItem {
  id: string;
  title: string;
  targetUrl: string;
  history: string[];
  historyIndex: number;
}

interface ProxyBrowserViewProps {
  tabs: BrowserTabItem[];
  activeTabId: string;
  proxyEngine: ProxyEngineType;
  corsRelayUrl: string;
  customProxyUrl: string;
  cloudNodes?: CloudProxyNode[];
  searchEngine: SearchEngineType;
  tabCloak: TabCloakPreset;
  aboutBlankEnabled: boolean;
  transportStatus: TransportStatus;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onAddNewTab: () => void;
  onNavigateTab: (tabId: string, nextUrl: string, title?: string) => void;
  onHistoryStep: (tabId: string, delta: -1 | 1) => void;
  onChangeEngine: (engine: ProxyEngineType) => void;
  onConfigureCustomProxy: (proxyUrl: string) => void;
  onChangeTabCloak: (cloak: TabCloakPreset) => void;
  onOpenSettings: () => void;
  onBackHome: () => void;
}

const FRAME_LOAD_WATCHDOG_MS = 22000;
const GATEWAY_AUTO_REVEAL_MS = 3200;

const ENGINE_PILLS: Array<{ id: ProxyEngineType; label: string }> = [
  { id: 'cors-rewriter', label: 'Auto' },
  { id: 'scramjet', label: 'Scramjet' },
  { id: 'ultraviolet', label: 'UV' },
  { id: 'custom', label: 'Custom' },
];

const CLOAK_ITEMS: Array<{ id: TabCloakPreset; label: string }> = [
  { id: 'default', label: 'Lux Unblocker' },
  { id: 'drive', label: 'Google Drive' },
  { id: 'docs', label: 'Google Docs' },
  { id: 'canvas', label: 'Canvas LMS' },
];

export function ProxyBrowserView({
  tabs,
  activeTabId,
  proxyEngine,
  corsRelayUrl,
  customProxyUrl,
  cloudNodes = [],
  searchEngine,
  tabCloak,
  aboutBlankEnabled,
  transportStatus,
  onSelectTab,
  onCloseTab,
  onAddNewTab,
  onNavigateTab,
  onHistoryStep,
  onChangeEngine,
  onConfigureCustomProxy,
  onChangeTabCloak,
  onOpenSettings,
  onBackHome,
}: ProxyBrowserViewProps) {
  const currentTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const blobUrlRef = useRef<string>('');
  const cloakMenuRef = useRef<HTMLDivElement | null>(null);

  const [omnibox, setOmnibox] = useState(currentTab?.targetUrl ?? '');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [forceRelayForHeavyApp, setForceRelayForHeavyApp] = useState(false);
  const [inlineProxyInput, setInlineProxyInput] = useState(customProxyUrl);
  const [inlineProxyError, setInlineProxyError] = useState('');

  const [loading, setLoading] = useState(true);
  const [rewrittenHtml, setRewrittenHtml] = useState('');
  const [blobFrameUrl, setBlobFrameUrl] = useState('');
  const [routeLabel, setRouteLabel] = useState<string>('Ready');
  const [routeHealth, setRouteHealth] = useState<EndpointHealthState>('testing');
  const [relayError, setRelayError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<RelayAttemptDiagnostic[]>([]);
  const [frameTimedOut, setFrameTimedOut] = useState(false);
  const [cloakNotice, setCloakNotice] = useState<string | null>(null);
  const [cloakMenuOpen, setCloakMenuOpen] = useState(false);

  const revokeBlob = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = '';
    }
  }, []);

  useEffect(() => {
    if (currentTab) {
      setOmnibox(currentTab.targetUrl);
      setForceRelayForHeavyApp(false);
    }
  }, [currentTab?.id, currentTab?.targetUrl]);

  useEffect(() => {
    setInlineProxyInput(customProxyUrl);
  }, [customProxyUrl]);

  useEffect(() => {
    const onOutsideClick = (ev: MouseEvent) => {
      if (cloakMenuRef.current && !cloakMenuRef.current.contains(ev.target as Node)) {
        setCloakMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null;
      if (!data || typeof data.url !== 'string' || !/^https?:\/\//i.test(data.url) || !currentTab) {
        return;
      }
      if (data.type === 'lux-proxy-navigate') {
        onNavigateTab(currentTab.id, data.url);
      } else if (data.type === 'lux-proxy-navigate-sync') {
        setOmnibox(data.url);
      } else if (data.type === 'lux-proxy-dom-ready') {
        setOmnibox(data.url);
        setLoading(false);
        setFrameTimedOut(false);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [currentTab, onNavigateTab]);

  const heavyAdvisory = currentTab
    ? classifyTargetLaunchability(currentTab.targetUrl)
    : null;

  const hasCustomInteractiveProxy = Boolean(
    customProxyUrl.trim() && normalizeProxyPrefixUrl(customProxyUrl),
  );

  const activeCloudWorkerNode = cloudNodes.find(
    (n) =>
      n.enabled &&
      (n.kind === 'firebase-proxy' || n.kind === 'worker' || n.kind === 'uv' || n.kind === 'scramjet') &&
      /^https?:\/\//i.test(n.url),
  );

  const hasLiveInteractiveProxy =
    transportStatus.builtinRelayOnline ||
    (proxyEngine === 'custom' && hasCustomInteractiveProxy) ||
    Boolean(activeCloudWorkerNode) ||
    ((proxyEngine === 'scramjet' || proxyEngine === 'ultraviolet') &&
      transportStatus.swControlling &&
      transportStatus.transportReachable);

  const showDirectLaunchAdvisory = Boolean(
    heavyAdvisory && !hasLiveInteractiveProxy && !forceRelayForHeavyApp,
  );

  const effectiveCustomProxy =
    customProxyUrl.trim() || activeCloudWorkerNode?.url || '';

  const directRoute = currentTab
    ? routeThroughProxyEngine(currentTab.targetUrl, {
        engine: proxyEngine,
        customProxyUrl: effectiveCustomProxy,
        swActive: transportStatus.swControlling,
        builtinBackendOnline: transportStatus.builtinRelayOnline,
        preferCustomForInteractive: Boolean(
          heavyAdvisory && !transportStatus.builtinRelayOnline && effectiveCustomProxy && !forceRelayForHeavyApp,
        ),
        useGateway: transportStatus.builtinRelayOnline,
      })
    : { frameUrl: '', routedMode: proxyEngine, usesServiceWorker: false, useRelayFailover: true };

  useEffect(() => {
    if (!currentTab) return;

    if (showDirectLaunchAdvisory) {
      revokeBlob();
      setBlobFrameUrl('');
      setRewrittenHtml('');
      setRelayError(null);
      setAttempts([]);
      setFrameTimedOut(false);
      setLoading(false);
      setRouteHealth('needs-backend');
      setRouteLabel('Proxy Host Recommended');
      return;
    }

    if (!directRoute.useRelayFailover) {
      revokeBlob();
      setBlobFrameUrl('');
      setRewrittenHtml('');
      setRelayError(null);
      setAttempts([]);
      setFrameTimedOut(false);
      setLoading(true);

      if (proxyEngine === 'custom' && !directRoute.frameUrl) {
        setRelayError('No valid Custom Proxy URL configured.');
        setRouteHealth('needs-backend');
        setRouteLabel('Needs Proxy URL');
        setLoading(false);
        return;
      }

      setRouteHealth(directRoute.usesGateway ? 'connected' : 'ready');
      setRouteLabel(
        directRoute.usesGateway
          ? 'Live Gateway · WS Ready'
          : directRoute.usesServiceWorker
            ? `${proxyEngine === 'scramjet' ? 'Scramjet' : 'Ultraviolet'} · Ready`
            : 'Custom Proxy · Ready',
      );
      return;
    }

    let cancelled = false;

    async function loadViaRelayFailover() {
      setLoading(true);
      setRelayError(null);
      setFrameTimedOut(false);
      setAttempts([]);
      setRouteHealth('testing');
      setRouteLabel('Routing via relay...');
      revokeBlob();
      setBlobFrameUrl('');
      setRewrittenHtml('');

      const result = await fetchProxiedPageHtml(
        currentTab.targetUrl,
        corsRelayUrl,
        DEFAULT_RELAY_TIMEOUT_MS,
        {
          includeBuiltinBackend: transportStatus.builtinRelayOnline,
          cloudNodes,
        },
      );
      if (cancelled) return;

      setAttempts(result.attempts);

      if (!result.ok) {
        setRelayError(result.error ?? 'Relays timed out or blocked this site.');
        setRouteHealth('needs-backend');
        setRouteLabel('Blocked / Needs Backend');
        setLoading(false);
        return;
      }

      const blob = new Blob([result.html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;
      setRewrittenHtml(result.html);
      setBlobFrameUrl(url);
      setRouteHealth(result.speedState);
      setRouteLabel(
        `${formatHealthStateLabel(result.speedState)} · ${result.via} (${result.latencyMs}ms)`,
      );
      setLoading(false);
    }

    loadViaRelayFailover();

    return () => {
      cancelled = true;
      revokeBlob();
    };
  }, [
    currentTab?.id,
    currentTab?.targetUrl,
    proxyEngine,
    corsRelayUrl,
    customProxyUrl,
    cloudNodes,
    transportStatus.builtinRelayOnline,
    directRoute.useRelayFailover,
    directRoute.usesServiceWorker,
    directRoute.usesGateway,
    directRoute.frameUrl,
    showDirectLaunchAdvisory,
    reloadNonce,
    revokeBlob,
  ]);

  // Never keep heavy streaming SPAs (Discord, Spotify, etc.) obscured while booting
  useEffect(() => {
    if (!directRoute.usesGateway || !loading || relayError) return;
    const revealTimer = window.setTimeout(() => {
      setLoading(false);
    }, GATEWAY_AUTO_REVEAL_MS);
    return () => window.clearTimeout(revealTimer);
  }, [directRoute.usesGateway, loading, relayError, currentTab?.targetUrl, reloadNonce]);

  useEffect(() => {
    if (
      directRoute.useRelayFailover ||
      directRoute.usesGateway ||
      showDirectLaunchAdvisory ||
      !loading ||
      relayError
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setFrameTimedOut(true);
      setLoading(false);
      setRouteHealth('needs-backend');
      setRouteLabel('Blocked / Timed Out');
    }, FRAME_LOAD_WATCHDOG_MS);
    return () => window.clearTimeout(timer);
  }, [
    directRoute.useRelayFailover,
    directRoute.usesGateway,
    showDirectLaunchAdvisory,
    loading,
    relayError,
    currentTab?.targetUrl,
    reloadNonce,
  ]);

  if (!currentTab) return null;

  const activeIframeSrc = directRoute.useRelayFailover
    ? blobFrameUrl
    : directRoute.frameUrl;

  const proxiedExternalLaunchUrl = effectiveCustomProxy
    ? resolveCustomProxyUrl(currentTab.targetUrl, effectiveCustomProxy)
    : directRoute.frameUrl || '';

  const activeCloakLabel =
    CLOAK_ITEMS.find((c) => c.id === tabCloak)?.label ?? 'Lux Unblocker';

  const handleSubmitOmnibox = (e: React.FormEvent) => {
    e.preventDefault();
    const resolved = buildTargetUrl(omnibox, searchEngine);
    if (!resolved) return;
    onNavigateTab(currentTab.id, resolved.targetUrl, resolved.displayTitle);
  };

  const handleOpenAboutBlank = () => {
    const title = TAB_CLOAK_TITLES[tabCloak] ?? 'My Drive - Google Drive';
    const ok = rewrittenHtml
      ? launchHtmlInAboutBlank(rewrittenHtml, title)
      : launchInAboutBlank(proxiedExternalLaunchUrl || currentTab.targetUrl, title);

    if (!ok) {
      setCloakNotice('Popup blocked by browser — allow popups for about:blank.');
      window.setTimeout(() => setCloakNotice(null), 4000);
    }
  };

  const handleConnectInlineProxy = (e: React.FormEvent) => {
    e.preventDefault();
    setInlineProxyError('');
    const normalized = normalizeProxyPrefixUrl(inlineProxyInput);
    if (!normalized) {
      setInlineProxyError('Enter a valid https:// proxy endpoint URL.');
      return;
    }
    onConfigureCustomProxy(inlineProxyInput.trim());
    setReloadNonce((n) => n + 1);
  };

  return (
    <section
      aria-label="Lux Proxy Browser"
      className="lux-enter flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-2.5 flex flex-col"
    >
      <div className="rounded-2xl border border-white/[0.085] bg-[#04040a]/90 backdrop-blur-2xl shadow-[0_32px_90px_-24px_rgba(0,0,0,0.98),0_0_54px_-24px_var(--lux-glow)] flex flex-col flex-1 min-h-[78vh] overflow-hidden">
        {/* Top Tab Strip & Gateway Health */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.075] bg-black/55 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 min-w-0">
            {tabs.map((tab) => {
              const isActive = tab.id === currentTab.id;
              return (
                <div
                  key={tab.id}
                  className={`flex items-center gap-1.5 rounded-xl pl-2.5 pr-1 py-1 text-xs max-w-[200px] shrink-0 border transition-all ${
                    isActive
                      ? 'bg-purple-500/15 border-purple-400/30 text-[#f8faff] shadow-[0_0_20px_-10px_var(--lux-glow)]'
                      : 'bg-transparent border-transparent text-[#8e88aa] hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className="flex items-center gap-1.5 min-w-0 truncate cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span className="truncate font-medium">{tab.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloseTab(tab.id)}
                    aria-label={`Close ${tab.title}`}
                    className="w-5 h-5 rounded-md flex items-center justify-center text-[#9690b2] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={onAddNewTab}
              aria-label="New browser tab"
              className="lux-btn-ghost w-7 h-7 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 bg-black/65 border border-white/[0.075] font-mono-tabular text-[11px] text-[#b4add1]">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${
                  routeHealth === 'connected' || routeHealth === 'fast' || routeHealth === 'ready'
                    ? 'bg-[var(--lux-accent)]'
                    : routeHealth === 'slow'
                      ? 'bg-amber-400'
                      : routeHealth === 'testing'
                        ? 'bg-[#e6e0ff] opacity-75'
                        : 'bg-[#6e688a]'
                }`}
              />
              <span>{routeLabel}</span>
            </span>

            <button
              type="button"
              onClick={onBackHome}
              className="lux-btn-ghost rounded-xl px-3 py-1 text-xs font-medium cursor-pointer shrink-0"
            >
              Exit Browser
            </button>
          </div>
        </div>

        {/* Streamlined Obsidian Omnibox + Segmented Engine Switcher + Custom Cloak Popover */}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-white/[0.075] bg-black/35">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={currentTab.historyIndex <= 0}
              onClick={() => onHistoryStep(currentTab.id, -1)}
              aria-label="Back"
              className="lux-btn-ghost w-8 h-8 rounded-xl flex items-center justify-center disabled:opacity-30 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={currentTab.historyIndex >= currentTab.history.length - 1}
              onClick={() => onHistoryStep(currentTab.id, 1)}
              aria-label="Forward"
              className="lux-btn-ghost w-8 h-8 rounded-xl flex items-center justify-center disabled:opacity-30 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              aria-label="Reload page"
              className="lux-btn-ghost w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <form
            onSubmit={handleSubmitOmnibox}
            className="flex-1 min-w-[210px] h-9 rounded-xl bg-black/60 hover:bg-black/75 border border-white/[0.085] focus-within:border-purple-400/45 focus-within:shadow-[0_0_24px_-10px_var(--lux-glow)] pl-3 pr-1.5 flex items-center gap-2 transition-all"
          >
            <Lock className="w-3.5 h-3.5 text-[var(--lux-accent)] opacity-80 shrink-0" />
            <label htmlFor="proxy-omnibox-input" className="sr-only">
              Proxy address bar
            </label>
            <input
              id="proxy-omnibox-input"
              type="text"
              value={omnibox}
              onChange={(e) => setOmnibox(e.target.value)}
              placeholder="Search the web or enter URL"
              className="w-full bg-transparent text-xs sm:text-[13px] font-mono-tabular text-[#f8faff] placeholder:text-[#787196] focus:outline-none"
            />
            <button
              type="submit"
              className="lux-btn-primary rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer shrink-0"
            >
              Go
            </button>
          </form>

          {/* Segmented Engine Selector (Zero Raw Select Chrome) */}
          <div
            role="group"
            aria-label="Active Proxy Engine"
            className="hidden lg:flex items-center p-0.5 rounded-xl bg-black/60 border border-white/[0.085] gap-0.5 shrink-0"
          >
            {ENGINE_PILLS.map((eng) => {
              const active = proxyEngine === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeEngine(eng.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-all whitespace-nowrap ${
                    active
                      ? 'bg-purple-500/22 text-white border border-purple-400/35'
                      : 'text-[#9690b2] hover:text-white border border-transparent'
                  }`}
                >
                  {eng.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Custom Tab Cloak Popover */}
            <div ref={cloakMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={cloakMenuOpen}
                aria-haspopup="menu"
                onClick={() => setCloakMenuOpen((v) => !v)}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                <span className="truncate max-w-[110px]">Cloak: {activeCloakLabel.split(' ')[0]}</span>
                <ChevronDown className="w-3 h-3 opacity-75" />
              </button>

              {cloakMenuOpen && (
                <div
                  role="menu"
                  aria-label="Tab Cloak Preset"
                  className="lux-command-dropdown absolute right-0 top-[calc(100%+6px)] z-40 w-44 rounded-xl p-1 flex flex-col gap-0.5"
                >
                  {CLOAK_ITEMS.map((item) => {
                    const active = tabCloak === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          onChangeTabCloak(item.id);
                          setCloakMenuOpen(false);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer transition-colors ${
                          active
                            ? 'bg-purple-500/20 text-white font-semibold'
                            : 'text-[#b4add1] hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {aboutBlankEnabled && (
              <button
                type="button"
                onClick={handleOpenAboutBlank}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">about:blank</span>
              </button>
            )}

            <a
              href={proxiedExternalLaunchUrl || currentTab.targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {proxiedExternalLaunchUrl ? 'Proxied Tab' : 'New Tab'}
              </span>
            </a>
          </div>
        </div>

        {/* Sleek 2px Purple Accent Progress Bar */}
        <div className="h-[2px] w-full bg-white/[0.03] overflow-hidden shrink-0">
          <div
            style={{ backgroundColor: 'var(--lux-accent)' }}
            className={`h-full transition-all duration-300 ${
              loading ? 'w-3/4 opacity-95' : 'w-full opacity-0'
            }`}
          />
        </div>

        {cloakNotice && (
          <div className="px-4 py-2 border-b border-white/[0.08] bg-black/55">
            <p role="status" className="text-xs text-[#c7c0e6]">
              {cloakNotice}
            </p>
          </div>
        )}

        {/* Non-Blocking Live Proxy Viewport */}
        <div className="relative flex-1 min-h-[500px] bg-black/80">
          {showDirectLaunchAdvisory && heavyAdvisory ? (
            <div className="flex flex-col items-center justify-center p-5 sm:p-8 min-h-[500px]">
              <div className="lux-card w-full max-w-[600px] rounded-2xl p-6 flex flex-col gap-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-black/55 border border-white/[0.1] flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5 lux-accent-text" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-semibold text-[#f8faff]">
                      {heavyAdvisory.appName} needs a live proxy endpoint
                    </h3>
                    <p className="text-xs text-[#9690b2] leading-relaxed">
                      {heavyAdvisory.reason} Connect a live proxy URL below or launch instantly in a new window.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {aboutBlankEnabled && (
                    <button
                      type="button"
                      onClick={handleOpenAboutBlank}
                      className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Open in about:blank</span>
                    </button>
                  )}
                  <a
                    href={proxiedExternalLaunchUrl || currentTab.targetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>New Tab</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setForceRelayForHeavyApp(true)}
                    className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Try Relay Frame</span>
                  </button>
                </div>

                <form
                  onSubmit={handleConnectInlineProxy}
                  className="rounded-xl p-4 bg-black/45 border border-white/[0.08] flex flex-col gap-3"
                >
                  <label
                    htmlFor="inline-proxy-connect"
                    className="text-xs font-medium text-[#f8faff]"
                  >
                    Connect Live Proxy URL
                  </label>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="inline-proxy-connect"
                      type="text"
                      value={inlineProxyInput}
                      onChange={(e) => {
                        setInlineProxyInput(e.target.value);
                        setInlineProxyError('');
                      }}
                      placeholder="https://proxy.example.com/?url={url}"
                      className="flex-1 rounded-xl px-3.5 py-2.5 bg-black/60 border border-white/[0.085] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#787196] focus:outline-none focus:border-purple-400/45"
                    />
                    <button
                      type="submit"
                      className="lux-btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Connect &amp; Launch
                    </button>
                  </div>

                  {inlineProxyError && (
                    <p role="alert" className="text-xs text-red-400">
                      {inlineProxyError}
                    </p>
                  )}
                </form>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1.5 text-xs text-[#9690b2] hover:text-[#f8faff] transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Open Proxy Settings</span>
                  </button>
                </div>
              </div>
            </div>
          ) : relayError || frameTimedOut ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4">
              <AlertCircle className="w-7 h-7 text-[#b4add1]" />
              <div className="flex flex-col gap-1 max-w-lg">
                <p className="text-sm font-semibold text-[#f8faff]">
                  {frameTimedOut
                    ? `Transport timed out loading ${currentTab.title}`
                    : `Unable to frame ${currentTab.title} via relay`}
                </p>
                <p className="text-xs text-[#9690b2] font-mono-tabular">
                  {relayError || 'Configured endpoint did not respond within timeout window.'}
                </p>
              </div>

              {attempts.length > 0 && (
                <div className="lux-card rounded-xl p-3 w-full max-w-md text-left flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[#b4add1]">
                    Endpoint Failover Log
                  </span>
                  {attempts.map((a, idx) => (
                    <div
                      key={`${a.label}-${idx}`}
                      className="flex items-center justify-between text-[11px] font-mono-tabular text-[#9690b2]"
                    >
                      <span className="truncate">{a.label}</span>
                      <span className="shrink-0 ml-2">
                        {a.reason || (a.status ? `HTTP ${a.status}` : 'Failed')} ({a.latencyMs}ms)
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                {aboutBlankEnabled && (
                  <button
                    type="button"
                    onClick={handleOpenAboutBlank}
                    className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Open in about:blank</span>
                  </button>
                )}
                <a
                  href={proxiedExternalLaunchUrl || currentTab.targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>New Tab</span>
                </a>
                {proxyEngine !== 'cors-rewriter' && (
                  <button
                    type="button"
                    onClick={() => onChangeEngine('cors-rewriter')}
                    className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Failover to Auto Relay</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configure Proxy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="lux-btn-ghost rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : activeIframeSrc ? (
            <>
              <iframe
                key={`${currentTab.id}-${activeIframeSrc}-${reloadNonce}`}
                src={activeIframeSrc}
                title={currentTab.title}
                onLoad={(ev) => {
                  setLoading(false);
                  try {
                    const loc = ev.currentTarget.contentWindow?.location;
                    if (loc && loc.pathname.startsWith('/gw/')) {
                      const decoded = decodeGatewayPath(loc.pathname + loc.search + loc.hash);
                      if (decoded) setOmnibox(decoded);
                    }
                  } catch {
                    // cross-origin custom proxy iframe
                  }
                }}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media; gamepad; microphone; camera; clipboard-read; clipboard-write"
                allowFullScreen
                referrerPolicy="same-origin"
                className="absolute inset-0 w-full h-full border-0 block bg-transparent"
              />
              {loading && (
                <div className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 bg-[#070610]/85 border border-purple-400/25 backdrop-blur-xl shadow-lg">
                  <div className="w-3 h-3 rounded-full border-2 border-white/20 border-t-[var(--lux-accent)] animate-spin" />
                  <span className="text-[11px] font-mono-tabular text-[#dcd6fa]">
                    Loading {currentTab.title}...
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xs font-mono-tabular text-[#9690b2]">
                Routing {currentTab.title}...
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
