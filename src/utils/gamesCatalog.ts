import extraGamesRaw from '../data/extraGames.json';
import gnMathZonesRaw from '../data/gnMathZones.json';
import { isStaticGithubPagesHost, type CloudProxyNode, buildRelayRequestUrl } from './proxyEngine';

export type GameCategory =
  | 'Popular'
  | 'Ports & Retro'
  | 'Action'
  | 'Adventure'
  | 'Arcade'
  | 'Puzzle'
  | 'Sports'
  | 'Skill & Physics';

export const GAME_CATEGORIES: GameCategory[] = [
  'Popular',
  'Ports & Retro',
  'Action',
  'Adventure',
  'Arcade',
  'Puzzle',
  'Sports',
  'Skill & Physics',
];

export const GN_COVER_BASE = 'https://raw.githubusercontent.com/gn-math/covers/main';
export const GN_HTML_BASE = 'https://raw.githubusercontent.com/gn-math/html/main';
export const GN_ZONES_URL = 'https://raw.githubusercontent.com/gn-math/assets/main/zones.json';

export interface CatalogGame {
  id: string;
  title: string;
  category: GameCategory;
  coverUrl: string;
  rawHtmlUrl: string;
  assetBaseUrl: string;
  author: string;
  source: 'gn-math' | 'selenite' | '3kh0' | 'gamepix' | 'community';
  launchMode?: 'blob' | 'iframe';
}

interface RawGnMathZone {
  id: number;
  name: string;
  cover: string;
  url: string;
  author?: string;
  special?: string[];
}

interface RawExtraGame {
  t: string;
  c?: string;
  i?: string;
  u: string;
  a?: string;
  m?: 'blob' | 'iframe';
}

const POPULAR_KEYWORDS = [
  'bowmasters',
  'ovo',
  'gladihoppers',
  'ice dodo',
  'block blast',
  'jetpack joyride',
  'friday night funkin',
  'sprunki',
  'temple run',
  'stickman hook',
  'slope',
  'geometry dash',
  '2048',
  'subway surfers',
  'cookie clicker',
  'run 3',
  'drive mad',
  'bitlife',
  'moto x3m',
  'basket random',
  'snow rider',
  'crossy road',
  'tunnel rush',
  'monkey mart',
  'rocket league',
  'iron snout',
];

const PORTS_AND_RETRO_PATTERN =
  /\b(doom|quake|half life|half-life|mario|pokemon|zelda|sonic|metroid|castlevania|street fighter|hollow knight|celeste|undertale|deltarune|ultrakill|buckshot|balatro|cuphead|minecraft|retro bowl|five nights|fnaf|scribblenauts|portal|gta|grand theft auto|vice city|snes|nes|gba|n64|pico|3rd strike|kirby|donkey kong|chrono|final fantasy|earthbound|mega man|webretro|emulator|famidash|pac-man|pacman|galaga|tetris|duck hunt|punch out|osu|yume nikki|omori|ddlc|doki doki)\b/i;

const SKILL_PHYSICS_PATTERN =
  /\b(ragdoll|physics|stickman|vex|parkour|climb|getting over|happy wheels|balance|hook|swing|pendulum|bridge|polytrack|poly track|tunnel|helix|stack|tower|jump|gravity|flappy|run |drift|wheelie|cut the rope|sand|powder|marble|billiards|trick|stunt|ninja|line rider)\b/i;

function mapCategoryHint(hint?: string): GameCategory | null {
  if (!hint) return null;
  const h = hint.trim().toLowerCase();
  if (!h) return null;
  if (h === 'popular') return 'Popular';
  if (h.includes('retro') || h.includes('classic') || h.includes('pixel')) return 'Ports & Retro';
  if (h.includes('sport') || h.includes('racing') || h.includes('car') || h.includes('soccer') || h.includes('basketball') || h.includes('driving')) return 'Sports';
  if (h.includes('puzzle') || h.includes('brain') || h.includes('board') || h.includes('card') || h.includes('mahjong') || h.includes('word') || h.includes('strategy') || h.includes('match-3') || h.includes('sudoku')) return 'Puzzle';
  if (h.includes('adventure') || h.includes('rpg') || h.includes('story') || h.includes('simulation') || h.includes('management')) return 'Adventure';
  if (h.includes('action') || h.includes('shooter') || h.includes('fighting') || h.includes('battle') || h.includes('war') || h.includes('zombie') || h.includes('horror')) return 'Action';
  if (h.includes('skill') || h.includes('platformer') || h.includes('physics') || h.includes('parkour')) return 'Skill & Physics';
  if (h.includes('arcade') || h.includes('casual') || h.includes('clicker') || h.includes('idle') || h.includes('runner') || h.includes('hypercasual') || h.includes('kids') || h.includes('music')) return 'Arcade';
  return null;
}

export function categorizeGameTitle(title: string, index: number, categoryHint?: string): GameCategory {
  const lower = title.toLowerCase();

  if (POPULAR_KEYWORDS.some((kw) => lower.includes(kw)) && index < 200) {
    return 'Popular';
  }
  if (PORTS_AND_RETRO_PATTERN.test(lower)) {
    return 'Ports & Retro';
  }
  if (SKILL_PHYSICS_PATTERN.test(lower)) {
    return 'Skill & Physics';
  }
  if (
    /\b(soccer|football|basket|volley|golf|tennis|bowl|pool|8 ball|racing|car|moto|snow|ski|skate|bike|hockey|baseball|cricket|archery|boxing|wrestling|fifa|nba|nfl)\b/.test(
      lower,
    )
  ) {
    return 'Sports';
  }
  if (
    /\b(puzzle|2048|chess|checkers|sudoku|word|tetris|block|match|alchemy|mine|quiz|trivia|escape|maze|logic|mahjong|solitaire|uno|card|water|sort)\b/.test(
      lower,
    )
  ) {
    return 'Puzzle';
  }
  if (
    /\b(adventure|rpg|quest|craft|henry stickmin|story|kingdom|island|dungeon|dragon|terra|civilization|age of|exit path)\b/.test(
      lower,
    )
  ) {
    return 'Adventure';
  }
  if (
    /\b(gun|shoot|sniper|fight|battle|war|tank|zombie|sword|stick|killer|royale|combat|assault|strike|blade|smash|brawl|clash|defense|superhot|halo)\b/.test(
      lower,
    )
  ) {
    return 'Action';
  }
  if (
    /\b(arcade|pac|snake|dino|dash|clicker|idle|rhythm|funkin|runner|retro|brick|breakout|pinball|space|invader|pong|asteroids|neon|paper\.io|slither)\b/.test(
      lower,
    )
  ) {
    return 'Arcade';
  }

  const mapped = mapCategoryHint(categoryHint);
  if (mapped) {
    return mapped;
  }

  const fallbackPool: GameCategory[] = [
    'Action',
    'Adventure',
    'Arcade',
    'Puzzle',
    'Sports',
    'Skill & Physics',
  ];
  return fallbackPool[index % fallbackPool.length];
}

export function resolveGnMathCover(rawCover: string): string {
  if (!rawCover) return '';
  return rawCover
    .replace('{COVER_URL}', GN_COVER_BASE)
    .replace(/^http:\/\//i, 'https://');
}

export function resolveGnMathHtmlUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  return rawUrl
    .replace('{HTML_URL}', GN_HTML_BASE)
    .replace(/^http:\/\//i, 'https://');
}

export function sanitizeAuthor(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!val || /^https?:\/\//i.test(val)) return '';
  return val;
}

const DEAD_TITLE_PATTERN =
  /^(discord|patreon|suggest a game|request a game|coming soon|ad|sponsor)$/i;

export function isValidGameEntry(title: string, rawUrl: string): boolean {
  const cleanTitle = title.trim();
  const cleanUrl = rawUrl.trim();
  if (!cleanTitle || !cleanUrl) return false;
  if (DEAD_TITLE_PATTERN.test(cleanTitle)) return false;
  if (/^(javascript:|data:|about:)/i.test(cleanUrl)) return false;
  return true;
}

export function parseGnMathZones(payload: unknown): CatalogGame[] {
  if (!Array.isArray(payload)) return [];
  const games: CatalogGame[] = [];

  for (let i = 0; i < payload.length; i++) {
    const item = payload[i] as Partial<RawGnMathZone>;
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id === 'number' && item.id < 0) continue;

    const title = String(item.name ?? '').trim();
    const rawUrl = String(item.url ?? '').trim();
    if (!isValidGameEntry(title, rawUrl) || !rawUrl.includes('{HTML_URL}')) continue;

    const htmlUrl = resolveGnMathHtmlUrl(rawUrl);
    const coverUrl = resolveGnMathCover(String(item.cover ?? ''));
    const assetBaseUrl = htmlUrl.slice(0, htmlUrl.lastIndexOf('/') + 1);

    games.push({
      id: `gn-${item.id ?? i}`,
      title,
      category: categorizeGameTitle(title, games.length),
      coverUrl,
      rawHtmlUrl: htmlUrl,
      assetBaseUrl,
      author: sanitizeAuthor(item.author),
      source: 'gn-math',
    });
  }

  return games;
}

export function parseCommunityGamesJson(
  payload: unknown,
  baseUrl: string,
): CatalogGame[] {
  if (!Array.isArray(payload)) return [];

  const firstValid = payload.find(
    (entry) => entry && typeof entry === 'object' && ('cover' in entry || 'url' in entry),
  ) as Record<string, unknown> | undefined;
  if (firstValid && typeof firstValid.url === 'string' && firstValid.url.includes('{HTML_URL}')) {
    return parseGnMathZones(payload);
  }

  const out: CatalogGame[] = [];
  for (let i = 0; i < payload.length; i++) {
    const item = payload[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;

    const title = String(item.name ?? item.title ?? '').trim();
    const rawUrl = String(item.url ?? item.gameUrl ?? item.link ?? '').trim();
    if (!isValidGameEntry(title, rawUrl)) continue;

    let resolvedUrl = rawUrl;
    if (!/^https?:\/\//i.test(rawUrl)) {
      try {
        resolvedUrl = new URL(rawUrl, baseUrl).toString();
      } catch {
        continue;
      }
    }

    const rawCover = String(item.cover ?? item.image ?? item.img ?? item.icon ?? '').trim();
    let coverUrl = '';
    if (rawCover) {
      if (/^https?:\/\//i.test(rawCover)) {
        coverUrl = rawCover;
      } else {
        try {
          coverUrl = new URL(rawCover, baseUrl).toString();
        } catch {
          coverUrl = '';
        }
      }
    }

    const assetBaseUrl = resolvedUrl.endsWith('/')
      ? resolvedUrl
      : resolvedUrl.slice(0, resolvedUrl.lastIndexOf('/') + 1);

    out.push({
      id: `community-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`,
      title,
      category: categorizeGameTitle(title, i),
      coverUrl,
      rawHtmlUrl: resolvedUrl,
      assetBaseUrl,
      author: sanitizeAuthor(item.author ?? ''),
      source: 'community',
    });
  }

  return out;
}

let cachedBuiltIn: CatalogGame[] | null = null;

export function parseExtraGamesCatalog(payload: unknown): CatalogGame[] {
  if (!Array.isArray(payload)) return [];
  const out: CatalogGame[] = [];
  for (let i = 0; i < payload.length; i++) {
    const item = payload[i] as Partial<RawExtraGame>;
    if (!item || typeof item !== 'object') continue;
    const title = String(item.t ?? '').trim();
    const rawHtmlUrl = String(item.u ?? '').trim();
    if (!isValidGameEntry(title, rawHtmlUrl)) continue;
    const author = sanitizeAuthor(item.a ?? '');
    const source: CatalogGame['source'] =
      author === 'Selenite Archive'
        ? 'selenite'
        : author === '3kh0 Archive'
          ? '3kh0'
          : author === 'GamePix'
            ? 'gamepix'
            : 'community';
    const assetBaseUrl = rawHtmlUrl.endsWith('/')
      ? rawHtmlUrl
      : rawHtmlUrl.slice(0, rawHtmlUrl.lastIndexOf('/') + 1);
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    out.push({
      id: `${source}-${slug}-${i}`,
      title,
      category: categorizeGameTitle(title, i + 900, item.c),
      coverUrl: String(item.i ?? '').trim(),
      rawHtmlUrl,
      assetBaseUrl,
      author,
      source,
      launchMode: item.m === 'iframe' ? 'iframe' : 'blob',
    });
  }
  return out;
}

export function getBuiltInGamesCatalog(): CatalogGame[] {
  if (!cachedBuiltIn) {
    const gn = parseGnMathZones(gnMathZonesRaw);
    const extra = parseExtraGamesCatalog(extraGamesRaw);
    cachedBuiltIn = mergeCatalogGames(gn, extra);
  }
  return cachedBuiltIn;
}

export function mergeCatalogGames(
  baseGames: CatalogGame[],
  incomingGames: CatalogGame[],
): CatalogGame[] {
  const merged = [...baseGames];
  const seen = new Set(baseGames.map((g) => g.title.toLowerCase()));
  for (const g of incomingGames) {
    const key = g.title.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(g);
    }
  }
  return merged;
}

export async function fetchAndMergeCommunityCatalog(
  baseGames: CatalogGame[],
  jsonUrl: string = GN_ZONES_URL,
): Promise<CatalogGame[]> {
  try {
    const parsed = new URL(jsonUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return baseGames;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(parsed.toString(), { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return baseGames;
    const data: unknown = await res.json();
    const incoming = parseCommunityGamesJson(data, parsed.origin);
    if (incoming.length > 0) {
      return mergeCatalogGames(baseGames, incoming);
    }
  } catch {
    // keep built-in catalog silently
  }

  return baseGames;
}

export function filterVisibleCatalogGames(
  games: CatalogGame[],
  disabledGameIds: string[],
): CatalogGame[] {
  if (!disabledGameIds.length) return games;
  const disabledSet = new Set(disabledGameIds);
  return games.filter((g) => !disabledSet.has(g.id));
}

export function getPinnedCatalogGames(
  games: CatalogGame[],
  pinnedGameIds: string[],
): CatalogGame[] {
  if (!pinnedGameIds.length) return [];
  const byId = new Map(games.map((g) => [g.id, g]));
  return pinnedGameIds
    .map((id) => byId.get(id))
    .filter((g): g is CatalogGame => Boolean(g));
}

export function filterCatalogGames(games: CatalogGame[], query: string): CatalogGame[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return games;
  return games.filter(
    (g) =>
      g.title.toLowerCase().includes(trimmed) ||
      g.category.toLowerCase().includes(trimmed) ||
      g.author.toLowerCase().includes(trimmed),
  );
}

export function prepareGameHtmlForBlob(
  rawHtml: string,
  assetBaseUrl: string,
  stripAds = true,
): string {
  let html = rawHtml;

  if (stripAds) {
    html = html.replace(
      /<script[^>]*(googletagmanager\.com\/gtag\/js|adinplay\.com|googlesyndication\.com)[^>]*>\s*<\/script>/gi,
      '',
    );
    html = html.replace(
      /<script[^>]*>[\s\S]*?(window\.dataLayer\s*=|aiptag|adsbygoogle)[\s\S]*?<\/script>/gi,
      '',
    );
  }

  html = html.replace(
    /<meta[^>]+http-equiv=["']?(Content-Security-Policy|X-Frame-Options)["']?[^>]*>/gi,
    '',
  );
  html = html.replace(/\s+nonce=["'][^"']*["']/gi, '');

  const hasBase = /<base\s+[^>]*href=/i.test(html);
  const darkBaseStyle = '<style>html,body{background-color:#040406;}</style>';
  const injectedHead = `${!hasBase && assetBaseUrl ? `<base href="${assetBaseUrl}">` : ''}${darkBaseStyle}`;

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (match) => `${match}\n${injectedHead}`);
  } else if (/<html[^>]*>/i.test(html)) {
    html = html.replace(/<html[^>]*>/i, (match) => `${match}\n<head>${injectedHead}</head>`);
  } else {
    html = `<!doctype html><html><head>${injectedHead}</head><body>${html}</body></html>`;
  }

  return html;
}

export function getGameSourceMirrors(
  game: CatalogGame,
  corsRelayTemplate = '/api/proxy?url={url}',
  options?: {
    includeBuiltinBackend?: boolean;
    cloudNodes?: CloudProxyNode[];
  },
): Array<{ label: string; url: string; requireProxyHeader?: boolean }> {
  const includeBuiltinBackend =
    options?.includeBuiltinBackend ?? !isStaticGithubPagesHost();
  const cloudNodes = options?.cloudNodes ?? [];

  const mirrors: Array<{ label: string; url: string; requireProxyHeader?: boolean }> = [];

  // Direct raw stream first (verified HTTP 200; avoids 403 CDN delay)
  mirrors.push({ label: 'Direct Stream', url: game.rawHtmlUrl });

  if (includeBuiltinBackend) {
    mirrors.push({
      label: 'Built-in Relay',
      url: `/api/proxy?url=${encodeURIComponent(game.rawHtmlUrl)}`,
      requireProxyHeader: true,
    });
  }

  for (const node of cloudNodes) {
    if (
      node.enabled &&
      (node.kind === 'firebase-proxy' || node.kind === 'worker' || node.kind === 'cors-relay') &&
      /^https?:\/\//i.test(node.url)
    ) {
      mirrors.push({
        label: `Cloud · ${node.label}`,
        url: buildRelayRequestUrl(node.url, game.rawHtmlUrl),
      });
    }
  }

  const cleanRelay = corsRelayTemplate.trim();
  if (cleanRelay && !cleanRelay.startsWith('/api/proxy')) {
    mirrors.push({
      label: 'Custom Relay',
      url: buildRelayRequestUrl(cleanRelay, game.rawHtmlUrl),
    });
  }

  return mirrors;
}

export async function fetchGameHtmlWithFailover(
  game: CatalogGame,
  corsRelayTemplate = '/api/proxy?url={url}',
  timeoutPerMirrorMs = 2400,
  stripAds = true,
  options?: {
    includeBuiltinBackend?: boolean;
    cloudNodes?: CloudProxyNode[];
  },
): Promise<{
  ok: boolean;
  html: string;
  via: string;
  latencyMs: number;
  error?: string;
}> {
  const mirrors = getGameSourceMirrors(game, corsRelayTemplate, options);
  let lastError = `Timed out loading ${game.title}`;

  for (const mirror of mirrors) {
    const started = Date.now();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutPerMirrorMs);
      const res = await fetch(mirror.url, { signal: ctrl.signal });
      clearTimeout(timer);

      if (mirror.requireProxyHeader && res.headers.get('X-Lux-Proxy') !== '1') {
        continue;
      }

      if (!res.ok) {
        lastError = `${mirror.label} returned HTTP ${res.status}`;
        continue;
      }

      const raw = await res.text();
      if (!raw.trim() || (!raw.includes('<') && raw.trim().startsWith('{'))) {
        lastError = `${mirror.label} did not return valid HTML`;
        continue;
      }

      return {
        ok: true,
        html: prepareGameHtmlForBlob(raw, game.assetBaseUrl, stripAds),
        via: mirror.label,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      lastError =
        err instanceof Error && err.name === 'AbortError'
          ? `${mirror.label} timed out (${timeoutPerMirrorMs}ms)`
          : err instanceof Error
            ? `${mirror.label}: ${err.message}`
            : 'Network error';
    }
  }

  return {
    ok: false,
    html: '',
    via: 'none',
    latencyMs: 0,
    error: lastError,
  };
}
