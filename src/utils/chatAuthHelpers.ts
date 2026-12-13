export const CHAT_AUTH_EMAIL_DOMAIN = 'users.luxunblocker.app';
export const MIN_CHAT_USERNAME_LEN = 3;
export const MAX_CHAT_USERNAME_LEN = 24;
export const MIN_CHAT_PASSWORD_LEN = 6;

export function normalizeChatUsername(raw: string): string {
  return raw.trim();
}

export function validateChatUsername(raw: string): {
  ok: boolean;
  username: string;
  error?: string;
} {
  const username = normalizeChatUsername(raw);
  if (username.length < MIN_CHAT_USERNAME_LEN) {
    return {
      ok: false,
      username,
      error: `Username must be at least ${MIN_CHAT_USERNAME_LEN} characters.`,
    };
  }
  if (username.length > MAX_CHAT_USERNAME_LEN) {
    return {
      ok: false,
      username,
      error: `Username must be at most ${MAX_CHAT_USERNAME_LEN} characters.`,
    };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return {
      ok: false,
      username,
      error: 'Username can only use letters, numbers, underscores, dots, or hyphens.',
    };
  }
  return { ok: true, username };
}

export function validateChatPassword(raw: string): {
  ok: boolean;
  error?: string;
} {
  if (!raw || raw.length < MIN_CHAT_PASSWORD_LEN) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_CHAT_PASSWORD_LEN} characters.`,
    };
  }
  return { ok: true };
}

export function usernameToSyntheticEmail(username: string): string {
  const clean = normalizeChatUsername(username).toLowerCase();
  return `${clean}@${CHAT_AUTH_EMAIL_DOMAIN}`;
}

export function extractChatDisplayName(input: {
  displayName?: string | null;
  email?: string | null;
}): string {
  const display = (input.displayName ?? '').trim();
  if (display) return display.slice(0, MAX_CHAT_USERNAME_LEN);
  const email = (input.email ?? '').trim();
  if (!email) return 'member';
  const atIndex = email.indexOf('@');
  const prefix = atIndex > 0 ? email.slice(0, atIndex) : email;
  return prefix.slice(0, MAX_CHAT_USERNAME_LEN) || 'member';
}

export function mapChatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (msg.includes('auth/email-already-in-use')) {
    return 'That username is already taken. Try logging in instead.';
  }
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return 'Incorrect username or password.';
  }
  if (msg.includes('auth/weak-password')) {
    return `Password must be at least ${MIN_CHAT_PASSWORD_LEN} characters.`;
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Enable Email/Password sign-in in Firebase Console Authentication to allow username accounts.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many attempts. Wait a moment before trying again.';
  }
  if (msg.includes('auth/network-request-failed')) {
    return 'Network error while reaching authentication service.';
  }
  return msg || 'Authentication failed.';
}
