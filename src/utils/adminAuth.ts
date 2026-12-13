export interface AdminVaultRecord {
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  saltHex: string;
  hashHex: string;
  updatedAt: number;
}

export interface AdminLockoutState {
  failedAttempts: number;
  lockedUntil: number;
}

export interface AdminSessionState {
  unlockedAt: number;
  expiresAt: number;
  token: string;
}

export type AnnouncementTone = 'neutral' | 'silver' | 'amber' | 'alert';

export interface AdminSiteConfig {
  lockdownEnabled: boolean;
  lockdownTitle: string;
  lockdownMessage: string;
  announcement: {
    enabled: boolean;
    text: string;
    tone: AnnouncementTone;
    pinned: boolean;
    dismissible: boolean;
  };
  features: {
    appsEnabled: boolean;
    gamesEnabled: boolean;
    chatEnabled: boolean;
    chatLocked: boolean;
    settingsEnabled: boolean;
    aboutBlankEnabled: boolean;
    disableAds: boolean;
  };
  cloudProxy: {
    enabled: boolean;
    corsRelayUrl: string;
    wispUrl: string;
    customProxyUrl: string;
  };
  pinnedGameIds: string[];
  disabledGameIds: string[];
}

export const ADMIN_STORAGE_KEYS = {
  vault: 'lux_admin_vault_v1',
  lockout: 'lux_admin_lockout_v1',
  session: 'lux_admin_session_v1',
  siteConfig: 'lux_admin_site_config_v1',
};

export const ADMIN_SESSION_TTL_MS = 15 * 60 * 1000;
export const PBKDF2_ITERATIONS = 150000;

export const DEFAULT_ADMIN_SITE_CONFIG: AdminSiteConfig = {
  lockdownEnabled: false,
  lockdownTitle: 'Scheduled Maintenance',
  lockdownMessage:
    'Lux Unblocker is temporarily paused for maintenance. Authorized operators may unlock below.',
  announcement: {
    enabled: false,
    text: '',
    tone: 'silver',
    pinned: false,
    dismissible: true,
  },
  features: {
    appsEnabled: true,
    gamesEnabled: true,
    chatEnabled: true,
    chatLocked: false,
    settingsEnabled: true,
    aboutBlankEnabled: true,
    disableAds: true,
  },
  cloudProxy: {
    enabled: false,
    corsRelayUrl: '',
    wispUrl: '',
    customProxyUrl: '',
  },
  pinnedGameIds: [],
  disabledGameIds: [],
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (!clean || clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateRandomHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function derivePasscodeDigestHex(
  passcode: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }

  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const salt = hexToBytes(saltHex);
  const saltBuffer = new Uint8Array(salt).buffer;
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  return bytesToHex(new Uint8Array(bits));
}

export async function createAdminVaultRecord(passcode: string): Promise<AdminVaultRecord> {
  const trimmed = passcode.trim();
  if (trimmed.length < 8) {
    throw new Error('Passcode must be at least 8 characters.');
  }
  const saltHex = generateRandomHex(16);
  const hashHex = await derivePasscodeDigestHex(trimmed, saltHex, PBKDF2_ITERATIONS);
  return {
    algorithm: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    saltHex,
    hashHex,
    updatedAt: Date.now(),
  };
}

export async function verifyPasscodeAgainstVault(
  passcode: string,
  vault: AdminVaultRecord,
): Promise<boolean> {
  const trimmed = passcode.trim();
  if (!trimmed || !vault?.saltHex || !vault?.hashHex) return false;
  const candidateHex = await derivePasscodeDigestHex(
    trimmed,
    vault.saltHex,
    vault.iterations || PBKDF2_ITERATIONS,
  );
  return timingSafeEqualHex(candidateHex, vault.hashHex);
}

export function computeNextLockoutState(
  prev: AdminLockoutState,
  now = Date.now(),
): AdminLockoutState {
  const failedAttempts = prev.failedAttempts + 1;
  let cooldownMs = 0;
  if (failedAttempts >= 7) {
    cooldownMs = 300_000;
  } else if (failedAttempts >= 5) {
    cooldownMs = 120_000;
  } else if (failedAttempts >= 3) {
    cooldownMs = 30_000;
  }
  return {
    failedAttempts,
    lockedUntil: cooldownMs > 0 ? now + cooldownMs : 0,
  };
}

export function getRemainingLockoutSeconds(
  lockout: AdminLockoutState,
  now = Date.now(),
): number {
  if (!lockout.lockedUntil || lockout.lockedUntil <= now) return 0;
  return Math.ceil((lockout.lockedUntil - now) / 1000);
}

export function readStoredVault(): AdminVaultRecord | null {
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEYS.vault);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminVaultRecord>;
    if (
      parsed.algorithm === 'PBKDF2-SHA256' &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string'
    ) {
      return parsed as AdminVaultRecord;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredVault(vault: AdminVaultRecord): void {
  localStorage.setItem(ADMIN_STORAGE_KEYS.vault, JSON.stringify(vault));
}

export function clearStoredVault(): void {
  localStorage.removeItem(ADMIN_STORAGE_KEYS.vault);
  localStorage.removeItem(ADMIN_STORAGE_KEYS.lockout);
  sessionStorage.removeItem(ADMIN_STORAGE_KEYS.session);
}

export function readLockoutState(): AdminLockoutState {
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEYS.lockout);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<AdminLockoutState>;
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

export function saveLockoutState(state: AdminLockoutState): void {
  localStorage.setItem(ADMIN_STORAGE_KEYS.lockout, JSON.stringify(state));
}

export function createAdminSession(ttlMs = ADMIN_SESSION_TTL_MS): AdminSessionState {
  const now = Date.now();
  const session: AdminSessionState = {
    unlockedAt: now,
    expiresAt: now + ttlMs,
    token: generateRandomHex(24),
  };
  try {
    sessionStorage.setItem(ADMIN_STORAGE_KEYS.session, JSON.stringify(session));
  } catch {
    // ignore sessionStorage restriction
  }
  return session;
}

export function readActiveAdminSession(now = Date.now()): AdminSessionState | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_STORAGE_KEYS.session);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSessionState>;
    if (
      typeof parsed.token === 'string' &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now
    ) {
      return parsed as AdminSessionState;
    }
    sessionStorage.removeItem(ADMIN_STORAGE_KEYS.session);
    return null;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  try {
    sessionStorage.removeItem(ADMIN_STORAGE_KEYS.session);
  } catch {
    // ignore
  }
}

export function normalizeAdminSiteConfig(raw: unknown): AdminSiteConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AdminSiteConfig>;
  return {
    lockdownEnabled: Boolean(obj.lockdownEnabled),
    lockdownTitle:
      typeof obj.lockdownTitle === 'string' && obj.lockdownTitle.trim()
        ? obj.lockdownTitle.slice(0, 120)
        : DEFAULT_ADMIN_SITE_CONFIG.lockdownTitle,
    lockdownMessage:
      typeof obj.lockdownMessage === 'string' && obj.lockdownMessage.trim()
        ? obj.lockdownMessage.slice(0, 500)
        : DEFAULT_ADMIN_SITE_CONFIG.lockdownMessage,
    announcement: {
      enabled: Boolean(obj.announcement?.enabled),
      text: typeof obj.announcement?.text === 'string' ? obj.announcement.text.slice(0, 500) : '',
      tone:
        obj.announcement?.tone === 'neutral' ||
        obj.announcement?.tone === 'silver' ||
        obj.announcement?.tone === 'amber' ||
        obj.announcement?.tone === 'alert'
          ? obj.announcement.tone
          : 'silver',
      pinned: Boolean(obj.announcement?.pinned),
      dismissible: obj.announcement?.dismissible ?? true,
    },
    features: {
      appsEnabled: obj.features?.appsEnabled ?? true,
      gamesEnabled: obj.features?.gamesEnabled ?? true,
      chatEnabled: obj.features?.chatEnabled ?? true,
      chatLocked: obj.features?.chatLocked ?? false,
      settingsEnabled: obj.features?.settingsEnabled ?? true,
      aboutBlankEnabled: obj.features?.aboutBlankEnabled ?? true,
      disableAds: obj.features?.disableAds ?? true,
    },
    cloudProxy: {
      enabled: Boolean(obj.cloudProxy?.enabled),
      corsRelayUrl:
        typeof obj.cloudProxy?.corsRelayUrl === 'string'
          ? obj.cloudProxy.corsRelayUrl.slice(0, 400)
          : '',
      wispUrl:
        typeof obj.cloudProxy?.wispUrl === 'string' ? obj.cloudProxy.wispUrl.slice(0, 400) : '',
      customProxyUrl:
        typeof obj.cloudProxy?.customProxyUrl === 'string'
          ? obj.cloudProxy.customProxyUrl.slice(0, 400)
          : '',
    },
    pinnedGameIds: Array.isArray(obj.pinnedGameIds)
      ? obj.pinnedGameIds.filter((x): x is string => typeof x === 'string').slice(0, 100)
      : [],
    disabledGameIds: Array.isArray(obj.disabledGameIds)
      ? obj.disabledGameIds.filter((x): x is string => typeof x === 'string').slice(0, 300)
      : [],
  };
}

export function readStoredAdminSiteConfig(): AdminSiteConfig {
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEYS.siteConfig);
    if (!raw) return DEFAULT_ADMIN_SITE_CONFIG;
    return normalizeAdminSiteConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_ADMIN_SITE_CONFIG;
  }
}

export function saveStoredAdminSiteConfig(config: AdminSiteConfig): void {
  try {
    localStorage.setItem(ADMIN_STORAGE_KEYS.siteConfig, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}
