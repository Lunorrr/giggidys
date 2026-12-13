import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Menu,
  Music2,
  PanelLeft,
  Pause,
  Play,
  RotateCw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useMusicPlayer } from '../utils/musicContext';
import type { PortalTab } from '../utils/portalLogic';
import type { BrowserTabItem } from './ProxyBrowserView';

interface TopBarProps {
  activeTab: PortalTab;
  browserTabs: BrowserTabItem[];
  activeBrowserTabId: string;
  settingsEnabled: boolean;
  aboutBlankEnabled: boolean;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onSelectTab: (tab: PortalTab) => void;
  onSelectBrowserTab: (tabId: string) => void;
  onSubmitOmnibox: (rawInput: string) => void;
  onOpenCloak: () => void;
}

export function TopBar({
  activeTab,
  browserTabs,
  activeBrowserTabId,
  settingsEnabled,
  aboutBlankEnabled,
  onToggleSidebar,
  onOpenMobileMenu,
  onSelectTab,
  onSelectBrowserTab,
  onSubmitOmnibox,
  onOpenCloak,
}: TopBarProps) {
  const {
    activeRelease,
    currentTrack,
    isPlaying,
    togglePlayPause,
    stepTrack,
  } = useMusicPlayer();

  const activeBrowserTab = browserTabs.find((t) => t.id === activeBrowserTabId);
  const computedDisplayUrl =
    activeTab === 'browser' && activeBrowserTab
      ? activeBrowserTab.targetUrl
      : activeTab === 'home'
        ? ''
        : `lux://${activeTab}`;

  const [omniboxValue, setOmniboxValue] = useState(computedDisplayUrl);
  const [omniboxFocused, setOmniboxFocused] = useState(false);

  useEffect(() => {
    if (!omniboxFocused) {
      setOmniboxValue(computedDisplayUrl);
    }
  }, [computedDisplayUrl, omniboxFocused]);

  const handleOmniboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = omniboxValue.trim();
    if (!clean) return;
    setOmniboxFocused(false);
    onSubmitOmnibox(clean);
  };

  return (
    <header className="sticky top-0 z-20 lux-header-glass select-none">
      <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 h-12">
        {/* Left Navigation Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={onOpenMobileMenu}
            className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[#9690b2] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
            onClick={onToggleSidebar}
            className="hidden md:flex w-7 h-7 rounded-lg items-center justify-center text-[#9690b2] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Return Home"
            title="Home"
            onClick={() => onSelectTab('home')}
            className="hidden sm:flex w-7 h-7 rounded-lg items-center justify-center text-[#9690b2] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Forward"
            title="Forward"
            onClick={() => {
              if (browserTabs.length > 0 && activeBrowserTabId) {
                onSelectBrowserTab(activeBrowserTabId);
              }
            }}
            className="hidden sm:flex w-7 h-7 rounded-lg items-center justify-center text-[#787196] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Reload view"
            title="Reload"
            onClick={() => onSelectTab(activeTab)}
            className="hidden sm:flex w-7 h-7 rounded-lg items-center justify-center text-[#9690b2] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {aboutBlankEnabled && (
            <button
              type="button"
              aria-label="Open about:blank cloak"
              title="about:blank Cloak"
              onClick={onOpenCloak}
              className="hidden lg:flex w-7 h-7 rounded-lg items-center justify-center text-[#9690b2] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Centered Frosted Glass Omnibox */}
        <form
          onSubmit={handleOmniboxSubmit}
          className="flex-1 max-w-[540px] min-w-0 h-8 rounded-xl bg-white/[0.045] hover:bg-white/[0.065] border border-white/[0.085] focus-within:border-purple-400/40 px-3 flex items-center gap-2 transition-all backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        >
          <Search className="w-3.5 h-3.5 text-[#8882a6] shrink-0" />
          <label htmlFor="lux-omnibox-input" className="sr-only">
            Browser OS Address Bar
          </label>
          <input
            id="lux-omnibox-input"
            type="text"
            value={omniboxValue}
            onFocus={(e) => {
              setOmniboxFocused(true);
              e.currentTarget.select();
            }}
            onBlur={() => setOmniboxFocused(false)}
            onChange={(e) => setOmniboxValue(e.target.value)}
            placeholder="Search or enter website name"
            className="w-full bg-transparent text-xs text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none truncate"
          />
        </form>

        {/* Right Controls: Compact Music Mini-Player & Quick Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] px-2.5 h-8 max-w-[235px] backdrop-blur-xl">
            <button
              type="button"
              onClick={() => onSelectTab('music')}
              className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer group"
              title={
                currentTrack
                  ? `${currentTrack.title} — Open Music Studio`
                  : 'Open Music Studio'
              }
            >
              <Music2
                className={`w-3 h-3 shrink-0 ${
                  isPlaying
                    ? 'text-[var(--lux-accent)]'
                    : 'text-[#928cb0] group-hover:text-white'
                }`}
              />
              <span className="text-[11px] text-[#c7c0e6] group-hover:text-white truncate">
                {currentTrack
                  ? `${currentTrack.title}${activeRelease?.artist ? ` · ${activeRelease.artist}` : ''}`
                  : 'Music'}
              </span>
            </button>

            <div className="flex items-center gap-0.5 pl-1 border-l border-white/[0.08] shrink-0">
              <button
                type="button"
                aria-label="Previous track"
                onClick={() => {
                  if (currentTrack) stepTrack(-1);
                  else onSelectTab('music');
                }}
                className="w-5 h-5 rounded flex items-center justify-center text-[#928cb0] hover:text-white cursor-pointer"
              >
                <SkipBack className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                onClick={() => {
                  if (currentTrack) togglePlayPause();
                  else onSelectTab('music');
                }}
                className="w-5 h-5 rounded flex items-center justify-center text-[#f8faff] hover:text-[var(--lux-accent)] cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-2.5 h-2.5 fill-current" />
                ) : (
                  <Play className="w-2.5 h-2.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                aria-label="Next track"
                onClick={() => {
                  if (currentTrack) stepTrack(1);
                  else onSelectTab('music');
                }}
                className="w-5 h-5 rounded flex items-center justify-center text-[#928cb0] hover:text-white cursor-pointer"
              >
                <SkipForward className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>

          {settingsEnabled && (
            <button
              type="button"
              aria-label="Settings"
              title="Settings"
              onClick={() => onSelectTab('settings')}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-purple-500/20 text-white border border-purple-400/30'
                  : 'text-[#9690b2] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
