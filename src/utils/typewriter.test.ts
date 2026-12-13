import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHeroTypewriterPhrases, stepTypewriter } from './typewriter';

test('buildHeroTypewriterPhrases includes beta messaging, GTA 3, game count, and TikTok/VM highlights', () => {
  const phrases = buildHeroTypewriterPhrases(898);
  assert.ok(phrases.length >= 4);
  assert.ok(phrases[0].toLowerCase().includes('beta'));
  assert.ok(phrases.some((p) => p.includes('GTA 3') && p.includes('898')));
  assert.ok(phrases.some((p) => p.includes('TikTok') && p.includes('Win11')));
});

test('stepTypewriter types through a phrase, pauses, deletes back to zero, and advances', () => {
  const phrases = ['Hi!', 'Next'];
  let state = { phraseIndex: 0, charIndex: 0, phase: 'typing' as const };

  for (let i = 0; i < 3; i++) {
    state = stepTypewriter(state, phrases).nextState as typeof state;
  }
  assert.equal(state.charIndex, 3);
  assert.equal(state.phase, 'pausing');

  state = stepTypewriter(state, phrases).nextState as typeof state;
  assert.equal(state.phase, 'deleting');

  for (let i = 0; i < 3; i++) {
    state = stepTypewriter(state, phrases).nextState as typeof state;
  }
  assert.equal(state.charIndex, 0);
  assert.equal(state.phase, 'typing');
  assert.equal(state.phraseIndex, 1);
});
