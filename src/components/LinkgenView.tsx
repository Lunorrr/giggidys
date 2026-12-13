import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  CLOAK_TEMPLATES,
  DEFAULT_ENTRY_PATH,
  DEFAULT_GITHUB_REPO,
  buildAboutBlankBookmarklet,
  buildDataLauncherUrl,
  buildStandaloneLauncherHtml,
  generateGoogleMacroLinksBatch,
  generateGoogleMacroScriptCode,
  type CloakPresetKey,
} from '../utils/linkGenerator';

type LinkgenPanelMode = 'live' | 'cdn' | 'macro';

interface MintedLiveLinkItem {
  routePrefix?: string;
  routePath?: string;
  slug: string;
  targetMode: 'portal' | 'site';
  targetUrl: string;
  cloakPreset: CloakPresetKey;
  cloakTitle: string;
  faviconUrl: string;
  createdAt: string;
  url: string;
  shareUrl: string;
  directGatewayUrl: string;
  status: number;
  ok: boolean;
}

interface ScannedCdnItem {
  id: string;
  mirror: string;
  ref: string;
  path: string;
  url: string;
  purgeUrl: string;
  ok: boolean;
  status: number;
  contentType: string;
  latencyMs: number;
}

interface VerifiedUrlResult {
  url: string;
  ok: boolean;
  status: number;
  latencyMs: number;
  contentType?: string;
  error?: string;
}

const LIVE_COUNT_PRESETS = [1, 5, 10, 20] as const;

const QUICK_TARGET_PRESETS = [
  { id: 'portal', label: 'Full Lux Portal', targetType: 'portal' as const, url: '' },
  { id: 'discord', label: 'Discord', targetType: 'site' as const, url: 'https://discord.com/app' },
  { id: 'youtube', label: 'YouTube', targetType: 'site' as const, url: 'https://www.youtube.com' },
  { id: 'tiktok', label: 'TikTok', targetType: 'site' as const, url: 'https://www.tiktok.com' },
  { id: 'google', label: 'Google', targetType: 'site' as const, url: 'https://www.google.com' },
] as const;

export function LinkgenView() {
  const [panelMode, setPanelMode] = useState<LinkgenPanelMode>('live');

  // Panel 1: Instant Live Minted Links
  const [targetType, setTargetType] = useState<'portal' | 'site'>('portal');
  const [siteTargetUrl, setSiteTargetUrl] = useState('https://discord.com/app');
  const [cloakPreset, setCloakPreset] = useState<CloakPresetKey>('drive');
  const [mintCount, setMintCount] = useState<number>(5);
  const [minting, setMinting] = useState(false);
  const [mintError, setMintError] = useState<string | null>(null);
  const [mintedLinks, setMintedLinks] = useState<MintedLiveLinkItem[]>([]);
  const [appUrl, setAppUrl] = useState<string | null>(null);
  const [publicShareUrl, setPublicShareUrl] = useState<string | null>(null);
  const [customDomainsRaw, setCustomDomainsRaw] = useState<string>('');
  const [preferDevOrigin, setPreferDevOrigin] = useState(false);

  // Panel 2: Real GitHub + jsDelivr Live Scanner
  const [repoInput, setRepoInput] = useState(DEFAULT_GITHUB_REPO);
  const [branchRef, setBranchRef] = useState('main');
  const [entryPath, setEntryPath] = useState(DEFAULT_ENTRY_PATH);
  const [scanningCdn, setScanningCdn] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [discoveredFiles, setDiscoveredFiles] = useState<string[]>([]);
  const [scannedCdnLinks, setScannedCdnLinks] = useState<ScannedCdnItem[]>([]);
  const [cdnHasScanned, setCdnHasScanned] = useState(false);

  // Panel 3: Google Apps Script Macro + Live HTTP Verifier
  const [macroMode, setMacroMode] = useState<'svg-fetch' | 'iframe-embed'>('iframe-embed');
  const [macroCloakTitle, setMacroCloakTitle] = useState('My Drive - Google Drive');
  const [selectedTargetUrl, setSelectedTargetUrl] = useState('');
  const [deploymentIdsRaw, setDeploymentIdsRaw] = useState('');
  const [workspaceDomainsRaw, setWorkspaceDomainsRaw] = useState('');
  const [macroQueryParams, setMacroQueryParams] = useState('');
  const [verifyingMacros, setVerifyingMacros] = useState(false);
  const [macroVerifyMap, setMacroVerifyMap] = useState<Record<string, VerifiedUrlResult>>({});

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadMintedMeta = useCallback(async () => {
    try {
      const res = await fetch('/api/linkgen/meta');
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        reqOrigin?: string;
        appUrl?: string | null;
        publicShareUrl?: string | null;
        links?: MintedLiveLinkItem[];
      };
      setAppUrl(data.appUrl || null);
      const bestPublic = data.publicShareUrl || data.appUrl || '';
      setPublicShareUrl(bestPublic || null);
      setCustomDomainsRaw((prev) => (prev.trim() ? prev : bestPublic));
      if (Array.isArray(data.links)) {
        setMintedLinks(data.links);
      }
    } catch {
      // ignore initial meta errors
    }
  }, []);

  useEffect(() => {
    void loadMintedMeta();
  }, [loadMintedMeta]);

  const handleScanCdn = useCallback(
    async (overridePath?: string) => {
      setScanningCdn(true);
      setScanError(null);
      try {
        const res = await fetch('/api/linkgen/scan-cdn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ownerRepo: repoInput,
            ref: branchRef,
            entryPath: overridePath ?? entryPath,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          discoveredFiles?: string[];
          results?: ScannedCdnItem[];
        };
        if (!res.ok || !data.ok) {
          setScanError(data.error || 'Could not scan repository.');
          setScannedCdnLinks([]);
        } else {
          setDiscoveredFiles(data.discoveredFiles || []);
          setScannedCdnLinks(data.results || []);
          setCdnHasScanned(true);
        }
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'CDN verification failed');
      } finally {
        setScanningCdn(false);
      }
    },
    [repoInput, branchRef, entryPath],
  );

  useEffect(() => {
    if (panelMode === 'cdn' && !cdnHasScanned && !scanningCdn) {
      void handleScanCdn();
    }
  }, [panelMode, cdnHasScanned, scanningCdn, handleScanCdn]);

  const parsedCustomDomains = useMemo(
    () =>
      customDomainsRaw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [customDomainsRaw],
  );

  const handleMintLiveLinks = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setMinting(true);
    setMintError(null);
    try {
      const res = await fetch('/api/linkgen/mint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetUrl: targetType === 'site' ? siteTargetUrl : '',
          cloakPreset,
          cloakTitle: CLOAK_TEMPLATES[cloakPreset].title,
          count: mintCount,
          customDomains: parsedCustomDomains,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        links?: MintedLiveLinkItem[];
      };
      if (!res.ok || !data.ok) {
        setMintError(data.error || 'Could not generate links.');
      } else if (Array.isArray(data.links)) {
        setMintedLinks(data.links);
      }
    } catch (err) {
      setMintError(err instanceof Error ? err.message : 'Failed to mint live links');
    } finally {
      setMinting(false);
    }
  };

  const handleDeleteMintedLink = async (slug: string) => {
    try {
      await fetch(`/api/linkgen/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      if (slug === '__all__') {
        setMintedLinks([]);
      } else {
        setMintedLinks((prev) => prev.filter((item) => item.slug !== slug));
      }
    } catch {
      // ignore
    }
  };

  const getDisplayUrl = (item: MintedLiveLinkItem): string => {
    if (preferDevOrigin && appUrl && item.routePath) {
      return `${appUrl}${item.routePath}`;
    }
    return item.url || item.shareUrl;
  };

  const firstLiveCdnUrl = scannedCdnLinks.find((l) => l.ok)?.url || '';
  const firstLiveHostedUrl = mintedLinks[0]?.url || (typeof window !== 'undefined' ? window.location.origin : '');

  const effectiveMacroTarget =
    selectedTargetUrl.trim() ||
    firstLiveCdnUrl ||
    firstLiveHostedUrl ||
    `https://cdn.jsdelivr.net/gh/${DEFAULT_GITHUB_REPO}@main/${DEFAULT_ENTRY_PATH}`;

  const macroScriptCode = useMemo(
    () =>
      generateGoogleMacroScriptCode({
        targetUrl: effectiveMacroTarget,
        cloakTitle: macroCloakTitle,
        mode: macroMode,
      }),
    [effectiveMacroTarget, macroCloakTitle, macroMode],
  );

  const macroBatch = useMemo(
    () =>
      generateGoogleMacroLinksBatch({
        deploymentIdsRaw,
        workspaceDomainsRaw,
        queryParams: macroQueryParams,
      }),
    [deploymentIdsRaw, workspaceDomainsRaw, macroQueryParams],
  );

  const handleVerifyMacrosLive = async () => {
    const urlsToCheck = macroBatch.links.map((l) => l.url);
    if (urlsToCheck.length === 0) return;
    setVerifyingMacros(true);
    try {
      const res = await fetch('/api/linkgen/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: urlsToCheck }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        results?: VerifiedUrlResult[];
      };
      if (data.ok && Array.isArray(data.results)) {
        const nextMap: Record<string, VerifiedUrlResult> = {};
        for (const r of data.results) {
          nextMap[r.url] = r;
        }
        setMacroVerifyMap(nextMap);
      }
    } catch {
      // ignore network failure
    } finally {
      setVerifyingMacros(false);
    }
  };

  const bookmarkletCode = useMemo(
    () => buildAboutBlankBookmarklet(effectiveMacroTarget, macroCloakTitle),
    [effectiveMacroTarget, macroCloakTitle],
  );

  const dataLauncherUrl = useMemo(
    () =>
      buildDataLauncherUrl({
        iframeSrc:
          mintedLinks[0]?.url ||
          (typeof window !== 'undefined' ? `${window.location.origin}/` : '/'),
        cloakTitle: CLOAK_TEMPLATES[cloakPreset].title,
        faviconUrl: CLOAK_TEMPLATES[cloakPreset].faviconUrl,
      }),
    [mintedLinks, cloakPreset],
  );

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const downloadTextFile = (filename: string, contents: string) => {
    const blob = new Blob([contents], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const liveCdnCount = scannedCdnLinks.filter((c) => c.ok).length;

  return (
    <section
      aria-label="Lux Linkgen Studio"
      className="lux-enter flex-1 w-full max-w-[1180px] mx-auto px-5 md:px-8 py-8 flex flex-col gap-6"
    >
      {/* Header & Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Link2 className="w-5 h-5 lux-accent-text" />
            <h2 className="text-2xl font-semibold tracking-tight text-[#f8faff]">
              Linkgen Studio
            </h2>
          </div>
          <p className="text-xs text-[#938eb0] mt-1">
            Mint live hosted cloaked links right now, scan real verified jsDelivr CDN mirrors, and test Google Apps Script links.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Link generator modes"
          className="inline-flex items-center p-1 rounded-xl bg-black/70 border border-white/[0.09] backdrop-blur-xl gap-1 self-start"
        >
          {(
            [
              { id: 'live', label: 'Live Links (Instant)' },
              { id: 'cdn', label: 'jsDelivr Live Scan' },
              { id: 'macro', label: 'Google Macro & Verify' },
            ] as const
          ).map((tab) => {
            const active = panelMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPanelMode(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-all whitespace-nowrap ${
                  active
                    ? 'lux-btn-primary font-semibold'
                    : 'text-[#9e98ba] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* PANEL 1: REAL INSTANT HOSTED LINKS */}
      {panelMode === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Minting Controls */}
          <form
            onSubmit={handleMintLiveLinks}
            className="lg:col-span-4 lux-card rounded-2xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 lux-accent-text" />
              <h3 className="text-sm font-semibold text-[#f8faff]">
                Generate Live Working Links
              </h3>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-[#c8c2e2]">
                Destination Inside Cloak
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TARGET_PRESETS.map((preset) => {
                  const selected =
                    preset.targetType === 'portal'
                      ? targetType === 'portal'
                      : targetType === 'site' && siteTargetUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setTargetType(preset.targetType);
                        if (preset.url) setSiteTargetUrl(preset.url);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-all border ${
                        selected
                          ? 'lux-btn-primary border-transparent font-semibold'
                          : 'bg-black/55 border-white/[0.08] text-[#b4add1] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {targetType === 'site' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="linkgen-target-site"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Target Site URL (Proxied Automatically)
                </label>
                <input
                  id="linkgen-target-site"
                  type="text"
                  value={siteTargetUrl}
                  onChange={(e) => setSiteTargetUrl(e.target.value)}
                  placeholder="https://discord.com/app"
                  className="w-full rounded-xl px-3.5 py-2.5 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#6f698c] focus:outline-none focus:border-purple-400/45"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#c8c2e2]">
                Disguise / Tab Cloak
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.values(CLOAK_TEMPLATES) as Array<(typeof CLOAK_TEMPLATES)[CloakPresetKey]>).map(
                  (tpl) => {
                    const active = cloakPreset === tpl.key;
                    return (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => setCloakPreset(tpl.key)}
                        className={`rounded-xl px-2.5 py-2 text-left text-xs cursor-pointer transition-all border ${
                          active
                            ? 'bg-purple-500/20 border-purple-400/45 text-white font-semibold'
                            : 'bg-black/50 border-white/[0.07] text-[#a59fc2] hover:text-white'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1 border-t border-white/[0.07]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#c8c2e2]">Links to Mint</span>
                <span className="font-mono-tabular text-[#938eb0]">{mintCount} links</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/[0.08]">
                {LIVE_COUNT_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMintCount(n)}
                    className={`rounded-lg py-1.5 text-xs font-mono-tabular cursor-pointer transition-all ${
                      mintCount === n
                        ? 'lux-btn-primary font-semibold'
                        : 'text-[#938eb0] hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="linkgen-public-domains"
                className="text-xs font-medium text-[#c8c2e2]"
              >
                Public Host Domains (1 per line — add mirrors if you have extra hosts)
              </label>
              <textarea
                id="linkgen-public-domains"
                rows={2}
                value={customDomainsRaw}
                onChange={(e) => setCustomDomainsRaw(e.target.value)}
                placeholder="https://your-public-site.run.app"
                className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-[11px] font-mono-tabular text-[#f8faff] placeholder:text-[#6f698c] focus:outline-none focus:border-purple-400/45 resize-y"
              />
            </div>

            {mintError && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                {mintError}
              </p>
            )}

            <button
              type="submit"
              disabled={minting}
              className="lux-btn-primary w-full rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {minting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{minting ? 'Minting Live Links...' : `Generate ${mintCount} Live Link${mintCount > 1 ? 's' : ''}`}</span>
            </button>

            <div className="pt-2 border-t border-white/[0.07] flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] text-[#8d87aa]">
                <span>Instant serverless data: URL</span>
                <button
                  type="button"
                  onClick={() => void copyText('copy-data-url', dataLauncherUrl)}
                  className="text-purple-300 hover:text-white cursor-pointer font-medium"
                >
                  {copiedId === 'copy-data-url' ? 'Copied!' : 'Copy data: URL'}
                </button>
              </div>
            </div>
          </form>

          {/* Minted Live Links Output */}
          <div className="lg:col-span-8 lux-card rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#f8faff]">
                    Your Live Working Links
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-mono-tabular bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                    {mintedLinks.length} active
                  </span>
                </div>
                <p className="text-[11px] text-[#837da1] mt-0.5">
                  Unique disguised routes rotated across your public hosts. Publish your app so public share URLs load for everyone.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {appUrl && publicShareUrl && appUrl !== publicShareUrl && (
                  <button
                    type="button"
                    onClick={() => setPreferDevOrigin((v) => !v)}
                    className="lux-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-medium cursor-pointer"
                  >
                    {preferDevOrigin ? 'Host: Dev Preview' : 'Host: Public Share'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={mintedLinks.length === 0}
                  onClick={() =>
                    void copyText(
                      'copy-all-live',
                      mintedLinks.map(getDisplayUrl).join('\n'),
                    )
                  }
                  className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  {copiedId === 'copy-all-live' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === 'copy-all-live' ? 'Copied All' : 'Copy All'}</span>
                </button>

                {mintedLinks.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear all minted links"
                    onClick={() => void handleDeleteMintedLink('__all__')}
                    className="lux-btn-ghost w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer text-[#938eb0] hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {mintedLinks.length === 0 ? (
              <div className="rounded-xl p-10 border border-white/[0.07] bg-black/50 flex flex-col items-center justify-center text-center gap-3">
                <ShieldCheck className="w-6 h-6 text-[#938eb0]" />
                <p className="text-xs text-[#c8c2e2] max-w-md">
                  Click <strong className="text-white">Generate {mintCount} Live Links</strong> on the left to create real cloaked links ready to open, share, or embed.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[500px] overflow-y-auto pr-1">
                {mintedLinks.map((item) => {
                  const displayUrl = getDisplayUrl(item);
                  return (
                    <div
                      key={item.slug}
                      className="rounded-xl px-3 py-2.5 bg-black/55 hover:bg-white/[0.045] border border-white/[0.07] flex flex-wrap items-center justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-mono-tabular bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 shrink-0">
                          200 LIVE
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-mono-tabular text-xs text-[#ece8ff] truncate select-all">
                            {displayUrl}
                          </div>
                          <div className="text-[10.5px] text-[#827ba0] truncate">
                            {item.cloakTitle} · {item.targetMode === 'portal' ? 'Full Lux Portal' : item.targetUrl}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={displayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lux-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTargetUrl(displayUrl);
                            setMacroCloakTitle(item.cloakTitle);
                            setPanelMode('macro');
                          }}
                          className="lux-btn-ghost rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          Macro
                        </button>
                        <button
                          type="button"
                          aria-label={`Copy ${displayUrl}`}
                          onClick={() => void copyText(item.slug, displayUrl)}
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                        >
                          {copiedId === item.slug ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.slug}`}
                          onClick={() => void handleDeleteMintedLink(item.slug)}
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer text-[#827ba0] hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 2: REAL VERIFIED JSDELIVR CDN SCANNER */}
      {panelMode === 'cdn' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Scanner Controls */}
          <div className="lg:col-span-4 lux-card rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 lux-accent-text" />
                <h3 className="text-sm font-semibold text-[#f8faff]">
                  GitHub Repo Probe
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRepoInput(DEFAULT_GITHUB_REPO);
                  setBranchRef('main');
                  setEntryPath(DEFAULT_ENTRY_PATH);
                  void handleScanCdn(DEFAULT_ENTRY_PATH);
                }}
                className="text-[11px] text-[#8e88ac] hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="linkgen-repo-input"
                className="text-xs font-medium text-[#c8c2e2]"
              >
                GitHub Repo or URL
              </label>
              <input
                id="linkgen-repo-input"
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/..."
                className="w-full rounded-xl px-3.5 py-2.5 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#6f698c] focus:outline-none focus:border-purple-400/45"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="linkgen-ref-input"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Branch / Tag
                </label>
                <input
                  id="linkgen-ref-input"
                  type="text"
                  value={branchRef}
                  onChange={(e) => setBranchRef(e.target.value)}
                  placeholder="main"
                  className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] focus:outline-none focus:border-purple-400/45"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="linkgen-path-input"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Target File
                </label>
                <input
                  id="linkgen-path-input"
                  type="text"
                  value={entryPath}
                  onChange={(e) => setEntryPath(e.target.value)}
                  placeholder="public/luxv2.svg"
                  className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] focus:outline-none focus:border-purple-400/45"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={scanningCdn}
              onClick={() => void handleScanCdn()}
              className="lux-btn-primary w-full rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {scanningCdn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{scanningCdn ? 'Scanning Mirrors Live...' : 'Scan & Verify Live CDN'}</span>
            </button>

            {discoveredFiles.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-white/[0.07]">
                <span className="text-[11px] font-medium text-[#938eb0]">
                  Real files found in repo (click to probe):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {discoveredFiles.slice(0, 8).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        setEntryPath(f);
                        void handleScanCdn(f);
                      }}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-mono-tabular cursor-pointer border transition-all ${
                        entryPath === f
                          ? 'bg-purple-500/20 border-purple-400/45 text-white'
                          : 'bg-black/55 border-white/[0.08] text-[#9e98ba] hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Verified Live CDN Links Output */}
          <div className="lg:col-span-8 lux-card rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#f8faff]">
                  HTTP-Verified jsDelivr Mirrors
                  <span className="ml-2 font-mono-tabular text-xs font-normal text-emerald-300">
                    ({liveCdnCount} verified 200 OK)
                  </span>
                </h3>
                <p className="text-[11px] text-[#837da1] mt-0.5">
                  Probed live against GitHub + all 5 jsDelivr edge networks. Broken 404 paths are clearly flagged.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={liveCdnCount === 0}
                  onClick={() =>
                    void copyText(
                      'copy-all-live-cdn',
                      scannedCdnLinks
                        .filter((l) => l.ok)
                        .map((l) => l.url)
                        .join('\n'),
                    )
                  }
                  className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  {copiedId === 'copy-all-live-cdn' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === 'copy-all-live-cdn' ? 'Copied Live URLs' : 'Copy All Live'}</span>
                </button>
              </div>
            </div>

            {scanError ? (
              <div className="rounded-xl p-6 border border-rose-500/20 bg-rose-500/10 text-xs text-rose-300">
                {scanError}
              </div>
            ) : scanningCdn && scannedCdnLinks.length === 0 ? (
              <div className="rounded-xl p-10 border border-white/[0.07] bg-black/50 flex items-center justify-center gap-2.5 text-xs text-[#b4add1]">
                <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                <span>Checking GitHub tree and probing jsDelivr mirrors...</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[500px] overflow-y-auto pr-1">
                {scannedCdnLinks.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 transition-colors ${
                      item.ok
                        ? 'bg-black/55 hover:bg-white/[0.045] border-white/[0.08]'
                        : 'bg-black/35 border-white/[0.04] opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono-tabular border shrink-0 ${
                          item.ok
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/25'
                        }`}
                      >
                        {item.ok ? `200 · ${item.latencyMs}ms` : `${item.status || 'ERR'}`}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#ece8ff] truncate select-all">
                        {item.url}
                      </span>
                    </div>

                    {item.ok && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lux-btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTargetUrl(item.url);
                            setPanelMode('macro');
                          }}
                          className="lux-btn-ghost rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          Use in Macro
                        </button>
                        <button
                          type="button"
                          aria-label={`Copy ${item.url}`}
                          onClick={() => void copyText(item.id, item.url)}
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 3: GOOGLE APPS SCRIPT MACRO + LIVE VERIFIER & STANDALONE HTML */}
      {panelMode === 'macro' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Code.gs Builder */}
          <div className="lg:col-span-6 lux-card rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 lux-accent-text" />
                <h3 className="text-sm font-semibold text-[#f8faff]">
                  Google Apps Script Macro (Code.gs)
                </h3>
              </div>
              <a
                href="https://script.new"
                target="_blank"
                rel="noopener noreferrer"
                className="lux-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium"
              >
                <span>Open script.new</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="macro-target-url"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Target Verified Link / Portal URL
                </label>
                <input
                  id="macro-target-url"
                  type="text"
                  value={effectiveMacroTarget}
                  onChange={(e) => setSelectedTargetUrl(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] focus:outline-none focus:border-purple-400/45"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="macro-cloak-title"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Cloaked Page Title
                </label>
                <input
                  id="macro-cloak-title"
                  type="text"
                  value={macroCloakTitle}
                  onChange={(e) => setMacroCloakTitle(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-xs text-[#f8faff] focus:outline-none focus:border-purple-400/45"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setMacroMode('iframe-embed')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-all ${
                  macroMode === 'iframe-embed'
                    ? 'lux-btn-primary font-semibold'
                    : 'text-[#938eb0] hover:text-white'
                }`}
              >
                Full-Bleed Frame Embed
              </button>
              <button
                type="button"
                onClick={() => setMacroMode('svg-fetch')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-all ${
                  macroMode === 'svg-fetch'
                    ? 'lux-btn-primary font-semibold'
                    : 'text-[#938eb0] hover:text-white'
                }`}
              >
                SVG CDN Auto-Loader
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-white/[0.09] bg-black/75">
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.07] bg-white/[0.03] text-[11px] font-mono-tabular text-[#9e98ba]">
                <span>Code.gs · XFrameOptionsMode.ALLOWALL</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTextFile('Code.gs', macroScriptCode)}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText('macro-code', macroScriptCode)}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    {copiedId === 'macro-code' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === 'macro-code' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>
              <pre className="p-3.5 overflow-x-auto max-h-[250px] text-[11.5px] font-mono-tabular text-[#e6e0ff] leading-relaxed">
                <code>{macroScriptCode}</code>
              </pre>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const html = buildStandaloneLauncherHtml({
                    iframeSrc: effectiveMacroTarget,
                    cloakTitle: macroCloakTitle,
                    faviconUrl: CLOAK_TEMPLATES[cloakPreset].faviconUrl,
                  });
                  downloadTextFile('lux-launcher.html', html);
                }}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download HTML File</span>
              </button>
              <button
                type="button"
                onClick={() => void copyText('bookmarklet-copy', bookmarkletCode)}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
              >
                {copiedId === 'bookmarklet-copy' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'bookmarklet-copy' ? 'Copied!' : 'Copy Bookmarklet'}</span>
              </button>
            </div>
          </div>

          {/* Expander + Live HTTP Verifier */}
          <div className="lg:col-span-6 lux-card rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 lux-accent-text" />
                <h3 className="text-sm font-semibold text-[#f8faff]">
                  Macro `/exec` Expander &amp; Live Verifier
                </h3>
              </div>
              <span className="font-mono-tabular text-[11px] text-[#938eb0]">
                {macroBatch.links.length} links
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="macro-deploy-ids"
                className="text-xs font-medium text-[#c8c2e2]"
              >
                Paste Deployment IDs or `/exec` URLs (one per line)
              </label>
              <textarea
                id="macro-deploy-ids"
                rows={4}
                value={deploymentIdsRaw}
                onChange={(e) => setDeploymentIdsRaw(e.target.value)}
                placeholder={'Paste AKfycbx... IDs or full https://script.google.com/macros/s/.../exec URLs'}
                className="w-full rounded-xl px-3.5 py-2.5 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#6f698c] focus:outline-none focus:border-purple-400/45 resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="macro-domains-input"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Workspace / School Domains (optional)
                </label>
                <input
                  id="macro-domains-input"
                  type="text"
                  value={workspaceDomainsRaw}
                  onChange={(e) => setWorkspaceDomainsRaw(e.target.value)}
                  placeholder="students.domain.edu"
                  className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#6f698c] focus:outline-none focus:border-purple-400/45"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="macro-query-input"
                  className="text-xs font-medium text-[#c8c2e2]"
                >
                  Query Params (optional)
                </label>
                <input
                  id="macro-query-input"
                  type="text"
                  value={macroQueryParams}
                  onChange={(e) => setMacroQueryParams(e.target.value)}
                  placeholder="v=2"
                  className="w-full rounded-xl px-3 py-2 bg-black/55 border border-white/[0.09] text-xs font-mono-tabular text-[#f8faff] placeholder:text-[#6f698c] focus:outline-none focus:border-purple-400/45"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={macroBatch.links.length === 0 || verifyingMacros}
                onClick={() => void handleVerifyMacrosLive()}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                {verifyingMacros ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{verifyingMacros ? 'Testing Live...' : 'Test Links Live'}</span>
              </button>

              <button
                type="button"
                disabled={macroBatch.links.length === 0}
                onClick={() =>
                  void copyText(
                    'copy-all-macro',
                    macroBatch.links.map((l) => l.url).join('\n'),
                  )
                }
                className="lux-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {copiedId === 'copy-all-macro' ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedId === 'copy-all-macro' ? 'Copied' : 'Copy All'}</span>
              </button>
            </div>

            {macroBatch.links.length > 0 ? (
              <div className="flex flex-col gap-1.5 max-h-[240px] overflow-y-auto pr-1">
                {macroBatch.links.map((m) => {
                  const check = macroVerifyMap[m.url];
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl px-3 py-2 bg-black/55 border border-white/[0.07] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {check && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono-tabular border shrink-0 ${
                              check.ok
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                                : 'bg-rose-500/15 text-rose-300 border-rose-500/25'
                            }`}
                          >
                            {check.ok ? `${check.status} LIVE` : `${check.status || 'ERR'}`}
                          </span>
                        )}
                        <span className="font-mono-tabular text-xs text-[#ece8ff] truncate select-all">
                          {m.url}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <a
                          href={m.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${m.url}`}
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          aria-label={`Copy ${m.url}`}
                          onClick={() => void copyText(m.id, m.url)}
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                        >
                          {copiedId === m.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl p-5 bg-black/45 border border-white/[0.06] text-xs text-[#837da1] text-center">
                Paste deployment IDs from <strong className="text-[#dcd6fa]">script.new</strong> to expand and verify live `/exec` URLs.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
