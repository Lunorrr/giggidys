import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildConversationPrompt,
  extractOpenAiReplyText,
  mapModelToStaticEdge,
  parseGradioSseReply,
  STATIC_AI_MODELS,
} from './clientAiEngine.ts';
import {
  CURATED_ARCHIVE_FILMS,
  CURATED_FALLBACK_MOVIES,
  getStaticArchiveCinemaItems,
  normalizeDirectCinemetaItem,
  unwrapStaticImageUrl,
} from './clientCinemaEngine.ts';
import {
  CURATED_ARCHIVE_RELEASES,
  decodeHtmlEntities,
  extractSaavnArtist,
  formatMusicDuration,
  normalizeSaavnSongItem,
  pickBestMatchingSaavnSong,
  pickBestSaavnUrl,
  upgradeItunesArtworkUrl,
} from './clientMusicEngine.ts';
import { resolveDirectOrProxyImage } from './runtimeEnv.ts';

test('normalizeDirectCinemetaItem normalizes titles, posters, and curated fallback cinema items', () => {
  const mapped = normalizeDirectCinemetaItem(
    {
      id: 'tt0944947',
      type: 'series',
      name: 'Game of Thrones',
      releaseInfo: '2011–2019',
      imdbRating: '9.2',
      genres: ['Action', 'Adventure', 'Drama'],
      poster: 'https://images.metahub.space/poster/medium/tt0944947/img',
    },
    'series',
  );

  assert.ok(mapped);
  assert.equal(mapped.id, 'tt0944947');
  assert.equal(mapped.mediaType, 'series');
  assert.equal(mapped.rating, '9.2');
  assert.ok(CURATED_FALLBACK_MOVIES.length >= 4);
  assert.ok(CURATED_ARCHIVE_FILMS.length >= 4);
  assert.equal(getStaticArchiveCinemaItems().length, CURATED_ARCHIVE_FILMS.length);
});

test('unwrapStaticImageUrl and resolveDirectOrProxyImage handle static vs backend poster URLs cleanly', () => {
  const proxied =
    '/api/media/image?url=https%3A%2F%2Fimages.metahub.space%2Fposter%2Fsmall%2Ftt0133093%2Fimg&title=Matrix';

  assert.equal(
    unwrapStaticImageUrl(proxied, 'tt0133093'),
    'https://images.metahub.space/poster/small/tt0133093/img',
  );
  assert.equal(
    unwrapStaticImageUrl('', 'tt0133093'),
    'https://images.metahub.space/poster/medium/tt0133093/img',
  );

  const directUrl = 'https://images.metahub.space/poster/small/tt0133093/img';
  assert.equal(resolveDirectOrProxyImage(directUrl, 'Matrix', false), directUrl);
  assert.equal(
    resolveDirectOrProxyImage(directUrl, 'Matrix', true),
    '/api/media/image?url=https%3A%2F%2Fimages.metahub.space%2Fposter%2Fsmall%2Ftt0133093%2Fimg&title=Matrix',
  );
});

test('music helpers format durations, upgrade iTunes artwork, and include curated archive items', () => {
  assert.equal(formatMusicDuration(215), '3:35');
  assert.equal(formatMusicDuration(0), '');
  assert.equal(
    upgradeItunesArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/Music/v4/cover/100x100bb.jpg'),
    'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/cover/600x600bb.jpg',
  );
  assert.ok(CURATED_ARCHIVE_RELEASES.length >= 4);
  assert.ok(CURATED_ARCHIVE_RELEASES.every((item) => item.id && item.title && item.coverUrl));
});

test('full-track Saavn helpers decode entities, prefer 320kbps HTTPS streams, and match original songs over remixes', () => {
  assert.equal(decodeHtmlEntities('Blinding &amp; Lights &#039;20&apos; &quot;HD&quot;'), 'Blinding & Lights \'20\' "HD"');

  const pickedAudio = pickBestSaavnUrl([
    { quality: '96kbps', url: 'http://aac.saavncdn.com/track_96.mp4' },
    { quality: '320kbps', url: 'http://aac.saavncdn.com/track_320.mp4' },
    { quality: '160kbps', url: 'https://aac.saavncdn.com/track_160.mp4' },
  ]);
  assert.equal(pickedAudio, 'https://aac.saavncdn.com/track_320.mp4');

  const normalized = normalizeSaavnSongItem({
    id: 'abc123',
    name: 'Blinding Lights &amp; Encore',
    year: '2020',
    duration: 204,
    album: { id: 'alb9', name: 'After Hours' },
    artists: { primary: [{ name: 'The Weeknd' }] },
    image: [{ quality: '500x500', url: 'https://c.saavncdn.com/cover_500x500.jpg' }],
    downloadUrl: [{ quality: '320kbps', url: 'https://aac.saavncdn.com/bl_320.mp4' }],
  });

  assert.ok(normalized);
  assert.equal(normalized.id, 'sv:abc123:alb9');
  assert.equal(normalized.title, 'Blinding Lights & Encore');
  assert.equal(normalized.artist, 'The Weeknd');
  assert.equal(normalized.year, '2020 · 3:24');
  assert.equal(normalized.fullTrack, true);

  const match = pickBestMatchingSaavnSong(
    [
      {
        id: 'remix1',
        name: 'Blinding Lights (Nightcore)',
        duration: 140,
        artists: { primary: [{ name: 'Random DJ' }] },
        downloadUrl: [{ quality: '320kbps', url: 'https://aac.saavncdn.com/remix.mp4' }],
      },
      {
        id: 'orig1',
        name: 'Blinding Lights',
        duration: 204,
        artists: { primary: [{ name: 'The Weeknd' }] },
        downloadUrl: [{ quality: '320kbps', url: 'https://aac.saavncdn.com/orig.mp4' }],
      },
    ],
    'Blinding Lights (Radio Edit)',
    'The Weeknd',
  );
  assert.equal(match?.id, 'orig1');
  assert.equal(extractSaavnArtist({ primaryArtists: 'Drake &amp; 21 Savage' }), 'Drake & 21 Savage');
});

test('clientAiEngine extracts OpenAI/reasoning replies, parses Gradio SSE, and maps edge models cleanly', () => {
  assert.equal(mapModelToStaticEdge('gemini-4-hydrogen'), 'nvidia/nemotron-3.5-super-vl:free');
  assert.equal(mapModelToStaticEdge('llama-3.1-8b-instant'), 'kilo-auto/free');
  assert.equal(mapModelToStaticEdge('unknown-model'), 'nvidia/nemotron-3.5-lightning:free');
  assert.ok(STATIC_AI_MODELS.length >= 3);

  assert.equal(
    extractOpenAiReplyText({
      choices: [{ message: { content: '  Lux AI ready!  ', reasoning: 'Thinking...' } }],
    }),
    'Lux AI ready!',
  );
  assert.equal(
    extractOpenAiReplyText({
      choices: [{ message: { content: '', reasoning: 'Reasoning fallback' } }],
    }),
    'Reasoning fallback',
  );

  const sse = [
    'event: generating',
    'data: ["Hello ", null]',
    'event: complete',
    'data: ["Hello from Lux AI!", null]',
  ].join('\n');
  assert.equal(parseGradioSseReply(sse), 'Hello from Lux AI!');

  const prompt = buildConversationPrompt(
    [
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello!' },
      { role: 'user', content: 'Tell me about Lux' },
    ],
    true,
  );
  assert.ok(prompt.includes('System instructions:'));
  assert.ok(prompt.includes('User: Tell me about Lux'));
});

