import type { ProxyEngineType, SearchEngineType } from './proxyEngine';

export type PortalTab =
  | 'home'
  | 'apps'
  | 'games'
  | 'movies'
  | 'music'
  | 'ai'
  | 'chat'
  | 'winvm'
  | 'linkgen'
  | 'settings'
  | 'browser'
  | 'player';

export type TabCloakPreset =
  | 'default'
  | 'drive'
  | 'docs'
  | 'canvas'
  | 'classroom'
  | 'wikipedia'
  | 'khan';

export interface PortalSettings {
  tabCloak: TabCloakPreset;
  proxyEngine: ProxyEngineType;
  corsRelayUrl: string;
  wispUrl: string;
  customProxyUrl: string;
  searchEngine: SearchEngineType;
}

export interface QuickTile {
  id: string;
  label: string;
  url: string;
  kind: 'google' | 'movies' | 'discord' | 'tiktok' | 'github' | 'winvm' | 'custom';
}

export interface AppItem {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  iconUrl: string;
  heavyApp?: boolean;
}

export const DEFAULT_SETTINGS: PortalSettings = {
  tabCloak: 'default',
  proxyEngine: 'cors-rewriter',
  corsRelayUrl: '/api/proxy?url={url}',
  wispUrl: 'wss://wisp.mercurywork.shop/',
  customProxyUrl: '',
  searchEngine: 'duckduckgo',
};

export const TAB_CLOAK_META: Record<
  TabCloakPreset,
  { label: string; title: string; iconUrl: string }
> = {
  default: {
    label: 'Lux Unblocker',
    title: 'Lux Unblocker',
    iconUrl: '',
  },
  drive: {
    label: 'Google Drive',
    title: 'My Drive - Google Drive',
    iconUrl: 'https://ssl.gstatic.com/docs/doclist/images/drive_2022q3_32dp.png',
  },
  docs: {
    label: 'Google Docs',
    title: 'Untitled document - Google Docs',
    iconUrl: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico',
  },
  canvas: {
    label: 'Canvas LMS',
    title: 'Dashboard | Canvas',
    iconUrl: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico',
  },
  classroom: {
    label: 'Google Classroom',
    title: 'Home - Classroom',
    iconUrl: 'https://ssl.gstatic.com/classroom/favicon.png',
  },
  wikipedia: {
    label: 'Wikipedia',
    title: 'Wikipedia, the free encyclopedia',
    iconUrl: 'https://en.wikipedia.org/static/favicon/wikipedia.ico',
  },
  khan: {
    label: 'Khan Academy',
    title: 'Dashboard | Khan Academy',
    iconUrl: 'https://cdn.kastatic.org/images/favicon.ico',
  },
};

export const TAB_CLOAK_TITLES: Record<TabCloakPreset, string> = {
  default: TAB_CLOAK_META.default.title,
  drive: TAB_CLOAK_META.drive.title,
  docs: TAB_CLOAK_META.docs.title,
  canvas: TAB_CLOAK_META.canvas.title,
  classroom: TAB_CLOAK_META.classroom.title,
  wikipedia: TAB_CLOAK_META.wikipedia.title,
  khan: TAB_CLOAK_META.khan.title,
};

export const DEFAULT_TILES: QuickTile[] = [
  {
    id: 'google',
    label: 'Google',
    url: 'https://www.google.com/?igu=1',
    kind: 'google',
  },
  {
    id: 'movies',
    label: 'Movies',
    url: 'lux://movies',
    kind: 'movies',
  },
  {
    id: 'discord',
    label: 'Discord',
    url: 'https://discord.com/app',
    kind: 'discord',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    url: 'https://www.tiktok.com',
    kind: 'tiktok',
  },
  {
    id: 'github',
    label: 'GitHub',
    url: 'https://github.com',
    kind: 'github',
  },
];

export const APPS_CATALOG: AppItem[] = [
  {
    id: 'app-win11vm',
    title: 'Windows VM & .EXE',
    subtitle: 'Real x86 Windows VMs & Wine WASM Runner',
    url: 'lux://winvm',
    iconUrl: '',
  },
  {
    id: 'app-duckduckgo',
    title: 'DuckDuckGo',
    subtitle: 'Private Web Search',
    url: 'https://html.duckduckgo.com/html/',
    iconUrl: 'https://duckduckgo.com/favicon.ico',
  },
  {
    id: 'app-wikipedia',
    title: 'Wikipedia',
    subtitle: 'Open Encyclopedia',
    url: 'https://en.wikipedia.org',
    iconUrl: 'https://en.wikipedia.org/favicon.ico',
  },
  {
    id: 'app-github',
    title: 'GitHub',
    subtitle: 'Code & Repositories',
    url: 'https://github.com',
    iconUrl: 'https://github.com/favicon.ico',
  },
  {
    id: 'app-discord',
    title: 'Discord',
    subtitle: 'Voice, Chat & Communities',
    url: 'https://discord.com/app',
    iconUrl: 'https://discord.com/assets/f9bb9c4af2b9c32a2c5ee0014661546d.png',
    heavyApp: true,
  },
  {
    id: 'app-tiktok',
    title: 'TikTok',
    subtitle: 'Short Video Feed',
    url: 'https://www.tiktok.com',
    iconUrl: 'https://www.tiktok.com/favicon.ico',
    heavyApp: true,
  },
  {
    id: 'app-youtube',
    title: 'YouTube',
    subtitle: 'Video & Live Streams',
    url: 'https://www.youtube.com',
    iconUrl: 'https://www.youtube.com/favicon.ico',
    heavyApp: true,
  },
  {
    id: 'app-photopea',
    title: 'Photopea',
    subtitle: 'Layered Image Studio',
    url: 'https://www.photopea.com',
    iconUrl: 'https://www.photopea.com/promo/icon512.png',
  },
  {
    id: 'app-spotify',
    title: 'Spotify',
    subtitle: 'Music & Podcasts',
    url: 'https://open.spotify.com',
    iconUrl: 'https://open.spotify.com/favicon.ico',
    heavyApp: true,
  },
  {
    id: 'app-geforce',
    title: 'GeForce Now',
    subtitle: 'Cloud Gaming Stream',
    url: 'https://play.geforcenow.com',
    iconUrl: 'https://play.geforcenow.com/favicon.ico',
    heavyApp: true,
  },
  {
    id: 'app-twitch',
    title: 'Twitch',
    subtitle: 'Live Video & Chat',
    url: 'https://www.twitch.tv',
    iconUrl: 'https://www.twitch.tv/favicon.ico',
    heavyApp: true,
  },
  {
    id: 'app-reddit',
    title: 'Reddit',
    subtitle: 'Communities & Threads',
    url: 'https://old.reddit.com',
    iconUrl: 'https://www.reddit.com/favicon.ico',
  },
  {
    id: 'app-soundcloud',
    title: 'SoundCloud',
    subtitle: 'Audio & Mixes',
    url: 'https://soundcloud.com',
    iconUrl: 'https://soundcloud.com/favicon.ico',
  },
  {
    id: 'app-stackblitz',
    title: 'StackBlitz',
    subtitle: 'Instant Web IDE',
    url: 'https://stackblitz.com',
    iconUrl: 'https://stackblitz.com/favicon.ico',
  },
];

export function filterApps(apps: AppItem[], query: string): AppItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return apps;
  return apps.filter(
    (a) =>
      a.title.toLowerCase().includes(trimmed) ||
      a.subtitle.toLowerCase().includes(trimmed),
  );
}
