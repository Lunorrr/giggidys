import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { AiAssistantView } from './components/AiAssistantView';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { AppsView } from './components/AppsView';
import { ChatroomView } from './components/ChatroomView';
import { CommandPalette } from './components/CommandPalette';
import { FooterBar } from './components/FooterBar';
import { GamePlayerView } from './components/GamePlayerView';
import { GamesView } from './components/GamesView';
import { HomeView } from './components/HomeView';
import { InteractiveBackdrop } from './components/InteractiveBackdrop';
import { LinkgenView } from './components/LinkgenView';
import { LockdownScreen } from './components/LockdownScreen';
import { MoviesView } from './components/MoviesView';
import { MusicView } from './components/MusicView';
import { AddTileModal, PortalInfoModal } from './components/PortalModals';
import {
  ProxyBrowserView,
  type BrowserTabItem,
} from './components/ProxyBrowserView';
import { SettingsView } from './components/SettingsView';
import { SidebarRail } from './components/SidebarRail';
import { ToolsModal } from './components/ToolsModal';
import { TopBar } from './components/TopBar';
import { WindowsVmView } from './components/WindowsVmView';
import { MusicPlayerProvider } from './utils/musicContext';
import {
  readStoredAdminSiteConfig,
  saveStoredAdminSiteConfig,
  type AdminSiteConfig,
} from './utils/adminAuth';
import { ambientAudio, type AmbientSoundscapeId } from './utils/ambientAudio';
import {
  checkIsCloudAdmin,
  createProxyNodeInCloud,
  deleteChatMessageInCloud,
  deleteDmMessageInCloud,
  deleteProxyNodeInCloud,
  publishSiteConfigToCloud,
  purgeChatMessagesInCloud,
  sendChatMessageToCloud,
  sendDmMessageToCloud,
  signInChatUser,
  signInWithGooglePopup,
  signOutFirebase,
  signUpChatUser,
  subscribeChatMessages,
  subscribeDmMessages,
  subscribeDmThreads,
  subscribeFirebaseAuth,
  subscribeProxyNodes,
  subscribeSiteConfig,
  subscribeUserDirectory,
  toggleProxyNodeInCloud,
  upsertUserDirectoryEntry,
  type ChatMessageItem,
  type CloudSyncStatus,
  type DirectoryUserItem,
  type DmMessageItem,
  type DmThreadItem,
} from './utils/firebaseSync';
import {
  GN_ZONES_URL,
  fetchAndMergeCommunityCatalog,
  filterVisibleCatalogGames,
  getBuiltInGamesCatalog,
  getPinnedCatalogGames,
  type CatalogGame,
} from './utils/gamesCatalog';
import {
  APPS_CATALOG,
  DEFAULT_SETTINGS,
  DEFAULT_TILES,
  TAB_CLOAK_META,
  TAB_CLOAK_TITLES,
  type AppItem,
  type PortalSettings,
  type PortalTab,
  type QuickTile,
} from './utils/portalLogic';
import {
  SEARCH_ENGINE_TEMPLATES,
  buildTargetUrl,
  initializeProxyTransport,
  isStaticGithubPagesHost,
  launchInAboutBlank,
  type CloudProxyNode,
  type TransportStatus,
} from './utils/proxyEngine';
import {
  applyThemeToDocument,
  getPresetThemeSettings,
  readStoredThemeSettings,
  saveStoredThemeSettings,
  type ThemePresetId,
  type ThemeSettings,
} from './utils/themes';

const STORAGE_KEYS = {
  settings: 'lux_unblocker_settings_v1',
  tiles: 'lux_unblocker_tiles_v1',
  bookmarks: 'lux_unblocker_bookmarks_v1',
  recentGames: 'lux_unblocker_recent_games_v1',
};

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

function readStoredArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  return (
    <MusicPlayerProvider>
      <LuxPortalShell />
    </MusicPlayerProvider>
  );
}

function LuxPortalShell() {
  const [activeTab, setActiveTab] = useState<PortalTab>('home');
  const [settings, setSettings] = useState<PortalSettings>(() =>
    readStored(STORAGE_KEYS.settings, DEFAULT_SETTINGS),
  );
  const [theme, setTheme] = useState<ThemeSettings>(() => readStoredThemeSettings());
  const [tiles, setTiles] = useState<QuickTile[]>(() =>
    readStoredArray(STORAGE_KEYS.tiles, DEFAULT_TILES),
  );
  const [bookmarkIds, setBookmarkIds] = useState<string[]>(() =>
    readStoredArray(STORAGE_KEYS.bookmarks, []),
  );
  const [recentGameIds, setRecentGameIds] = useState<string[]>(() =>
    readStoredArray(STORAGE_KEYS.recentGames, []),
  );
  const [gamesCatalog, setGamesCatalog] = useState<CatalogGame[]>(() =>
    getBuiltInGamesCatalog(),
  );
  const [adminConfig, setAdminConfig] = useState<AdminSiteConfig>(() =>
    readStoredAdminSiteConfig(),
  );
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [soundscape, setSoundscape] = useState<AmbientSoundscapeId>('off');
  const [ambientVolume, setAmbientVolume] = useState(0.35);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Firebase Live Sync State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>({
    configured: false,
    connected: false,
    lastError: null,
  });
  const [cloudNodes, setCloudNodes] = useState<CloudProxyNode[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUserItem[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThreadItem[]>([]);
  const [activeDmThreadId, setActiveDmThreadId] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<DmMessageItem[]>([]);

  const [probing, setProbing] = useState(false);
  const [transportStatus, setTransportStatus] = useState<TransportStatus>(() => ({
    swRegistered: false,
    swControlling: false,
    transportReachable: false,
    builtinRelayOnline: !isStaticGithubPagesHost(),
    cloudPoolActive: false,
    isStaticHost: isStaticGithubPagesHost(),
    healthState: 'testing',
    modeLabel: 'Testing...',
    endpoints: [],
  }));

  const [browserTabs, setBrowserTabs] = useState<BrowserTabItem[]>([]);
  const [activeBrowserTabId, setActiveBrowserTabId] = useState<string>('');
  const [activeGame, setActiveGame] = useState<CatalogGame | null>(null);

  const [addTileOpen, setAddTileOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<{
    mode: 'cloak' | 'bookmarks';
    title: string;
  } | null>(null);

  // Apply custom theme CSS variables immediately and persist
  useEffect(() => {
    applyThemeToDocument(theme);
    saveStoredThemeSettings(theme);
  }, [theme]);

  // Silent background refresh of catalog & updated ports (never exposed in Settings UI)
  useEffect(() => {
    let active = true;
    fetchAndMergeCommunityCatalog(getBuiltInGamesCatalog(), GN_ZONES_URL).then((merged) => {
      if (active && merged.length > gamesCatalog.length) {
        setGamesCatalog(merged);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to Firebase Auth & resolve Cloud Admin privilege
  useEffect(() => {
    return subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsCloudAdmin(false);
        return;
      }
      void checkIsCloudAdmin(user).then(setIsCloudAdmin);
    });
  }, []);

  // Subscribe to global Cloud Admin Site Config (falls back seamlessly to localStorage)
  useEffect(() => {
    return subscribeSiteConfig(
      (remoteConfig) => {
        if (remoteConfig) {
          setAdminConfig(remoteConfig);
          saveStoredAdminSiteConfig(remoteConfig);
        }
      },
      setCloudStatus,
    );
  }, []);

  // Subscribe to Cloud Proxy Nodes (administrators see paused nodes too)
  useEffect(() => {
    return subscribeProxyNodes(setCloudNodes, adminModalOpen && isCloudAdmin);
  }, [adminModalOpen, isCloudAdmin]);

  // Subscribe to live chat feed, user directory & DM threads
  useEffect(() => {
    if (activeTab !== 'chat' && !adminModalOpen) return;
    return subscribeChatMessages(setChatMessages);
  }, [activeTab, adminModalOpen]);

  useEffect(() => {
    if (activeTab !== 'chat' || !firebaseUser) {
      setDirectoryUsers([]);
      setDmThreads([]);
      return;
    }
    const unsubUsers = subscribeUserDirectory(setDirectoryUsers);
    const unsubThreads = subscribeDmThreads(firebaseUser.uid, setDmThreads);
    return () => {
      unsubUsers();
      unsubThreads();
    };
  }, [activeTab, firebaseUser]);

  useEffect(() => {
    if (activeTab !== 'chat' || !firebaseUser || !activeDmThreadId) {
      setDmMessages([]);
      return;
    }
    return subscribeDmMessages(activeDmThreadId, firebaseUser.uid, setDmMessages);
  }, [activeTab, firebaseUser, activeDmThreadId]);

  useEffect(() => {
    ambientAudio.play(soundscape, ambientVolume);
  }, [soundscape, ambientVolume]);

  useEffect(() => {
    return () => ambientAudio.stop();
  }, []);

  // Hidden Admin Keyboard Trigger: Alt + Shift + A (or Ctrl + Shift + \)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const isAltShiftA =
        ev.altKey && ev.shiftKey && ev.key.toLowerCase() === 'a';
      const isCtrlShiftBackslash =
        (ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key === '\\';
      if (isAltShiftA || isCtrlShiftBackslash) {
        ev.preventDefault();
        setAdminModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Merge cloud-synced proxy defaults with visitor local overrides
  const effectiveCorsRelayUrl =
    adminConfig.cloudProxy.enabled &&
    adminConfig.cloudProxy.corsRelayUrl.trim() &&
    settings.corsRelayUrl === DEFAULT_SETTINGS.corsRelayUrl
      ? adminConfig.cloudProxy.corsRelayUrl
      : settings.corsRelayUrl;

  const effectiveWispUrl =
    adminConfig.cloudProxy.enabled &&
    adminConfig.cloudProxy.wispUrl.trim() &&
    settings.wispUrl === DEFAULT_SETTINGS.wispUrl
      ? adminConfig.cloudProxy.wispUrl
      : settings.wispUrl;

  const effectiveCustomProxyUrl =
    settings.customProxyUrl.trim() ||
    (adminConfig.cloudProxy.enabled ? adminConfig.cloudProxy.customProxyUrl.trim() : '');

  const cloudNodesSignature = useMemo(
    () => cloudNodes.map((n) => `${n.id}:${n.url}:${n.enabled}`).join('|'),
    [cloudNodes],
  );

  const runTransportProbe = useCallback(() => {
    setProbing(true);
    initializeProxyTransport(effectiveWispUrl, effectiveCorsRelayUrl, cloudNodes)
      .then((status) => {
        setTransportStatus(status);
      })
      .finally(() => {
        setProbing(false);
      });
  }, [effectiveWispUrl, effectiveCorsRelayUrl, cloudNodesSignature]);

  useEffect(() => {
    runTransportProbe();
  }, [runTransportProbe]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
    const cloakMeta = TAB_CLOAK_META[settings.tabCloak] || TAB_CLOAK_META.default;
    document.title = cloakMeta.title;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (cloakMeta.iconUrl) {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = cloakMeta.iconUrl;
    } else if (link) {
      link.removeAttribute('href');
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tiles, JSON.stringify(tiles));
    } catch {
      // ignore
    }
  }, [tiles]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarkIds));
    } catch {
      // ignore
    }
  }, [bookmarkIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.recentGames, JSON.stringify(recentGameIds));
    } catch {
      // ignore
    }
  }, [recentGameIds]);

  const handleUpdateAdminConfig = useCallback((next: AdminSiteConfig) => {
    setAdminConfig(next);
    saveStoredAdminSiteConfig(next);
    setAnnouncementDismissed(false);
  }, []);

  const handlePublishCloudConfig = useCallback(async (next: AdminSiteConfig) => {
    await publishSiteConfigToCloud(next);
  }, []);

  // Redirect away from a tab if an operator disables it live
  useEffect(() => {
    if (activeTab === 'apps' && !adminConfig.features.appsEnabled) {
      setActiveTab('home');
    } else if (
      (activeTab === 'games' || activeTab === 'player') &&
      !adminConfig.features.gamesEnabled
    ) {
      setActiveTab('home');
    } else if (activeTab === 'chat' && !adminConfig.features.chatEnabled) {
      setActiveTab('home');
    } else if (activeTab === 'settings' && !adminConfig.features.settingsEnabled) {
      setActiveTab('home');
    }
  }, [activeTab, adminConfig.features]);

  const handleResetUserData = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.settings);
      localStorage.removeItem(STORAGE_KEYS.tiles);
      localStorage.removeItem(STORAGE_KEYS.bookmarks);
      localStorage.removeItem(STORAGE_KEYS.recentGames);
    } catch {
      // ignore
    }
    setSettings(DEFAULT_SETTINGS);
    setTiles(DEFAULT_TILES);
    setBookmarkIds([]);
    setRecentGameIds([]);
    setBrowserTabs([]);
    setActiveBrowserTabId('');
    setActiveGame(null);
    setActiveTab('home');
  }, []);

  const navigateToTab = useCallback(
    (nextTab: PortalTab) => {
      if (nextTab === activeTab) return;
      if (nextTab === 'apps' && !adminConfig.features.appsEnabled) return;
      if (
        (nextTab === 'games' || nextTab === 'player') &&
        !adminConfig.features.gamesEnabled
      ) {
        return;
      }
      if (nextTab === 'chat' && !adminConfig.features.chatEnabled) return;
      if (nextTab === 'settings' && !adminConfig.features.settingsEnabled) return;

      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      setActiveTab(nextTab);
    },
    [activeTab, adminConfig.features],
  );

  const openUrlInProxyBrowser = (targetUrl: string, title: string) => {
    const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTab: BrowserTabItem = {
      id,
      title,
      targetUrl,
      history: [targetUrl],
      historyIndex: 0,
    };
    setBrowserTabs((prev) => [...prev, newTab]);
    setActiveBrowserTabId(id);
    navigateToTab('browser');
  };

  const handleSubmitHeroSearch = (rawInput: string) => {
    const trimmed = rawInput.trim().toLowerCase();
    if (trimmed === 'lux://admin') {
      setAdminModalOpen(true);
      return;
    }
    if (trimmed === 'lux://movies') {
      navigateToTab('movies');
      return;
    }
    if (trimmed === 'lux://music') {
      navigateToTab('music');
      return;
    }
    if (trimmed === 'lux://ai') {
      navigateToTab('ai');
      return;
    }
    if (trimmed === 'lux://winvm' || trimmed === 'lux://vm') {
      navigateToTab('winvm');
      return;
    }
    if (trimmed === 'lux://linkgen' || trimmed === 'lux://links') {
      navigateToTab('linkgen');
      return;
    }
    const resolved = buildTargetUrl(rawInput, settings.searchEngine);
    if (!resolved) return;
    openUrlInProxyBrowser(resolved.targetUrl, resolved.displayTitle);
  };

  const handleLaunchTile = (tile: QuickTile) => {
    if (tile.kind === 'movies' || tile.url === 'lux://movies') {
      navigateToTab('movies');
      return;
    }
    if (tile.kind === 'winvm' || tile.url === 'lux://winvm') {
      navigateToTab('winvm');
      return;
    }
    if (tile.url === 'lux://linkgen') {
      navigateToTab('linkgen');
      return;
    }
    openUrlInProxyBrowser(tile.url, tile.label);
  };

  const handleOpenApp = (app: AppItem) => {
    if (app.url === 'lux://winvm') {
      navigateToTab('winvm');
      return;
    }
    openUrlInProxyBrowser(app.url, app.title);
  };

  const handleAddNewBrowserTab = () => {
    const engineMeta = SEARCH_ENGINE_TEMPLATES[settings.searchEngine];
    openUrlInProxyBrowser(engineMeta.homeUrl, engineMeta.label);
  };

  const handleCloseBrowserTab = (tabId: string) => {
    setBrowserTabs((prev) => {
      const remaining = prev.filter((t) => t.id !== tabId);
      if (remaining.length === 0) {
        setActiveBrowserTabId('');
        navigateToTab('home');
      } else if (activeBrowserTabId === tabId) {
        setActiveBrowserTabId(remaining[remaining.length - 1].id);
      }
      return remaining;
    });
  };

  const handleNavigateBrowserTab = useCallback(
    (tabId: string, nextUrl: string, title?: string) => {
      if (nextUrl.trim().toLowerCase() === 'lux://admin') {
        setAdminModalOpen(true);
        return;
      }
      setBrowserTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== tabId) return tab;
          const slicedHistory = tab.history.slice(0, tab.historyIndex + 1);
          const nextHistory = [...slicedHistory, nextUrl];
          let derivedTitle = title;
          if (!derivedTitle) {
            try {
              derivedTitle = new URL(nextUrl).hostname;
            } catch {
              derivedTitle = nextUrl;
            }
          }
          return {
            ...tab,
            title: derivedTitle,
            targetUrl: nextUrl,
            history: nextHistory,
            historyIndex: nextHistory.length - 1,
          };
        }),
      );
    },
    [],
  );

  const handleBrowserHistoryStep = (tabId: string, delta: -1 | 1) => {
    setBrowserTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        const nextIdx = Math.max(
          0,
          Math.min(tab.history.length - 1, tab.historyIndex + delta),
        );
        const nextUrl = tab.history[nextIdx];
        let nextTitle = tab.title;
        try {
          nextTitle = new URL(nextUrl).hostname;
        } catch {
          nextTitle = nextUrl;
        }
        return {
          ...tab,
          targetUrl: nextUrl,
          title: nextTitle,
          historyIndex: nextIdx,
        };
      }),
    );
  };

  const handlePlayGame = useCallback(
    (game: CatalogGame) => {
      setActiveGame(game);
      setRecentGameIds((prev) =>
        [game.id, ...prev.filter((id) => id !== game.id)].slice(0, 16),
      );
      navigateToTab('player');
    },
    [navigateToTab],
  );

  const handleAddTile = (label: string, url: string) => {
    const newTile: QuickTile = {
      id: `custom-${Date.now()}`,
      label,
      url,
      kind: 'custom',
    };
    setTiles((prev) => [...prev.slice(0, 5), newTile]);
  };

  const handleRemoveTile = (tileId: string) => {
    setTiles((prev) => prev.filter((t) => !(t.id === tileId && t.kind === 'custom')));
  };

  const handleToggleBookmark = (game: CatalogGame) => {
    setBookmarkIds((prev) =>
      prev.includes(game.id) ? prev.filter((id) => id !== game.id) : [...prev, game.id],
    );
  };

  const visibleGames = useMemo(
    () => filterVisibleCatalogGames(gamesCatalog, adminConfig.disabledGameIds),
    [gamesCatalog, adminConfig.disabledGameIds],
  );

  const pinnedGames = useMemo(
    () => getPinnedCatalogGames(visibleGames, adminConfig.pinnedGameIds),
    [visibleGames, adminConfig.pinnedGameIds],
  );

  const bookmarkedGames = useMemo(
    () => visibleGames.filter((g) => bookmarkIds.includes(g.id)),
    [visibleGames, bookmarkIds],
  );

  const gta3Game = useMemo(
    () =>
      visibleGames.find((g) => /grand theft auto\s*3/i.test(g.title)) || null,
    [visibleGames],
  );

  const handlePlayRandomGame = useCallback(() => {
    if (visibleGames.length === 0) return;
    const picked = visibleGames[Math.floor(Math.random() * visibleGames.length)];
    if (picked) {
      handlePlayGame(picked);
    }
  }, [visibleGames, handlePlayGame]);

  const handleTriggerPanic = useCallback(() => {
    setSettings((prev) => ({ ...prev, tabCloak: 'drive' }));
    try {
      window.location.replace('https://classroom.google.com');
    } catch {
      window.location.href = 'https://classroom.google.com';
    }
  }, []);

  useEffect(() => {
    const onGlobalKey = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if (ev.shiftKey && ev.key === 'Escape') {
        ev.preventDefault();
        handleTriggerPanic();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [handleTriggerPanic]);

  if (adminConfig.lockdownEnabled) {
    return (
      <>
        <LockdownScreen
          title={adminConfig.lockdownTitle}
          message={adminConfig.lockdownMessage}
          onRequestAdminUnlock={() => setAdminModalOpen(true)}
        />
        {adminModalOpen && (
          <AdminConsoleModal
            config={adminConfig}
            games={gamesCatalog}
            cloudNodes={cloudNodes}
            chatMessages={chatMessages}
            firebaseUser={firebaseUser}
            isCloudAdmin={isCloudAdmin}
            cloudStatus={cloudStatus}
            onUpdateConfig={handleUpdateAdminConfig}
            onPublishToCloud={handlePublishCloudConfig}
            onSignInGoogle={async () => {
              await signInWithGooglePopup();
            }}
            onCreateProxyNode={createProxyNodeInCloud}
            onToggleProxyNode={toggleProxyNodeInCloud}
            onDeleteProxyNode={deleteProxyNodeInCloud}
            onDeleteChatMessage={deleteChatMessageInCloud}
            onPurgeChatMessages={purgeChatMessagesInCloud}
            onResetUserData={handleResetUserData}
            onClose={() => setAdminModalOpen(false)}
          />
        )}
      </>
    );
  }

  return (
    <div
      data-active-tab={activeTab}
      className="lux-ambient-canvas relative min-h-screen w-full flex text-[#F5F8FF] overflow-x-hidden"
    >
      <InteractiveBackdrop />

      <div className="relative z-10 md:sticky md:top-0 md:h-screen shrink-0 flex">
        <SidebarRail
          activeTab={activeTab}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileSidebarOpen}
          tiles={tiles}
          browserTabs={browserTabs}
          activeBrowserTabId={activeBrowserTabId}
          appsEnabled={adminConfig.features.appsEnabled}
          gamesEnabled={adminConfig.features.gamesEnabled}
          chatEnabled={adminConfig.features.chatEnabled}
          settingsEnabled={adminConfig.features.settingsEnabled}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onSelectTab={navigateToTab}
          onSelectBrowserTab={(tabId) => {
            setActiveBrowserTabId(tabId);
            navigateToTab('browser');
          }}
          onCloseBrowserTab={handleCloseBrowserTab}
          onAddNewBrowserTab={handleAddNewBrowserTab}
          onLaunchTile={handleLaunchTile}
          onRemoveTile={handleRemoveTile}
          onOpenNewTileModal={() => setAddTileOpen(true)}
          onOpenTools={() => setToolsModalOpen(true)}
          onTriggerHiddenAdmin={() => setAdminModalOpen(true)}
        />
      </div>

      <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-screen justify-between">
        <TopBar
          activeTab={activeTab}
          browserTabs={browserTabs}
          activeBrowserTabId={activeBrowserTabId}
          settingsEnabled={adminConfig.features.settingsEnabled}
          aboutBlankEnabled={adminConfig.features.aboutBlankEnabled}
          onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
          onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          onSelectTab={navigateToTab}
          onSelectBrowserTab={(tabId) => {
            setActiveBrowserTabId(tabId);
            navigateToTab('browser');
          }}
          onSubmitOmnibox={handleSubmitHeroSearch}
          onOpenCloak={() =>
            setInfoModal({
              mode: 'cloak',
              title: 'about:blank Cloak',
            })
          }
        />

        {adminConfig.announcement.enabled &&
          adminConfig.announcement.text.trim() &&
          (!announcementDismissed || adminConfig.announcement.pinned) && (
            <AnnouncementBanner
              text={adminConfig.announcement.text}
              tone={adminConfig.announcement.tone}
              pinned={adminConfig.announcement.pinned}
              dismissible={adminConfig.announcement.dismissible}
              onDismiss={() => setAnnouncementDismissed(true)}
            />
          )}

        <main className="flex-1 flex flex-col min-w-0">
          {activeTab === 'home' && (
            <HomeView
              tiles={tiles}
              gamesCount={visibleGames.length}
              games={visibleGames}
              apps={APPS_CATALOG}
              onSubmitSearch={handleSubmitHeroSearch}
              onLaunchTile={handleLaunchTile}
              onRemoveTile={handleRemoveTile}
              onOpenNewTileModal={() => setAddTileOpen(true)}
              onPlayGame={handlePlayGame}
              onOpenApp={handleOpenApp}
              onOpenGames={() => navigateToTab('games')}
              onNavigateTab={navigateToTab}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            />
          )}

        {activeTab === 'games' && adminConfig.features.gamesEnabled && (
          <GamesView
            games={visibleGames}
            pinnedGames={pinnedGames}
            bookmarkIds={bookmarkIds}
            recentGameIds={recentGameIds}
            onPlayGame={handlePlayGame}
            onToggleBookmark={handleToggleBookmark}
            onOpenRandomGame={handlePlayRandomGame}
          />
        )}

        {activeTab === 'apps' && adminConfig.features.appsEnabled && (
          <AppsView
            apps={APPS_CATALOG}
            aboutBlankEnabled={adminConfig.features.aboutBlankEnabled}
            onOpenApp={handleOpenApp}
          />
        )}

        {activeTab === 'movies' && (
          <MoviesView
            onOpenExternalUrl={(url, title) => openUrlInProxyBrowser(url, title)}
          />
        )}

        {activeTab === 'music' && <MusicView />}

        {activeTab === 'ai' && <AiAssistantView />}

        {activeTab === 'winvm' && (
          <WindowsVmView
            gta3Game={gta3Game}
            onPlayGta3={() => {
              if (gta3Game) {
                handlePlayGame(gta3Game);
              } else {
                navigateToTab('games');
              }
            }}
            onOpenExternalUrl={(url, title) => openUrlInProxyBrowser(url, title)}
            onBackHome={() => navigateToTab('home')}
          />
        )}

        {activeTab === 'linkgen' && <LinkgenView />}

        {activeTab === 'chat' && adminConfig.features.chatEnabled && (
          <ChatroomView
            messages={chatMessages}
            dmThreads={dmThreads}
            dmMessages={dmMessages}
            directoryUsers={directoryUsers}
            activeDmThreadId={activeDmThreadId}
            chatLocked={adminConfig.features.chatLocked}
            firebaseUser={firebaseUser}
            isCloudAdmin={isCloudAdmin}
            cloudStatus={cloudStatus}
            onSignInUser={async (username, password) => {
              await signInChatUser(username, password);
            }}
            onSignUpUser={async (username, password) => {
              await signUpChatUser(username, password);
            }}
            onSignOut={signOutFirebase}
            onSendMessage={(handle, text) =>
              sendChatMessageToCloud(handle, text, isCloudAdmin)
            }
            onDeleteMessage={deleteChatMessageInCloud}
            onSelectDmThread={setActiveDmThreadId}
            onSendDmMessage={sendDmMessageToCloud}
            onDeleteDmMessage={deleteDmMessageInCloud}
            onUpdateDisplayHandle={(nextHandle) => {
              void upsertUserDirectoryEntry(nextHandle);
            }}
          />
        )}

        {activeTab === 'settings' && adminConfig.features.settingsEnabled && (
          <SettingsView
            settings={settings}
            theme={theme}
            transportStatus={transportStatus}
            probing={probing}
            onProbeTransport={runTransportProbe}
            onUpdateSettings={setSettings}
            onUpdateTheme={setTheme}
          />
        )}

        {activeTab === 'browser' && (
          <ProxyBrowserView
            tabs={browserTabs}
            activeTabId={activeBrowserTabId}
            proxyEngine={settings.proxyEngine}
            corsRelayUrl={effectiveCorsRelayUrl}
            customProxyUrl={effectiveCustomProxyUrl}
            cloudNodes={cloudNodes}
            searchEngine={settings.searchEngine}
            tabCloak={settings.tabCloak}
            aboutBlankEnabled={adminConfig.features.aboutBlankEnabled}
            transportStatus={transportStatus}
            onSelectTab={setActiveBrowserTabId}
            onCloseTab={handleCloseBrowserTab}
            onAddNewTab={handleAddNewBrowserTab}
            onNavigateTab={handleNavigateBrowserTab}
            onHistoryStep={handleBrowserHistoryStep}
            onChangeEngine={(engine) =>
              setSettings((prev) => ({ ...prev, proxyEngine: engine }))
            }
            onConfigureCustomProxy={(proxyUrl) =>
              setSettings((prev) => ({
                ...prev,
                proxyEngine: 'custom',
                customProxyUrl: proxyUrl,
              }))
            }
            onChangeTabCloak={(tabCloak) =>
              setSettings((prev) => ({ ...prev, tabCloak }))
            }
            onOpenSettings={() => navigateToTab('settings')}
            onBackHome={() => navigateToTab('home')}
          />
        )}

        {activeTab === 'player' && activeGame && adminConfig.features.gamesEnabled && (
          <GamePlayerView
            game={activeGame}
            tabCloak={settings.tabCloak}
            corsRelayUrl={effectiveCorsRelayUrl}
            cloudNodes={cloudNodes}
            builtinRelayOnline={transportStatus.builtinRelayOnline}
            aboutBlankEnabled={adminConfig.features.aboutBlankEnabled}
            disableAds={adminConfig.features.disableAds}
            isBookmarked={bookmarkIds.includes(activeGame.id)}
            onChangeTabCloak={(tabCloak) =>
              setSettings((prev) => ({ ...prev, tabCloak }))
            }
            onToggleBookmark={handleToggleBookmark}
            onBackToGames={() => navigateToTab('games')}
          />
        )}
        </main>

        <FooterBar
          healthState={probing ? 'testing' : transportStatus.healthState}
          modeLabel={probing ? 'Testing...' : transportStatus.modeLabel}
          aboutBlankEnabled={adminConfig.features.aboutBlankEnabled}
          settingsEnabled={adminConfig.features.settingsEnabled}
          ambientActive={soundscape !== 'off'}
          onOpenSettings={() => navigateToTab('settings')}
          onOpenTools={() => setToolsModalOpen(true)}
          onOpenCloak={() =>
            setInfoModal({
              mode: 'cloak',
              title: 'about:blank Cloak',
            })
          }
          onOpenBookmarks={() =>
            setInfoModal({
              mode: 'bookmarks',
              title: `Bookmarks (${bookmarkedGames.length})`,
            })
          }
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onTriggerPanic={handleTriggerPanic}
        />
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        games={visibleGames}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigateTab={navigateToTab}
        onPlayGame={handlePlayGame}
        onOpenRandomGame={handlePlayRandomGame}
        onOpenTools={() => setToolsModalOpen(true)}
        onOpenExternalUrl={(url, title) => openUrlInProxyBrowser(url, title)}
        onSelectThemePreset={(presetId: Exclude<ThemePresetId, 'custom'>) =>
          setTheme(getPresetThemeSettings(presetId))
        }
        onTriggerPanic={handleTriggerPanic}
      />

      <ToolsModal
        open={toolsModalOpen}
        soundscape={soundscape}
        volume={ambientVolume}
        tabCloak={settings.tabCloak}
        onChangeSoundscape={setSoundscape}
        onChangeVolume={setAmbientVolume}
        onChangeTabCloak={(tabCloak) =>
          setSettings((prev) => ({ ...prev, tabCloak }))
        }
        onClose={() => setToolsModalOpen(false)}
      />

      {addTileOpen && (
        <AddTileModal onAdd={handleAddTile} onClose={() => setAddTileOpen(false)} />
      )}

      {infoModal && (
        <PortalInfoModal
          mode={infoModal.mode}
          title={infoModal.title}
          bookmarks={bookmarkedGames}
          onPlayBookmarked={(game) => {
            setInfoModal(null);
            handlePlayGame(game);
          }}
          onActivateCloak={() =>
            setSettings((prev) => ({ ...prev, tabCloak: 'drive' }))
          }
          onLaunchAboutBlankPortal={() =>
            launchInAboutBlank(
              window.location.href,
              TAB_CLOAK_TITLES.drive,
            )
          }
          onClose={() => setInfoModal(null)}
        />
      )}

      {adminModalOpen && (
        <AdminConsoleModal
          config={adminConfig}
          games={gamesCatalog}
          cloudNodes={cloudNodes}
          chatMessages={chatMessages}
          firebaseUser={firebaseUser}
          isCloudAdmin={isCloudAdmin}
          cloudStatus={cloudStatus}
          onUpdateConfig={handleUpdateAdminConfig}
          onPublishToCloud={handlePublishCloudConfig}
          onSignInGoogle={async () => {
            await signInWithGooglePopup();
          }}
          onCreateProxyNode={createProxyNodeInCloud}
          onToggleProxyNode={toggleProxyNodeInCloud}
          onDeleteProxyNode={deleteProxyNodeInCloud}
          onDeleteChatMessage={deleteChatMessageInCloud}
          onPurgeChatMessages={purgeChatMessagesInCloud}
          onResetUserData={handleResetUserData}
          onClose={() => setAdminModalOpen(false)}
        />
      )}
    </div>
  );
}
