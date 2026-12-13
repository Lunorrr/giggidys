import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXTERNAL_SERVER_ID,
  VIDEO_EMBED_SERVERS,
  buildServerTargetUrl,
  sanitizeExternalMediaId,
} from './mediaServers.ts';

test('DEFAULT_EXTERNAL_SERVER_ID defaults to vidzee (vidzee.wtf)', () => {
  assert.equal(DEFAULT_EXTERNAL_SERVER_ID, 'vidzee');
  const resolved = buildServerTargetUrl({
    serverId: DEFAULT_EXTERNAL_SERVER_ID,
    externalId: '550',
    mediaType: 'movie',
    proxyThroughLuxGateway: true,
  });
  assert.equal(resolved.rawUrl, 'https://player.vidzee.wtf/embed/movie/550');
  assert.equal(resolved.frameUrl, '/gw/https/player.vidzee.wtf/embed/movie/550');
});

test('VIDEO_EMBED_SERVERS includes Direct, Archive, and all requested mirror domains', () => {
  const labels = new Set(VIDEO_EMBED_SERVERS.map((s) => s.label));
  for (const expected of [
    'Direct MP4 Stream',
    'Archive Player',
    'embed.filmu.in',
    'vidsrc.to',
    'vidzee.wtf',
    'vidzee.wtf/v2/',
    'mappletv.uk',
    'mapple.uk',
    'mapplee.com',
    'mapple.rip',
    'cinemaos.in',
    'vidnest.fun',
    'moviesapi.to',
    'vidrock.ru',
    'nxsha.space',
    'vidsuper.net',
    'vidcore.net',
    'vidfast.vc',
  ]) {
    assert.ok(labels.has(expected), `Expected server ${expected} to be registered`);
  }
});

test('buildServerTargetUrl builds movie and TV URLs cleanly', () => {
  const movie = buildServerTargetUrl({
    serverId: 'cinemaos',
    externalId: 'tt0063350',
    mediaType: 'movie',
  });
  assert.equal(movie.rawUrl, 'https://cinemaos.in/player/tt0063350');

  const tv = buildServerTargetUrl({
    serverId: 'vidzee-v2',
    externalId: '1399',
    mediaType: 'tv',
    season: 2,
    episode: 5,
    proxyThroughLuxGateway: true,
  });
  assert.equal(tv.rawUrl, 'https://player.vidzee.wtf/v2/embed/tv/1399/2/5');
  assert.equal(tv.frameUrl, '/gw/https/player.vidzee.wtf/v2/embed/tv/1399/2/5');
});

test('sanitizeExternalMediaId strips unsafe characters', () => {
  assert.equal(sanitizeExternalMediaId('  tt12345/?<script> '), 'tt12345script');
  assert.equal(sanitizeExternalMediaId('550'), '550');
});
