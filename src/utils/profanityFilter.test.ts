import test from 'node:test';
import assert from 'node:assert/strict';
import { censorHandle, censorText, containsProfanity } from './profanityFilter';

test('censorText masks explicit profanity and slurs while preserving normal sentences', () => {
  const clean = censorText('Hey everyone, lets play Slope or GTA 3!');
  assert.equal(clean, 'Hey everyone, lets play Slope or GTA 3!');
  assert.equal(containsProfanity(clean), false);

  const censored = censorText('what the fuck is this shit?!');
  assert.ok(!censored.toLowerCase().includes('fuck'));
  assert.ok(!censored.toLowerCase().includes('shit'));
  assert.ok(censored.includes('f***'));
  assert.ok(censored.includes('s***'));
  assert.equal(containsProfanity('what the fuck is this shit?!'), true);
});

test('censorText catches leet-speak bypass attempts and avoids false positives on Scunthorpe/classic words', () => {
  const leet = censorText('you are a b!tch and f4ggot');
  assert.ok(!leet.toLowerCase().includes('b!tch'));
  assert.ok(!leet.toLowerCase().includes('f4ggot'));

  assert.equal(censorText('classic assembly class pass grass'), 'classic assembly class pass grass');
  assert.equal(censorText('https://github.com/example/shitake'), 'https://github.com/example/shitake');
});

test('censorHandle masks profane usernames cleanly', () => {
  const h = censorHandle('asshole99');
  assert.ok(!h.toLowerCase().includes('asshole'));
  assert.ok(h.includes('*'));
});
