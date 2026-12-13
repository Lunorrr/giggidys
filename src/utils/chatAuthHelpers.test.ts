import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractChatDisplayName,
  mapChatAuthError,
  usernameToSyntheticEmail,
  validateChatPassword,
  validateChatUsername,
} from './chatAuthHelpers';

test('validateChatUsername enforces length and character rules', () => {
  assert.equal(validateChatUsername('ab').ok, false);
  assert.equal(validateChatUsername('bad name!').ok, false);
  assert.equal(validateChatUsername('  Shadow_Fox.01  ').ok, true);
  assert.equal(validateChatUsername('  Shadow_Fox.01  ').username, 'Shadow_Fox.01');
});

test('validateChatPassword requires minimum 6 chars and maps synthetic emails deterministically', () => {
  assert.equal(validateChatPassword('12345').ok, false);
  assert.equal(validateChatPassword('123456').ok, true);
  assert.equal(usernameToSyntheticEmail('Nova_99'), 'nova_99@users.luxunblocker.app');
});

test('extractChatDisplayName hides synthetic email domains cleanly', () => {
  assert.equal(
    extractChatDisplayName({ displayName: 'Nova_99', email: 'nova_99@users.luxunblocker.app' }),
    'Nova_99',
  );
  assert.equal(
    extractChatDisplayName({ displayName: null, email: 'kuro@users.luxunblocker.app' }),
    'kuro',
  );
});

test('mapChatAuthError translates Firebase auth codes into clear messages', () => {
  assert.match(mapChatAuthError(new Error('auth/email-already-in-use')), /already taken/i);
  assert.match(mapChatAuthError(new Error('auth/invalid-credential')), /Incorrect username/i);
  assert.match(mapChatAuthError(new Error('auth/operation-not-allowed')), /Email\/Password/i);
});
