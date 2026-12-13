import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADMIN_SITE_CONFIG,
  computeNextLockoutState,
  createAdminVaultRecord,
  getRemainingLockoutSeconds,
  normalizeAdminSiteConfig,
  timingSafeEqualHex,
  verifyPasscodeAgainstVault,
} from './adminAuth';

test('Web Crypto PBKDF2 vault creates salted digest and verifies passcodes securely', async () => {
  const vault = await createAdminVaultRecord('ObsidianVault#99');
  assert.equal(vault.algorithm, 'PBKDF2-SHA256');
  assert.equal(vault.saltHex.length, 32);
  assert.equal(vault.hashHex.length, 64);

  assert.equal(await verifyPasscodeAgainstVault('ObsidianVault#99', vault), true);
  assert.equal(await verifyPasscodeAgainstVault('wrong-passcode', vault), false);
});

test('createAdminVaultRecord rejects short passcodes and timingSafeEqualHex compares strictly', async () => {
  await assert.rejects(() => createAdminVaultRecord('short'), /at least 8 characters/);
  assert.equal(timingSafeEqualHex('abcd1234', 'abcd1234'), true);
  assert.equal(timingSafeEqualHex('abcd1234', 'abcd1235'), false);
  assert.equal(timingSafeEqualHex('abc', 'abcd'), false);
});

test('progressive failed-attempt lockout applies escalating cooldowns', () => {
  const now = 1_700_000_000_000;
  let state = { failedAttempts: 0, lockedUntil: 0 };

  state = computeNextLockoutState(state, now);
  assert.equal(state.failedAttempts, 1);
  assert.equal(getRemainingLockoutSeconds(state, now), 0);

  state = computeNextLockoutState(state, now);
  assert.equal(state.failedAttempts, 2);
  assert.equal(getRemainingLockoutSeconds(state, now), 0);

  state = computeNextLockoutState(state, now);
  assert.equal(state.failedAttempts, 3);
  assert.equal(getRemainingLockoutSeconds(state, now), 30);

  state = computeNextLockoutState({ failedAttempts: 4, lockedUntil: 0 }, now);
  assert.equal(getRemainingLockoutSeconds(state, now), 120);

  state = computeNextLockoutState({ failedAttempts: 6, lockedUntil: 0 }, now);
  assert.equal(getRemainingLockoutSeconds(state, now), 300);
});

test('normalizeAdminSiteConfig preserves defaults and sanitizes malformed values', () => {
  const normalized = normalizeAdminSiteConfig({
    lockdownEnabled: true,
    lockdownTitle: 'Maintenance',
    announcement: { enabled: true, text: 'Update live', tone: 'amber', pinned: true },
    features: { appsEnabled: false, aboutBlankEnabled: false, chatEnabled: false, chatLocked: true },
    cloudProxy: { enabled: true, corsRelayUrl: 'https://us-central1-test.cloudfunctions.net/luxProxy' },
    pinnedGameIds: ['gn-1', 42],
    disabledGameIds: ['gn-2'],
  });

  assert.equal(normalized.lockdownEnabled, true);
  assert.equal(normalized.lockdownTitle, 'Maintenance');
  assert.equal(normalized.announcement.tone, 'amber');
  assert.equal(normalized.announcement.pinned, true);
  assert.equal(normalized.features.appsEnabled, false);
  assert.equal(normalized.features.gamesEnabled, true);
  assert.equal(normalized.features.chatEnabled, false);
  assert.equal(normalized.features.chatLocked, true);
  assert.equal(normalized.features.aboutBlankEnabled, false);
  assert.equal(normalized.cloudProxy.enabled, true);
  assert.equal(normalized.cloudProxy.corsRelayUrl, 'https://us-central1-test.cloudfunctions.net/luxProxy');
  assert.deepEqual(normalized.pinnedGameIds, ['gn-1']);
  assert.deepEqual(normalized.disabledGameIds, ['gn-2']);

  assert.deepEqual(normalizeAdminSiteConfig(null), DEFAULT_ADMIN_SITE_CONFIG);
});
