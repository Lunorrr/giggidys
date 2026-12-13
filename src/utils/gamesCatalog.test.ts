import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_CATEGORIES,
  filterCatalogGames,
  getBuiltInGamesCatalog,
  mergeCatalogGames,
  parseCommunityGamesJson,
  parseGnMathZones,
  prepareGameHtmlForBlob,
} from './gamesCatalog';

test('built-in catalog loads 4,000+ real games with covers and playable URLs across all 8 categories', () => {
  const catalog = getBuiltInGamesCatalog();
  assert.ok(catalog.length >= 4000, `Expected >= 4000 games, got ${catalog.length}`);

  const sample = catalog[0];
  assert.ok(sample.coverUrl.startsWith('https://raw.githubusercontent.com/gn-math/covers/main/'));
  assert.ok(sample.rawHtmlUrl.startsWith('https://raw.githubusercontent.com/gn-math/html/main/'));
  assert.ok(sample.assetBaseUrl.endsWith('/'));

  for (const cat of GAME_CATEGORIES) {
    const count = catalog.filter((g) => g.category === cat).length;
    assert.ok(count >= 40, `Expected >= 40 games in ${cat}, got ${count}`);
  }
});

test('parseGnMathZones skips negative ad entries, strips URL authors, and resolves template tokens', () => {
  const parsed = parseGnMathZones([
    { id: -1, name: 'Discord Banner', cover: '{COVER_URL}/dc.png', url: 'https://discord.gg/x' },
    { id: 1, name: 'OvO', cover: '{COVER_URL}/1.png', url: '{HTML_URL}/1-fix2.html', author: 'Dedra Games' },
    { id: 2, name: 'Turbo Stars', cover: '{COVER_URL}/2.png', url: '{HTML_URL}/2.html', author: 'https://play.google.com/store/apps/details?id=com.turbo.stars' },
  ]);

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'OvO');
  assert.equal(parsed[0].author, 'Dedra Games');
  assert.equal(parsed[0].coverUrl, 'https://raw.githubusercontent.com/gn-math/covers/main/1.png');
  assert.equal(parsed[0].rawHtmlUrl, 'https://raw.githubusercontent.com/gn-math/html/main/1-fix2.html');
  assert.equal(parsed[1].author, '');
});

test('parseCommunityGamesJson normalizes relative URLs and cover images', () => {
  const parsed = parseCommunityGamesJson(
    [
      {
        name: 'Slope Classic',
        url: 'games/slope/index.html',
        cover: 'covers/slope.png',
      },
      { name: '', url: 'invalid' },
    ],
    'https://example-arcade.github.io/',
  );

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].rawHtmlUrl, 'https://example-arcade.github.io/games/slope/index.html');
  assert.equal(parsed[0].coverUrl, 'https://example-arcade.github.io/covers/slope.png');
});

test('prepareGameHtmlForBlob injects base URL when missing and strips tracker/ad scripts', () => {
  const input = `<html><head><script async src="https://www.googletagmanager.com/gtag/js?id=G-123"></script><script src="https://api.adinplay.com/libs/aiptag/assets/adsbygoogle.js"></script><script nonce="abc">console.log("ok")</script></head><body><canvas></canvas></body></html>`;
  const output = prepareGameHtmlForBlob(input, 'https://raw.githubusercontent.com/gn-math/html/main/');

  assert.ok(output.includes('<base href="https://raw.githubusercontent.com/gn-math/html/main/">'));
  assert.ok(!output.includes('googletagmanager.com'));
  assert.ok(!output.includes('adinplay.com'));
  assert.ok(!output.includes('nonce='));
});

test('mergeCatalogGames deduplicates by title and filterCatalogGames narrows results', () => {
  const base = getBuiltInGamesCatalog();
  const merged = mergeCatalogGames(base, [
    { ...base[0], id: 'dup-bowmasters' },
    {
      id: 'unique-lux-game',
      title: 'Lux Drift Arena',
      category: 'Sports',
      coverUrl: 'https://example.com/cover.png',
      rawHtmlUrl: 'https://example.com/game.html',
      assetBaseUrl: 'https://example.com/',
      author: 'Studio',
      source: 'community',
    },
  ]);

  assert.equal(merged.length, base.length + 1);
  const ovoHits = filterCatalogGames(merged, 'ovo');
  assert.ok(ovoHits.some((g) => g.title === 'OvO'));
});

test('getGameSourceMirrors prioritizes Direct Stream, Built-in Relay, Cloud Nodes, and Custom Relay', async () => {
  const {
    filterVisibleCatalogGames,
    getGameSourceMirrors,
    getPinnedCatalogGames,
  } = await import('./gamesCatalog');
  const parsed = parseGnMathZones([
    { id: 10, name: 'Discord', cover: '{COVER_URL}/10.png', url: '{HTML_URL}/10.html' },
    { id: 1, name: 'OvO', cover: '{COVER_URL}/1.png', url: '{HTML_URL}/1-fix2.html' },
    { id: 203, name: 'DOOM', cover: '{COVER_URL}/203.png', url: '{HTML_URL}/203.html' },
  ]);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].category, 'Ports & Retro');

  const visible = filterVisibleCatalogGames(parsed, ['gn-1']);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, 'gn-203');

  const pinned = getPinnedCatalogGames(parsed, ['gn-203']);
  assert.equal(pinned.length, 1);
  assert.equal(pinned[0].title, 'DOOM');

  const mirrors = getGameSourceMirrors(parsed[0], 'https://relay.example.com/?url={url}', {
    includeBuiltinBackend: true,
    cloudNodes: [
      {
        id: 'fb-game',
        label: 'Firebase Edge',
        kind: 'firebase-proxy',
        url: 'https://us-central1-demo.cloudfunctions.net/luxProxy?url={url}',
        enabled: true,
        priority: 1,
      },
    ],
  });
  assert.equal(mirrors.length, 4);
  assert.ok(mirrors[0].url.startsWith('https://raw.githubusercontent.com/gn-math/html/main/'));
  assert.ok(mirrors[1].url.startsWith('/api/proxy?url='));
  assert.ok(mirrors[2].url.includes('cloudfunctions.net/luxProxy'));
});
