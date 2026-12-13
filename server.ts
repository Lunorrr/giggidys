import 'dotenv/config';
import dns from 'dns/promises';
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { Readable } from 'stream';
import type { ReadableStream as NodeWebReadableStream } from 'stream/web';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'crypto';
import WebSocket, { WebSocketServer } from 'ws';
import {
  GROQ_SUPPORTED_MODELS,
  LUX_GEMINI_MODEL,
  getAvailableAiModels,
  resolveAiExecutionPlan,
} from './src/utils/aiRouting';
import {
  decodeGatewayPath,
  encodeGatewayPath,
  resolveGatewayTarget,
  rewriteCssUrls,
  rewriteHtmlForGateway,
  rewriteJsForGateway,
  rewriteLocationHeader,
  rewriteM3u8ForGateway,
  rewriteSetCookieHeader,
} from './src/utils/gatewayRewriter';
import {
  CLOAK_TEMPLATES,
  JSDELIVR_CDN_HOSTS,
  buildStandaloneLauncherHtml,
  normalizeEntryPath,
  normalizeGitRef,
  normalizeGithubRepoInput,
  type CloakPresetKey,
} from './src/utils/linkGenerator';
import {
  convertSrtToVtt,
  mergeCinemaCatalogItems,
  normalizeCinemetaItem,
  normalizeImdbSuggestionItem,
  rewriteHlsPlaylistForRelay,
  type CinemaMetaDetails,
  type CinemaRow,
  type CinemaSeasonInfo,
  type CinemaSubtitleTrack,
  type CinemaTitleItem,
  type RawCinemetaItem,
  type RawImdbSuggestion,
} from './src/utils/cinemaCatalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SKIP_REQ_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'accept-encoding',
  'origin',
  'referer',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
]);

const STRIP_RES_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
  'strict-transport-security',
  'set-cookie',
  'alt-svc',
  'upgrade',
  'http2-settings',
]);

const LUX_INTERNAL_PREFIXES = [
  '/gw',
  '/go',
  '/drive',
  '/docs',
  '/canvas',
  '/classroom',
  '/study',
  '/viewer',
  '/portal',
  '/api/linkgen',
  '/api/ws',
  '/@vite',
  '/@react-refresh',
  '/@id',
  '/@fs',
  '/src/',
  '/node_modules/',
  '/sw.js',
  '/favicon',
  '/manifest',
];

const GROQ_ALLOWED_MODELS = new Set<string>(GROQ_SUPPORTED_MODELS);

interface ArchiveMovieItem {
  id: string;
  title: string;
  year: string;
  runtime: string;
  genre: string;
  category: 'Trending' | 'Sci-Fi' | 'Horror' | 'Animation' | 'Classics';
  description: string;
  posterUrl: string;
  imdbId?: string;
}

interface ArchiveMusicItem {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  category: 'Featured' | 'Lo-Fi & Beats' | 'Electronic & Synth' | 'Soundtracks' | 'Jazz & Classical';
  description: string;
  coverUrl: string;
  coverFile?: string;
}

const FEATURED_PUBLIC_DOMAIN_MOVIES: ArchiveMovieItem[] = [
  {
    id: 'wing_it',
    title: 'Wing It!',
    year: '2023',
    runtime: '6 min',
    genre: 'Animation · Action',
    category: 'Trending',
    description: 'High-energy open-source Blender Studio adventure about a resourceful dog and a chaotic rocket.',
    posterUrl: '/api/movies/poster?id=wing_it',
    imdbId: 'tt29064660',
  },
  {
    id: 'charge-blender-open-movie-1608p',
    title: 'Charge',
    year: '2022',
    runtime: '5 min',
    genre: 'Sci-Fi · Action',
    category: 'Trending',
    description: 'Modern dystopian action short inside an energy-starved battery factory from Blender Studio.',
    posterUrl: '/api/movies/poster?id=charge-blender-open-movie-1608p',
    imdbId: 'tt24249894',
  },
  {
    id: 'sprite-fright',
    title: 'Sprite Fright',
    year: '2021',
    runtime: '11 min',
    genre: 'Horror · Comedy',
    category: 'Trending',
    description: 'An 80s-inspired forest horror comedy following teens who trespass on mystical mushroom sprites.',
    posterUrl: '/api/movies/poster?id=sprite-fright',
    imdbId: 'tt15799640',
  },
  {
    id: 'scp-overlord',
    title: 'SCP: Overlord',
    year: '2020',
    runtime: '35 min',
    genre: 'Tactical Sci-Fi · Horror',
    category: 'Trending',
    description: 'Modern tactical horror thriller tracking an elite squad investigating an anomalous rural compound.',
    posterUrl: '/api/movies/poster?id=scp-overlord',
    imdbId: 'tt13485734',
  },
  {
    id: 'spring_blenderopenmovie',
    title: 'Spring',
    year: '2019',
    runtime: '8 min',
    genre: 'Fantasy · Adventure',
    category: 'Animation',
    description: 'Atmospheric modern fantasy following a shepherd girl and her dog restoring life to a frozen valley.',
    posterUrl: '/api/movies/poster?id=spring_blenderopenmovie',
    imdbId: 'tt10162780',
  },
  {
    id: 'agent327operationbarbershop',
    title: 'Agent 327: Operation Barbershop',
    year: '2017',
    runtime: '4 min',
    genre: 'Action · Spy',
    category: 'Animation',
    description: 'Stylized secret-agent heist inside an Amsterdam barbershop packed with kinetic combat.',
    posterUrl: '/api/movies/poster?id=agent327operationbarbershop',
    imdbId: 'tt6892356',
  },
  {
    id: 'CaminandesLlamigos',
    title: 'Caminandes 3: Llamigos',
    year: '2016',
    runtime: '3 min',
    genre: 'Animation · Comedy',
    category: 'Animation',
    description: 'Crisp modern Patagonian comedy starring Koro the llama battling an unlikely winter rival.',
    posterUrl: '/api/movies/poster?id=CaminandesLlamigos',
    imdbId: 'tt5368180',
  },
  {
    id: 'CosmosLaundromatFirstCycle',
    title: 'Cosmos Laundromat',
    year: '2015',
    runtime: '12 min',
    genre: 'Sci-Fi · Surreal',
    category: 'Sci-Fi',
    description: 'A strange salesman offers a stranded sheep on a desolate island the chance at any life.',
    posterUrl: '/api/movies/poster?id=CosmosLaundromatFirstCycle',
    imdbId: 'tt4882400',
  },
  {
    id: 'Tears-of-Steel',
    title: 'Tears of Steel',
    year: '2012',
    runtime: '12 min',
    genre: 'Sci-Fi · Cyberpunk',
    category: 'Sci-Fi',
    description: 'Futuristic Amsterdam cyberpunk sci-fi film blending live-action and VFX robots.',
    posterUrl: '/api/movies/poster?id=Tears-of-Steel',
    imdbId: 'tt2285752',
  },
  {
    id: 'Sintel',
    title: 'Sintel',
    year: '2010',
    runtime: '15 min',
    genre: 'Animation · Fantasy',
    category: 'Trending',
    description: 'Epic fantasy short following a lone warrior searching across ruins for a young dragon.',
    posterUrl: '/api/movies/poster?id=Sintel',
    imdbId: 'tt1727587',
  },
  {
    id: 'ElephantsDream',
    title: 'Elephants Dream',
    year: '2006',
    runtime: '11 min',
    genre: 'Sci-Fi · Surreal',
    category: 'Sci-Fi',
    description: 'Two explorers navigate an intricate, shifting mechanical world in the pioneering Blender open movie.',
    posterUrl: '/api/movies/poster?id=ElephantsDream',
    imdbId: 'tt0807840',
  },
  {
    id: 'BigBuckBunny_328',
    title: 'Big Buck Bunny',
    year: '2008',
    runtime: '10 min',
    genre: 'Animation · Comedy',
    category: 'Animation',
    description: 'Bright 3D animated comedy from Blender Institute starring a gentle giant rabbit.',
    posterUrl: '/api/movies/poster?id=BigBuckBunny_328',
    imdbId: 'tt1254207',
  },
  {
    id: 'Sita_Sings_the_Blues',
    title: 'Sita Sings the Blues',
    year: '2008',
    runtime: '82 min',
    genre: 'Animation · Musical',
    category: 'Animation',
    description: 'Nina Paley’s acclaimed animated feature weaving ancient myth, jazz vocals, and vibrant hand-drawn art.',
    posterUrl: '/api/movies/poster?id=Sita_Sings_the_Blues',
    imdbId: 'tt1172203',
  },
  {
    id: 'PioneerOneS01E01',
    title: 'Pioneer One',
    year: '2010',
    runtime: '34 min',
    genre: 'Sci-Fi · Mystery',
    category: 'Sci-Fi',
    description: 'Modern indie sci-fi drama sparked by a mysterious object falling from orbit into Montana.',
    posterUrl: '/api/movies/poster?id=PioneerOneS01E01',
    imdbId: 'tt1748166',
  },
  {
    id: 'no_through_road',
    title: 'No Through Road',
    year: '2008',
    runtime: '9 min',
    genre: 'Found Footage · Horror',
    category: 'Horror',
    description: 'Cult modern found-footage horror thriller set on an endless, looping dark country road.',
    posterUrl: '/api/movies/poster?id=no_through_road',
  },
  {
    id: 'Night.Of.The.Living.Dead_1080p',
    title: 'Night of the Living Dead',
    year: '1968',
    runtime: '96 min',
    genre: 'Horror · Classic',
    category: 'Horror',
    description: 'George A. Romero’s landmark survival horror set inside an isolated farmhouse.',
    posterUrl: '/api/movies/poster?id=Night.Of.The.Living.Dead_1080p',
    imdbId: 'tt0063350',
  },
  {
    id: 'CarnivalofSouls',
    title: 'Carnival of Souls',
    year: '1962',
    runtime: '78 min',
    genre: 'Psychological · Horror',
    category: 'Horror',
    description: 'Eerie independent cult horror following a church organist drawn toward an abandoned lakefront pavilion.',
    posterUrl: '/api/movies/poster?id=CarnivalofSouls',
    imdbId: 'tt0055830',
  },
  {
    id: 'house_on_haunted_hill_ipod',
    title: 'House on Haunted Hill',
    year: '1959',
    runtime: '75 min',
    genre: 'Mystery · Horror',
    category: 'Horror',
    description: 'Vincent Price hosts five strangers locked inside a supposedly haunted mansion for a midnight wager.',
    posterUrl: '/api/movies/poster?id=house_on_haunted_hill_ipod',
    imdbId: 'tt0051744',
  },
  {
    id: 'TheLastManOnEarth_72',
    title: 'The Last Man on Earth',
    year: '1964',
    runtime: '86 min',
    genre: 'Sci-Fi · Horror',
    category: 'Sci-Fi',
    description: 'Vincent Price stars as the lone survivor of a global plague defending his fortified home after dusk.',
    posterUrl: '/api/movies/poster?id=TheLastManOnEarth_72',
    imdbId: 'tt0058700',
  },
  {
    id: 'Nosferatu_most_complete_version_93_mins.',
    title: 'Nosferatu',
    year: '1922',
    runtime: '93 min',
    genre: 'Gothic · Horror',
    category: 'Horror',
    description: 'F. W. Murnau’s haunting silent vampire masterpiece restored in full moody monochrome.',
    posterUrl: '/api/movies/poster?id=Nosferatu_most_complete_version_93_mins.',
    imdbId: 'tt0013442',
  },
  {
    id: 'Metropolis1927EnglishVersion',
    title: 'Metropolis',
    year: '1927',
    runtime: '115 min',
    genre: 'Sci-Fi · Dystopian',
    category: 'Sci-Fi',
    description: 'Fritz Lang’s monumental futuristic city of towering skyscrapers and underground machine workers.',
    posterUrl: '/api/movies/poster?id=Metropolis1927EnglishVersion',
    imdbId: 'tt0017136',
  },
  {
    id: 'VoyagetothePlanetofPrehistoricWomen',
    title: 'Voyage to the Planet of Prehistoric Women',
    year: '1968',
    runtime: '79 min',
    genre: 'Sci-Fi · Space',
    category: 'Sci-Fi',
    description: 'Cosmonauts stranded on Venus encounter hostile storms and mysterious inhabitants in retro sci-fi fashion.',
    posterUrl: '/api/movies/poster?id=VoyagetothePlanetofPrehistoricWomen',
    imdbId: 'tt0063790',
  },
  {
    id: 'superman_1941',
    title: 'Superman (1941)',
    year: '1941',
    runtime: '10 min',
    genre: 'Animation · Action',
    category: 'Animation',
    description: 'Max Fleischer’s luminous hand-inked Technicolor Superman theatrical short against the Mad Scientist.',
    posterUrl: '/api/movies/poster?id=superman_1941',
    imdbId: 'tt0034247',
  },
  {
    id: 'JungleBook',
    title: 'The Jungle Book',
    year: '1942',
    runtime: '108 min',
    genre: 'Adventure · Fantasy',
    category: 'Classics',
    description: 'Lush Technicolor adventure following young Mowgli raised by wolves in the Indian jungle.',
    posterUrl: '/api/movies/poster?id=JungleBook',
    imdbId: 'tt0034928',
  },
  {
    id: 'detour_1945',
    title: 'Detour (4K Colorized)',
    year: '1945',
    runtime: '68 min',
    genre: 'Film Noir · Thriller',
    category: 'Classics',
    description: 'Gritty existential highway noir about a pianist hitchhiking west whose ride ends in fatal trouble.',
    posterUrl: '/api/movies/poster?id=detour_1945',
    imdbId: 'tt0037638',
  },
  {
    id: 'HisGirlFriday',
    title: 'His Girl Friday',
    year: '1940',
    runtime: '92 min',
    genre: 'Comedy · Classic',
    category: 'Classics',
    description: 'Howard Hawks’s rapid-fire newsroom comedy starring Cary Grant and Rosalind Russell.',
    posterUrl: '/api/movies/poster?id=HisGirlFriday',
    imdbId: 'tt0032599',
  },
  {
    id: 'The_General_Buster_Keaton',
    title: 'The General',
    year: '1926',
    runtime: '78 min',
    genre: 'Action · Silent',
    category: 'Classics',
    description: 'Buster Keaton’s iconic locomotive chase packed with real practical train stunts.',
    posterUrl: '/api/movies/poster?id=The_General_Buster_Keaton',
    imdbId: 'tt0017925',
  },
  {
    id: 'TheFastandtheFuriousJohnIreland1954goofyrip',
    title: 'The Fast and the Furious (1954)',
    year: '1954',
    runtime: '74 min',
    genre: 'Action · Racing',
    category: 'Classics',
    description: 'Classic high-speed cross-border sports car escape starring John Ireland and Dorothy Malone.',
    posterUrl: '/api/movies/poster?id=TheFastandtheFuriousJohnIreland1954goofyrip',
    imdbId: 'tt0046969',
  },
  {
    id: 'ThePhantomoftheOpera',
    title: 'The Phantom of the Opera',
    year: '1925',
    runtime: '106 min',
    genre: 'Gothic · Classic',
    category: 'Classics',
    description: 'Lon Chaney’s legendary silent horror inside the shadowy catacombs beneath the Paris Opera.',
    posterUrl: '/api/movies/poster?id=ThePhantomoftheOpera',
    imdbId: 'tt0016220',
  },
  {
    id: 'charlie_chaplin_film_fest',
    title: 'Charlie Chaplin Festival',
    year: '1938',
    runtime: '77 min',
    genre: 'Comedy · Anthology',
    category: 'Classics',
    description: 'Restored Mutual-era Chaplin comedy collection featuring The Adventurer, Easy Street, and The Immigrant.',
    posterUrl: '/api/movies/poster?id=charlie_chaplin_film_fest',
  },
];

const FEATURED_OPEN_MUSIC: ArchiveMusicItem[] = [
  {
    id: 'DWK217',
    title: 'Nightwalker (Vol. 1)',
    artist: 'Boogie Belgique',
    year: '2013',
    genre: 'Electro Swing · Trip-Hop',
    category: 'Featured',
    description: 'Warm downtempo horns, dusty breakbeats, and nocturnal noir instrumentation from Dusted Wax Kingdom.',
    coverUrl: '/api/music/cover?id=DWK217',
    coverFile: 'Boogie_Belgique_-_Nightwalker_Vol._1.jpg',
  },
  {
    id: 'DWK155',
    title: 'Lush Life (EP)',
    artist: 'Poldoore',
    year: '2012',
    genre: 'Chillhop · Instrumental',
    category: 'Featured',
    description: 'Sun-drenched soulful guitar loops and smooth late-night boom-bap rhythms.',
    coverUrl: '/api/music/cover?id=DWK155',
    coverFile: 'Poldoore_-_Lush_Life.jpg',
  },
  {
    id: 'DWK123',
    title: 'Curses From Past Times',
    artist: 'ProleteR',
    year: '2012',
    genre: 'Swing · Hip-Hop Beats',
    category: 'Featured',
    description: 'Vintage jazz cuts flipped into crisp modern instrumental hip-hop.',
    coverUrl: '/api/music/cover?id=DWK123',
    coverFile: 'ProleteR_-_Curses_From_Past_Times.jpg',
  },
  {
    id: 'undertaleost_202004',
    title: 'Undertale Complete Soundtrack',
    artist: 'Toby Fox',
    year: '2015',
    genre: 'Chiptune · Soundtrack',
    category: 'Featured',
    description: 'Beloved melodic synth & orchestral game soundtrack full of memorable motifs.',
    coverUrl: '/api/music/cover?id=undertaleost_202004',
  },
  {
    id: 'SCL160',
    title: 'Cold Wave',
    artist: 'Tigerberry',
    year: '2015',
    genre: 'Synthwave · Dreamwave',
    category: 'Featured',
    description: 'Shimmery analog synth textures, slow-burning neon basslines, and lush retro atmosphere.',
    coverUrl: '/api/music/cover?id=SCL160',
  },
  {
    id: 'ariesbeatschilltrap',
    title: 'Chill Trap Midnight',
    artist: 'Aries Beats',
    year: '2020',
    genre: 'Chill Trap · Synth',
    category: 'Lo-Fi & Beats',
    description: 'Clean nocturnal 808s and atmospheric synth pads built for late-night focus.',
    coverUrl: '/api/music/cover?id=ariesbeatschilltrap',
  },
  {
    id: 'LofiBeatsRadioEpisodeTen2619',
    title: 'Lo-Fi Beats Radio Session',
    artist: 'Andre Ramone',
    year: '2019',
    genre: 'Lo-Fi Hip-Hop',
    category: 'Lo-Fi & Beats',
    description: 'Warm vinyl crackle, mellow Rhodes keys, and relaxed study grooves.',
    coverUrl: '/api/music/cover?id=LofiBeatsRadioEpisodeTen2619',
  },
  {
    id: 'mikechinobeatsdemigods',
    title: 'Demigods Instrumental Tape',
    artist: 'Mike Chino Beats',
    year: '2020',
    genre: 'Lo-Fi · Beats',
    category: 'Lo-Fi & Beats',
    description: 'Hard-hitting melodic trap & lo-fi instrumental showcase.',
    coverUrl: '/api/music/cover?id=mikechinobeatsdemigods',
  },
  {
    id: 'Hiphop-Farwest_-_Beatz',
    title: 'Farwest Beatz Tape',
    artist: 'DJ Farwest',
    year: '2020',
    genre: 'Instrumental Hip-Hop',
    category: 'Lo-Fi & Beats',
    description: 'Crisp underground percussion, chopped soul samples, and boom-bap bass.',
    coverUrl: '/api/music/cover?id=Hiphop-Farwest_-_Beatz',
    coverFile: 'Beatz-Cover_s.jpg',
  },
  {
    id: 'DWK127',
    title: "Cookin' Session (EP)",
    artist: 'Kova',
    year: '2012',
    genre: 'Downtempo · Beats',
    category: 'Lo-Fi & Beats',
    description: 'Laid-back downtempo textures and smooth sampled drums.',
    coverUrl: '/api/music/cover?id=DWK127',
    coverFile: 'Kova_-_Cookin_Session.jpg',
  },
  {
    id: 'badpanda100',
    title: 'Handbook — Centenary',
    artist: 'Handbook',
    year: '2014',
    genre: 'Chillhop · Electronic',
    category: 'Lo-Fi & Beats',
    description: 'Lush future-soul chords and warm off-grid percussion.',
    coverUrl: '/api/music/cover?id=badpanda100',
    coverFile: 'Handbook.jpg',
  },
  {
    id: 'the_eye_of_truth',
    title: 'The Eye Of Truth',
    artist: 'Driver',
    year: '2020',
    genre: 'Vaporwave · Chillwave',
    category: 'Electronic & Synth',
    description: 'Hazy midnight synth loops and warm nostalgic tape saturation.',
    coverUrl: '/api/music/cover?id=the_eye_of_truth',
  },
  {
    id: 'SaxxxNaito',
    title: 'Saxxx Naito',
    artist: 'Naito',
    year: '2020',
    genre: 'Future Funk · Vaporwave',
    category: 'Electronic & Synth',
    description: 'Neon-lit midnight saxophone hooks layered over crisp dancefloor percussion.',
    coverUrl: '/api/music/cover?id=SaxxxNaito',
  },
  {
    id: 'mtk140',
    title: "I'll Meet You There EP",
    artist: 'ST',
    year: '2014',
    genre: 'Electronic · Ambient',
    category: 'Electronic & Synth',
    description: 'Glassy minimalist electronica and deep atmospheric bass textures.',
    coverUrl: '/api/music/cover?id=mtk140',
    coverFile: 'mtk140large.jpg',
  },
  {
    id: 'MIXG032',
    title: 'Retrovision',
    artist: 'Zipp & Archive Artists',
    year: '2013',
    genre: 'Synth · Electro',
    category: 'Electronic & Synth',
    description: 'Upbeat retro-futuristic electro & synth-pop compilation.',
    coverUrl: '/api/music/cover?id=MIXG032',
    coverFile: 'cover.jpg',
  },
  {
    id: 'pn037',
    title: 'Boo Boo Sessions',
    artist: 'Francisco Pinto',
    year: '2008',
    genre: 'Minimal · Electronic',
    category: 'Electronic & Synth',
    description: 'Hypnotic analog synth arpeggios and clean percussive textures.',
    coverUrl: '/api/music/cover?id=pn037',
    coverFile: 'pn037.jpg',
  },
  {
    id: 'pkmn-dppt-soundtrack',
    title: 'Sinnoh Symphonic Collection',
    artist: 'Junichi Masuda',
    year: '2006',
    genre: 'Game OST · Piano',
    category: 'Soundtracks',
    description: 'Crisp piano leads and iconic nocturnal adventure themes.',
    coverUrl: '/api/music/cover?id=pkmn-dppt-soundtrack',
    coverFile: 'Cover 1.jpg',
  },
  {
    id: 'pkmn-hgss-soundtrack',
    title: 'Johto Master Collection',
    artist: 'Shota Kageyama',
    year: '2009',
    genre: 'Game OST · Orchestral',
    category: 'Soundtracks',
    description: 'Orchestrated acoustic & classic chiptune score spanning timeless tracks.',
    coverUrl: '/api/music/cover?id=pkmn-hgss-soundtrack',
    coverFile: 'Cover 1.png',
  },
  {
    id: 'pkmn-black-white-soundtrack',
    title: 'Unova Super Collection',
    artist: 'Shota Kageyama',
    year: '2010',
    genre: 'Game OST · Electronic',
    category: 'Soundtracks',
    description: 'High-energy orchestral brass blended with crisp electronic motifs.',
    coverUrl: '/api/music/cover?id=pkmn-black-white-soundtrack',
    coverFile: 'Cover 1.jpg',
  },
  {
    id: 'JazzSelection',
    title: 'Midnight Jazz Selection',
    artist: 'Willow Neilson & Ensemble',
    year: '2014',
    genre: 'Jazz · Lounge',
    category: 'Jazz & Classical',
    description: 'Smoky brushed snare drums, upright bass, and late-night brass arrangements.',
    coverUrl: '/api/music/cover?id=JazzSelection',
  },
  {
    id: '100ClassicalMusicMasterpieces',
    title: '100 Classical Masterpieces',
    artist: 'Purcell, Bach & Ensemble',
    year: '2012',
    genre: 'Classical · Chamber',
    category: 'Jazz & Classical',
    description: 'Essential timeless orchestral & chamber movements in crisp open archive recordings.',
    coverUrl: '/api/music/cover?id=100ClassicalMusicMasterpieces',
  },
  {
    id: 'badpanda089',
    title: 'After All The Sea',
    artist: 'Populous & Ensemble',
    year: '2013',
    genre: 'Ambient · Brass',
    category: 'Jazz & Classical',
    description: 'Mediterranean marching brass layered with dreamy contemporary electronics.',
    coverUrl: '/api/music/cover?id=badpanda089',
    coverFile: 'LasinoELaLuna.jpg',
  },
];

function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  if (clean.startsWith('::ffff:')) {
    return isPrivateIpAddress(clean.slice('::ffff:'.length));
  }

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
    return false;
  }

  if (net.isIPv6(clean)) {
    if (
      clean === '::' ||
      clean === '::1' ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  if (net.isIP(host)) {
    return isPrivateIpAddress(host);
  }

  return false;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted');
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error('Blocked private or local target host');
  }

  if (!net.isIP(parsed.hostname)) {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateIpAddress(r.address))) {
      throw new Error('Target resolved to a restricted network address');
    }
  }

  return parsed;
}

function applyCorsHeaders(res: ExpressResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'X-Lux-Proxy, X-Lux-Final-Url, Content-Type',
  );
}

function extractGatewayRefererUrl(req: ExpressRequest): string | null {
  const referer = req.get('referer') || '';
  const match = referer.match(/\/gw\/(https?)\/([^/?#]+)(.*)$/i);
  if (!match) return null;
  const scheme = match[1].toLowerCase();
  const host = match[2];
  if (host === 'localhost' || host.startsWith('localhost:') || host === '127.0.0.1' || host.startsWith('127.0.0.1:')) {
    return null;
  }
  const rest = match[3] || '/';
  try {
    return new URL(`${scheme}://${host}${rest}`).toString();
  } catch {
    return null;
  }
}

const BLOCKED_AD_SANDBOX_HOST_PATTERNS = [
  'umommy.cyou',
  'twiddlysansars.com',
  'faroffdilling.com',
  'popads.net',
  'acscdn.com',
  'adsterra.com',
  'hilltopads.net',
  'onclkds.com',
  'trafficjunky.net',
  'sandbox-shield',
  'disable-devtool',
];

function isBlockedAdOrSandboxTarget(targetUrl: URL): boolean {
  const full = `${targetUrl.hostname}${targetUrl.pathname}`.toLowerCase();
  return BLOCKED_AD_SANDBOX_HOST_PATTERNS.some((pat) => full.includes(pat));
}

function buildForwardHeaders(
  req: ExpressRequest,
  targetUrl: URL,
  defaultAccept = '*/*',
  upstreamReferer?: string | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (SKIP_REQ_HEADERS.has(lower) || lower.startsWith('sec-fetch-')) continue;
    if (typeof value === 'string') {
      out[key] = value;
    } else if (Array.isArray(value) && value.length > 0) {
      out[key] = value.join(', ');
    }
  }

  out['User-Agent'] = BROWSER_USER_AGENT;
  out['Referer'] = upstreamReferer || `${targetUrl.origin}/`;

  const method = req.method.toUpperCase();
  if (req.headers.origin || (method !== 'GET' && method !== 'HEAD')) {
    out['Origin'] = upstreamReferer ? new URL(upstreamReferer).origin : targetUrl.origin;
  }

  if (!out['Accept'] && !out['accept']) {
    out['Accept'] = defaultAccept;
  }
  if (!out['Accept-Language'] && !out['accept-language']) {
    out['Accept-Language'] = 'en-US,en;q=0.9';
  }
  return out;
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: Buffer;
    timeoutMs?: number;
    includeOrigin?: boolean;
    refererUrl?: string | null;
    originUrl?: string | null;
  },
): Promise<{ response: Response; finalUrl: string }> {
  const method = (options?.method || 'GET').toUpperCase();
  const timeoutMs = options?.timeoutMs ?? 25000;
  let currentUrl = (await assertSafeExternalUrl(initialUrl)).toString();
  const maxRedirects = 6;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const targetObj = new URL(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const hasBody =
        method !== 'GET' &&
        method !== 'HEAD' &&
        options?.body &&
        options.body.length > 0;

      const effectiveReferer = options?.refererUrl || `${targetObj.origin}/`;
      const effectiveOrigin = options?.originUrl || targetObj.origin;

      const reqHeaders: Record<string, string> = {
        ...(options?.headers ?? {}),
        'User-Agent': BROWSER_USER_AGENT,
        Referer: effectiveReferer,
      };
      if (options?.includeOrigin || (method !== 'GET' && method !== 'HEAD')) {
        reqHeaders['Origin'] = effectiveOrigin;
      }

      const upstream = await fetch(currentUrl, {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: reqHeaders,
        body: hasBody ? new Uint8Array(options!.body!) : undefined,
      });

      const isRedirect =
        upstream.status === 301 ||
        upstream.status === 302 ||
        upstream.status === 303 ||
        upstream.status === 307 ||
        upstream.status === 308;

      if (isRedirect && (method === 'GET' || method === 'HEAD')) {
        const location = upstream.headers.get('location');
        if (!location) {
          return { response: upstream, finalUrl: currentUrl };
        }
        const resolvedRedirect = new URL(location, currentUrl).toString();
        currentUrl = (await assertSafeExternalUrl(resolvedRedirect)).toString();
        continue;
      }

      return { response: upstream, finalUrl: currentUrl };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error('Too many upstream redirects');
}

function sendProxyError(res: ExpressResponse, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Upstream fetch error';
  const status =
    message.includes('Blocked') || message.includes('restricted')
      ? 403
      : message.includes('Invalid') || message.includes('Only http')
        ? 400
        : 502;
  applyCorsHeaders(res);
  res.status(status).json({ error: message });
}

function sanitizeWsCloseCode(code?: number): number | undefined {
  if (typeof code !== 'number') return undefined;
  if (code === 1000 || (code >= 3000 && code <= 4999)) return code;
  if (code >= 1001 && code <= 1014 && code !== 1005 && code !== 1006) return code;
  return 1000;
}

function isGatewayScriptContentType(contentType: string): boolean {
  return (
    contentType.includes('javascript') ||
    contentType.includes('ecmascript') ||
    contentType.includes('application/x-javascript')
  );
}

const gatewayAssetCache = new Map<
  string,
  { contentType: string; body: string; finalUrl: string; expiresAt: number }
>();

function setGatewayAssetCache(
  key: string,
  entry: { contentType: string; body: string; finalUrl: string },
): void {
  if (gatewayAssetCache.size >= 90) {
    const oldest = gatewayAssetCache.keys().next().value;
    if (oldest) gatewayAssetCache.delete(oldest);
  }
  gatewayAssetCache.set(key, {
    ...entry,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
}

async function handleGatewayProxyRequest(
  req: ExpressRequest,
  res: ExpressResponse,
  targetUrlRaw: string,
): Promise<void> {
  applyCorsHeaders(res);
  try {
    const parsedTarget = await assertSafeExternalUrl(targetUrlRaw);

    if (isBlockedAdOrSandboxTarget(parsedTarget)) {
      res.status(200);
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send('/* lux clean */');
      return;
    }

    const isGetOrHead = req.method === 'GET' || req.method === 'HEAD';
    if (req.method === 'GET') {
      const cachedAsset = gatewayAssetCache.get(targetUrlRaw);
      if (cachedAsset && cachedAsset.expiresAt > Date.now()) {
        res.status(200);
        res.setHeader('Content-Type', cachedAsset.contentType);
        res.setHeader('X-Lux-Proxy', '1');
        res.setHeader('X-Lux-Cache', 'HIT');
        res.setHeader('X-Lux-Final-Url', cachedAsset.finalUrl);
        res.setHeader('Cache-Control', 'public, max-age=600');
        res.send(cachedAsset.body);
        return;
      }
    }

    const gwReferer = extractGatewayRefererUrl(req);
    const gwRefererOrigin = gwReferer ? new URL(gwReferer).origin : null;
    const reqBody = Buffer.isBuffer(req.body) ? req.body : undefined;
    const isCrossOriginSubresource = Boolean(
      gwRefererOrigin && gwRefererOrigin !== parsedTarget.origin,
    );

    const { response: upstream, finalUrl } = await fetchWithSafeRedirects(targetUrlRaw, {
      method: req.method,
      headers: buildForwardHeaders(req, parsedTarget, '*/*', gwReferer),
      body: reqBody,
      timeoutMs: 25000,
      includeOrigin: Boolean(req.headers.origin) || isCrossOriginSubresource,
      refererUrl: gwReferer,
      originUrl: gwRefererOrigin,
    });

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const cleanPathNoQuery = finalUrl.toLowerCase().split('?')[0];

    const isM3u8Manifest =
      contentType.includes('mpegurl') ||
      contentType.includes('vnd.apple.mpegurl') ||
      cleanPathNoQuery.endsWith('.m3u8');

    const isRewritableText =
      !isM3u8Manifest &&
      (contentType.includes('text/html') ||
        contentType.includes('application/xhtml+xml') ||
        contentType.includes('text/css') ||
        isGatewayScriptContentType(contentType) ||
        (contentType.includes('application/json') && finalUrl.includes('importmap')));

    const isStaticPassthrough = !isM3u8Manifest && !isRewritableText;

    const upstreamContentEncoding = (upstream.headers.get('content-encoding') || '').trim();

    upstream.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (STRIP_RES_HEADERS.has(lower)) {
        if (
          isStaticPassthrough &&
          ((lower === 'content-length' && !upstreamContentEncoding) ||
            (lower === 'content-range' && !upstreamContentEncoding) ||
            lower === 'accept-ranges')
        ) {
          res.setHeader(key, val);
        }
        return;
      }
      if (lower === 'location') {
        res.setHeader('Location', rewriteLocationHeader(val, finalUrl));
        return;
      }
      res.setHeader(key, val);
    });

    applyCorsHeaders(res);

    const setCookies =
      typeof upstream.headers.getSetCookie === 'function'
        ? upstream.headers.getSetCookie()
        : [];
    for (const c of setCookies) {
      res.append('Set-Cookie', rewriteSetCookieHeader(c));
    }

    res.setHeader('X-Lux-Proxy', '1');
    res.setHeader('X-Lux-Final-Url', finalUrl);

    if (upstream.status === 204 || upstream.status === 304 || req.method === 'HEAD') {
      res.setHeader('Cache-Control', isStaticPassthrough ? 'public, max-age=600' : 'no-store');
      res.status(upstream.status).end();
      return;
    }

    if (isM3u8Manifest) {
      const rawM3u8 = await upstream.text();
      const rewrittenM3u8 = rewriteM3u8ForGateway(rawM3u8, finalUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.send(rewrittenM3u8);
      return;
    }

    if (
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml+xml') ||
      contentType.includes('text/css') ||
      isGatewayScriptContentType(contentType)
    ) {
      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      const headAscii = rawBuf.subarray(0, 64).toString('utf8');
      const isBinaryFragment =
        rawBuf.length > 0 &&
        (rawBuf.subarray(0, 256).includes(0) ||
          (rawBuf[0] === 0x47 && !headAscii.trimStart().startsWith('<')) ||
          cleanPathNoQuery.endsWith('.ts') ||
          cleanPathNoQuery.endsWith('.m4s') ||
          cleanPathNoQuery.endsWith('.mp4'));

      if (isBinaryFragment) {
        res.setHeader('Cache-Control', 'public, max-age=1800');
        res.status(upstream.status);
        res.setHeader('Content-Type', 'video/mp2t');
        res.send(rawBuf);
        return;
      }

      if (headAscii.trimStart().startsWith('#EXTM3U')) {
        const rewrittenM3u8 = rewriteM3u8ForGateway(rawBuf.toString('utf8'), finalUrl);
        res.setHeader('Cache-Control', 'no-store');
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.send(rewrittenM3u8);
        return;
      }

      const rawText = rawBuf.toString('utf8');
      if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
        const rewrittenHtml = rewriteHtmlForGateway(rawText, finalUrl);
        res.setHeader('Cache-Control', 'no-store');
        res.status(upstream.status);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(rewrittenHtml);
        return;
      }
      if (contentType.includes('text/css')) {
        const rewrittenCss = rewriteCssUrls(rawText, finalUrl);
        const ctOut = 'text/css; charset=utf-8';
        if (isGetOrHead && upstream.status === 200 && rewrittenCss.length < 2_200_000) {
          setGatewayAssetCache(targetUrlRaw, { contentType: ctOut, body: rewrittenCss, finalUrl });
          res.setHeader('Cache-Control', 'public, max-age=600');
        } else {
          res.setHeader('Cache-Control', 'no-store');
        }
        res.status(upstream.status);
        res.setHeader('Content-Type', ctOut);
        res.send(rewrittenCss);
        return;
      }
      const rewrittenJs = rewriteJsForGateway(rawText);
      const ctOut = 'application/javascript; charset=utf-8';
      if (isGetOrHead && upstream.status === 200 && rewrittenJs.length < 2_500_000) {
        setGatewayAssetCache(targetUrlRaw, { contentType: ctOut, body: rewrittenJs, finalUrl });
        res.setHeader('Cache-Control', 'public, max-age=600');
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', ctOut);
      res.send(rewrittenJs);
      return;
    }

    if (contentType.includes('application/json') && finalUrl.includes('importmap')) {
      const rawJson = await upstream.text();
      res.setHeader('Cache-Control', 'no-store');
      try {
        const parsed = JSON.parse(rawJson) as {
          imports?: Record<string, string>;
          scopes?: Record<string, Record<string, string>>;
        };
        if (parsed && typeof parsed === 'object') {
          if (parsed.imports && typeof parsed.imports === 'object') {
            for (const [k, v] of Object.entries(parsed.imports)) {
              if (typeof v === 'string') {
                parsed.imports[k] = resolveGatewayTarget(v, finalUrl) || v;
              }
            }
          }
          if (parsed.scopes && typeof parsed.scopes === 'object') {
            for (const scopeMap of Object.values(parsed.scopes)) {
              if (scopeMap && typeof scopeMap === 'object') {
                for (const [k, v] of Object.entries(scopeMap)) {
                  if (typeof v === 'string') {
                    scopeMap[k] = resolveGatewayTarget(v, finalUrl) || v;
                  }
                }
              }
            }
          }
          res.status(upstream.status);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.send(JSON.stringify(parsed));
          return;
        }
      } catch {
        // fall through to raw buffer
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.send(rawJson);
      return;
    }

    // Stream ALL non-text/non-manifest binary assets (HLS .ts/.jpg segments, mp4, images, fonts, API streams)
    if (upstream.body) {
      if (
        isGetOrHead &&
        upstream.status === 200 &&
        (cleanPathNoQuery.match(/\.(ts|m4s|mp4|webm|png|jpg|jpeg|webp|gif|woff2?|ttf|svg)(\?|$)/i) ||
          contentType.startsWith('image/') ||
          contentType.startsWith('video/') ||
          contentType.startsWith('audio/') ||
          contentType.startsWith('font/'))
      ) {
        res.setHeader('Cache-Control', 'public, max-age=1800');
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }
      if (!upstream.headers.get('accept-ranges')) {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      res.status(upstream.status);
      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      req.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status).send(buffer);
  } catch (err) {
    sendProxyError(res, err);
  }
}

function isInternalLuxPath(pathname: string): boolean {
  if (pathname === '/' || pathname === '/index.html') return true;
  return LUX_INTERNAL_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  const rawBodyMiddleware = express.raw({ type: '*/*', limit: '25mb' });
  const jsonMiddleware = express.json({ limit: '1mb' });

  app.get('/api/health', (_req, res) => {
    applyCorsHeaders(res);
    res.json({ ok: true, service: 'lux-unblocker-proxy', gateway: true, websocket: true });
  });

  // ---------------------------------------------------------------------------
  // Real Linkgen Hosting, GitHub+jsDelivr Live Scanner & HTTP Link Verifier
  // ---------------------------------------------------------------------------
  interface MintedLiveLink {
    routePrefix: string;
    slug: string;
    targetMode: 'portal' | 'site';
    targetUrl: string;
    cloakPreset: CloakPresetKey;
    cloakTitle: string;
    faviconUrl: string;
    createdAt: string;
  }

  const CLOAK_ROUTE_PREFIXES = [
    '/drive',
    '/docs',
    '/canvas',
    '/classroom',
    '/study',
    '/viewer',
    '/portal',
    '/go',
  ] as const;

  const MINTED_LINKS_FILE = path.resolve(__dirname, '.lux-minted-links.json');
  const mintedLinks = new Map<string, MintedLiveLink>();

  try {
    if (fs.existsSync(MINTED_LINKS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MINTED_LINKS_FILE, 'utf8')) as MintedLiveLink[];
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (entry && typeof entry.slug === 'string') {
            mintedLinks.set(entry.slug, {
              ...entry,
              routePrefix: entry.routePrefix || '/go',
            });
          }
        }
      }
    }
  } catch {
    // ignore corrupt/unreadable minted links cache
  }

  const persistMintedLinks = () => {
    try {
      const list = Array.from(mintedLinks.values()).slice(-400);
      fs.writeFileSync(MINTED_LINKS_FILE, JSON.stringify(list, null, 2), 'utf8');
    } catch {
      // ignore write errors in read-only filesystems
    }
  };

  const getConfiguredAppUrl = (): string | null => {
    const raw = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (!raw || raw.includes('MY_APP_URL')) return null;
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : null;
    } catch {
      return null;
    }
  };

  const derivePublicShareUrl = (appOrigin: string | null): string | null => {
    if (!appOrigin) return null;
    if (appOrigin.includes('://ais-dev-')) {
      return appOrigin.replace('://ais-dev-', '://ais-pre-');
    }
    return appOrigin;
  };

  const isLocalHostOrigin = (originUrl: string): boolean =>
    /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(originUrl);

  const resolvePublicOrigin = (req: ExpressRequest): string => {
    const headerOrigin =
      (typeof req.headers.origin === 'string' && req.headers.origin.trim()) ||
      '';
    if (headerOrigin && /^https?:\/\//i.test(headerOrigin) && !isLocalHostOrigin(headerOrigin)) {
      try {
        return new URL(headerOrigin).origin;
      } catch {
        // continue
      }
    }

    const fwdHost =
      (typeof req.headers['x-forwarded-host'] === 'string' &&
        req.headers['x-forwarded-host'].split(',')[0].trim()) ||
      req.get('host') ||
      '';
    if (fwdHost && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(fwdHost)) {
      const proto =
        (typeof req.headers['x-forwarded-proto'] === 'string' &&
          req.headers['x-forwarded-proto'].split(',')[0].trim()) ||
        'https';
      return `${proto}://${fwdHost}`;
    }

    const appUrl = getConfiguredAppUrl();
    const publicShare = derivePublicShareUrl(appUrl);
    if (publicShare) return publicShare;
    if (appUrl) return appUrl;

    return `http://localhost:${PORT}`;
  };

  const formatMintedRecord = (
    item: MintedLiveLink,
    reqOrigin: string,
    publicShareUrl: string | null,
    overrideHost?: string,
  ) => {
    const prefix = item.routePrefix || '/go';
    const base = (overrideHost || publicShareUrl || reqOrigin).replace(/\/+$/, '');
    const routePath = `${prefix}/${item.slug}`;
    return {
      ...item,
      routePath,
      url: `${base}${routePath}`,
      shareUrl: `${(publicShareUrl || base).replace(/\/+$/, '')}${routePath}`,
      directGatewayUrl:
        item.targetMode === 'site' && item.targetUrl
          ? `${base}${encodeGatewayPath(item.targetUrl)}`
          : `${base}/`,
      status: 200,
      ok: true,
    };
  };

  app.get('/api/linkgen/meta', (req, res) => {
    const reqOrigin = resolvePublicOrigin(req);
    const appUrl = getConfiguredAppUrl();
    const publicShareUrl = derivePublicShareUrl(appUrl);
    const list = Array.from(mintedLinks.values())
      .reverse()
      .map((item) => formatMintedRecord(item, reqOrigin, publicShareUrl));
    res.json({ ok: true, reqOrigin, appUrl, publicShareUrl, links: list });
  });

  app.post('/api/linkgen/mint', jsonMiddleware, (req, res) => {
    const body = (req.body || {}) as {
      targetType?: string;
      targetUrl?: string;
      cloakPreset?: string;
      cloakTitle?: string;
      count?: number;
      customDomains?: string[];
    };

    const reqOrigin = resolvePublicOrigin(req);
    const appUrl = getConfiguredAppUrl();
    const publicShareUrl = derivePublicShareUrl(appUrl);
    const count = Math.max(1, Math.min(25, Math.floor(Number(body.count) || 5)));

    const candidateOrigins: string[] = [];
    if (Array.isArray(body.customDomains)) {
      for (const rawDomain of body.customDomains) {
        if (typeof rawDomain !== 'string') continue;
        const trimmed = rawDomain.trim().replace(/\/+$/, '');
        if (!trimmed) continue;
        const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        try {
          const parsed = new URL(normalized);
          if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !isLocalHostOrigin(parsed.origin)) {
            if (!candidateOrigins.includes(parsed.origin)) {
              candidateOrigins.push(parsed.origin);
            }
          }
        } catch {
          // ignore malformed custom domain
        }
      }
    }
    if (candidateOrigins.length === 0) {
      if (publicShareUrl) candidateOrigins.push(publicShareUrl);
      if (reqOrigin && !candidateOrigins.includes(reqOrigin)) candidateOrigins.push(reqOrigin);
    }

    const presetKey: CloakPresetKey =
      body.cloakPreset && body.cloakPreset in CLOAK_TEMPLATES
        ? (body.cloakPreset as CloakPresetKey)
        : 'drive';
    const template = CLOAK_TEMPLATES[presetKey];
    const cloakTitle = (body.cloakTitle || '').trim() || template.title;

    const targetMode: 'portal' | 'site' = body.targetType === 'site' ? 'site' : 'portal';
    let targetUrl = '';
    if (targetMode === 'site') {
      const raw = (body.targetUrl || '').trim();
      const withProto = /^https?:\/\//i.test(raw) ? raw : raw ? `https://${raw}` : '';
      const gwPath = encodeGatewayPath(withProto);
      if (!gwPath) {
        res.status(400).json({ ok: false, error: 'Enter a valid http/https target URL.' });
        return;
      }
      targetUrl = withProto;
    }

    const newlyMinted: ReturnType<typeof formatMintedRecord>[] = [];
    for (let i = 0; i < count; i++) {
      const routePrefix = CLOAK_ROUTE_PREFIXES[i % CLOAK_ROUTE_PREFIXES.length];
      const prefix = template.slugPrefixes[i % template.slugPrefixes.length];
      const suffix = crypto.randomBytes(4).toString('hex');
      const slug = `${prefix}-${suffix}`;
      const chosenOrigin = candidateOrigins[i % candidateOrigins.length];
      const record: MintedLiveLink = {
        routePrefix,
        slug,
        targetMode,
        targetUrl,
        cloakPreset: presetKey,
        cloakTitle,
        faviconUrl: template.faviconUrl,
        createdAt: new Date().toISOString(),
      };
      mintedLinks.set(slug, record);
      newlyMinted.push(formatMintedRecord(record, reqOrigin, publicShareUrl, chosenOrigin));
    }

    persistMintedLinks();
    const allLinks = Array.from(mintedLinks.values())
      .reverse()
      .map((item, idx) =>
        formatMintedRecord(
          item,
          reqOrigin,
          publicShareUrl,
          candidateOrigins[idx % candidateOrigins.length],
        ),
      );
    res.json({ ok: true, minted: newlyMinted, links: allLinks });
  });

  app.delete('/api/linkgen/:slug', (req, res) => {
    const slug = (req.params.slug || '').trim();
    if (slug === '__all__') {
      mintedLinks.clear();
    } else {
      mintedLinks.delete(slug);
    }
    persistMintedLinks();
    res.json({ ok: true });
  });

  app.get(
    [
      '/go/:slug',
      '/drive/:slug',
      '/docs/:slug',
      '/canvas/:slug',
      '/classroom/:slug',
      '/study/:slug',
      '/viewer/:slug',
      '/portal/:slug',
    ],
    (req, res) => {
      const slug = (req.params.slug || '').trim();
      const record = mintedLinks.get(slug);
      const cloakTitle = record?.cloakTitle || CLOAK_TEMPLATES.drive.title;
      const faviconUrl = record?.faviconUrl || CLOAK_TEMPLATES.drive.faviconUrl;
      const iframeSrc =
        record && record.targetMode === 'site' && record.targetUrl
          ? encodeGatewayPath(record.targetUrl) || '/'
          : '/';

      const html = buildStandaloneLauncherHtml({
        iframeSrc,
        cloakTitle,
        faviconUrl,
      });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(html);
    },
  );

  app.post('/api/linkgen/scan-cdn', jsonMiddleware, async (req, res) => {
    const body = (req.body || {}) as {
      ownerRepo?: string;
      ref?: string;
      entryPath?: string;
    };
    const repo = normalizeGithubRepoInput(body.ownerRepo || '');
    if (!repo) {
      res.status(400).json({ ok: false, error: 'Invalid GitHub repo format. Use owner/repo.' });
      return;
    }

    const ref = normalizeGitRef(body.ref || 'main');
    const requestedPath = normalizeEntryPath(body.entryPath || 'public/luxv2.svg');

    // Step 1: Discover real .svg and .html files actually committed in the GitHub repo
    const discoveredFiles: string[] = [];
    try {
      const ghCtrl = new AbortController();
      const ghTimer = setTimeout(() => ghCtrl.abort(), 4500);
      const treeRes = await fetch(
        `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
        {
          signal: ghCtrl.signal,
          headers: {
            'User-Agent': BROWSER_USER_AGENT,
            Accept: 'application/vnd.github+json',
          },
        },
      );
      clearTimeout(ghTimer);
      if (treeRes.ok) {
        const treeJson = (await treeRes.json()) as {
          tree?: Array<{ path?: string; type?: string }>;
        };
        for (const node of treeJson.tree || []) {
          if (
            node.type === 'blob' &&
            typeof node.path === 'string' &&
            /\.(svg|html?)$/i.test(node.path) &&
            !node.path.includes('node_modules/')
          ) {
            discoveredFiles.push(node.path);
          }
        }
      }
    } catch {
      // Fall back to standard path probing below if GitHub API rate limits
    }

    // Prioritize requested path + discovered repo entry files cleanly
    const targetPaths: string[] = [];
    const pushPath = (p: string) => {
      const clean = p.replace(/^\/+/, '');
      if (clean && !targetPaths.includes(clean)) targetPaths.push(clean);
    };
    pushPath(requestedPath);
    for (const preferred of [
      'public/luxv2.svg',
      'luxv2.svg',
      'dist/luxv2.svg',
      'public/promo.html',
      'index.html',
      'dist/index.html',
    ]) {
      if (discoveredFiles.length === 0 || discoveredFiles.includes(preferred)) {
        pushPath(preferred);
      }
    }
    for (const found of discoveredFiles.slice(0, 6)) {
      pushPath(found);
    }

    // Probe top paths across jsDelivr edge CDN mirrors concurrently (bounded to 15 checks)
    const primaryFile =
      discoveredFiles.includes(requestedPath)
        ? requestedPath
        : discoveredFiles.find((f) => f.endsWith('luxv2.svg')) ||
          discoveredFiles.find((f) => f.endsWith('.html')) ||
          requestedPath;

    const candidates: Array<{ mirror: string; ref: string; path: string; url: string }> = [];
    for (const mirror of JSDELIVR_CDN_HOSTS) {
      candidates.push({
        mirror,
        ref,
        path: primaryFile,
        url: `https://${mirror}/gh/${repo}@${ref}/${primaryFile}`,
      });
    }
    for (const altPath of targetPaths) {
      if (altPath === primaryFile || candidates.length >= 15) continue;
      candidates.push({
        mirror: JSDELIVR_CDN_HOSTS[0],
        ref,
        path: altPath,
        url: `https://${JSDELIVR_CDN_HOSTS[0]}/gh/${repo}@${ref}/${altPath}`,
      });
      if (candidates.length < 15) {
        candidates.push({
          mirror: JSDELIVR_CDN_HOSTS[1],
          ref,
          path: altPath,
          url: `https://${JSDELIVR_CDN_HOSTS[1]}/gh/${repo}@${ref}/${altPath}`,
        });
      }
    }

    const checked = await Promise.all(
      candidates.map(async (item, idx) => {
        const started = Date.now();
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3800);
        try {
          const probe = await fetch(item.url, {
            method: 'HEAD',
            signal: ctrl.signal,
            headers: { 'User-Agent': BROWSER_USER_AGENT },
          });
          clearTimeout(timer);
          return {
            id: `verified-cdn-${idx + 1}`,
            mirror: item.mirror,
            ref: item.ref,
            path: item.path,
            url: item.url,
            purgeUrl: `https://purge.jsdelivr.net/gh/${repo}@${item.ref}/${item.path}`,
            ok: probe.ok,
            status: probe.status,
            contentType: (probe.headers.get('content-type') || '').split(';')[0],
            latencyMs: Date.now() - started,
          };
        } catch {
          clearTimeout(timer);
          return {
            id: `verified-cdn-${idx + 1}`,
            mirror: item.mirror,
            ref: item.ref,
            path: item.path,
            url: item.url,
            purgeUrl: `https://purge.jsdelivr.net/gh/${repo}@${item.ref}/${item.path}`,
            ok: false,
            status: 0,
            contentType: '',
            latencyMs: Date.now() - started,
          };
        }
      }),
    );

    checked.sort((a, b) => Number(b.ok) - Number(a.ok) || a.latencyMs - b.latencyMs);

    res.json({
      ok: true,
      repo,
      ref,
      discoveredFiles,
      liveCount: checked.filter((c) => c.ok).length,
      results: checked,
    });
  });

  app.post('/api/linkgen/verify', jsonMiddleware, async (req, res) => {
    const body = (req.body || {}) as { urls?: unknown };
    const urls = Array.isArray(body.urls)
      ? body.urls.filter((u): u is string => typeof u === 'string').slice(0, 20)
      : [];

    const reqOrigin = resolvePublicOrigin(req);

    const results = await Promise.all(
      urls.map(async (rawUrl) => {
        const trimmed = rawUrl.trim();
        const started = Date.now();
        try {
          const parsed = new URL(trimmed);
          const isSameOriginLocal =
            parsed.origin === reqOrigin ||
            parsed.hostname === 'localhost' ||
            parsed.hostname === '127.0.0.1';
          const isCloakedRoute =
            parsed.pathname.startsWith('/gw/') ||
            CLOAK_ROUTE_PREFIXES.some((prefix) => parsed.pathname.startsWith(`${prefix}/`));
          if (isSameOriginLocal && isCloakedRoute) {
            const localRes = await fetch(`http://127.0.0.1:${PORT}${parsed.pathname}${parsed.search}`, {
              method: 'GET',
              redirect: 'follow',
            });
            return {
              url: trimmed,
              ok: localRes.ok,
              status: localRes.status,
              latencyMs: Date.now() - started,
              contentType: (localRes.headers.get('content-type') || '').split(';')[0],
            };
          }

          await assertSafeExternalUrl(trimmed);
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 5000);
          const probe = await fetch(trimmed, {
            method: 'GET',
            redirect: 'follow',
            signal: ctrl.signal,
            headers: { 'User-Agent': BROWSER_USER_AGENT },
          });
          clearTimeout(timer);
          return {
            url: trimmed,
            ok: probe.ok,
            status: probe.status,
            latencyMs: Date.now() - started,
            contentType: (probe.headers.get('content-type') || '').split(';')[0],
          };
        } catch (err) {
          return {
            url: trimmed,
            ok: false,
            status: 0,
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : 'Request failed',
          };
        }
      }),
    );

    res.json({ ok: true, results });
  });

  // Upstream latency & reachability probe for multi-endpoint health indicator
  app.get('/api/proxy/probe', async (_req, res) => {
    applyCorsHeaders(res);
    const started = Date.now();
    try {
      const { response } = await fetchWithSafeRedirects('https://www.google.com/generate_204', {
        timeoutMs: 1800,
      });
      const latencyMs = Date.now() - started;
      res.json({
        ok: response.ok || response.status === 204,
        status: response.status,
        latencyMs,
        service: 'lux-builtin-relay',
        gateway: true,
        websocket: true,
      });
    } catch {
      try {
        const { response } = await fetchWithSafeRedirects('https://example.com/', {
          timeoutMs: 1800,
        });
        const latencyMs = Date.now() - started;
        res.json({
          ok: response.ok,
          status: response.status,
          latencyMs,
          service: 'lux-builtin-relay',
          gateway: true,
          websocket: true,
        });
      } catch (err) {
        const latencyMs = Date.now() - started;
        res.status(502).json({
          ok: false,
          status: 502,
          latencyMs,
          error: err instanceof Error ? err.message : 'Probe failed',
        });
      }
    }
  });

  // Server-side AI Assistant (/api/ai/*) supporting Gemini (@google/genai) + Groq with seamless failover
  app.get('/api/ai/status', (_req, res) => {
    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const hasGroq = Boolean(groqKey);
    const hasGemini = Boolean(geminiKey);
    const available = getAvailableAiModels(hasGemini, hasGroq);
    res.json({
      configured: hasGemini || hasGroq,
      provider: hasGemini && hasGroq ? 'hybrid' : hasGemini ? 'gemini' : 'groq',
      providers: { gemini: hasGemini, groq: hasGroq },
      defaultModel: hasGemini ? LUX_GEMINI_MODEL : 'llama-3.3-70b-versatile',
      models: available,
    });
  });

  app.post('/api/ai/chat', jsonMiddleware, async (req, res) => {
    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const hasGroq = Boolean(groqKey);
    const hasGemini = Boolean(geminiKey);

    if (!hasGemini && !hasGroq) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: 'No server AI provider key is configured yet.',
      });
      return;
    }

    const body = req.body as {
      model?: unknown;
      messages?: unknown;
    } | null;

    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ ok: false, error: 'Provide at least one chat message.' });
      return;
    }

    const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
    const sanitizedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const entry of body.messages.slice(-16)) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as { role?: unknown; content?: unknown };
      const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
      const content = typeof item.content === 'string' ? item.content.trim().slice(0, 6000) : '';
      if (role && content) {
        sanitizedMessages.push({ role, content });
      }
    }

    if (sanitizedMessages.length === 0) {
      res.status(400).json({ ok: false, error: 'Message content cannot be empty.' });
      return;
    }

    const systemPrompt =
      'You are Lux AI, a crisp, helpful assistant inside Lux Unblocker. Give accurate, clear, well-structured answers without filler.';

    const callGroq = async (groqModel: string): Promise<{ reply: string; model: string }> => {
      const safeModel = GROQ_ALLOWED_MODELS.has(groqModel) ? groqModel : 'llama-3.3-70b-versatile';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: safeModel,
            temperature: 0.65,
            max_tokens: 1400,
            messages: [
              { role: 'system', content: systemPrompt },
              ...sanitizedMessages,
            ],
          }),
        });
        const data = (await upstream.json().catch(() => null)) as {
          choices?: Array<{ message?: { content?: string } }>;
          error?: { message?: string };
        } | null;
        if (!upstream.ok || !data) {
          throw new Error(data?.error?.message || `Groq API returned HTTP ${upstream.status}`);
        }
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (!reply) {
          throw new Error('Empty response from Groq.');
        }
        return { reply, model: safeModel };
      } finally {
        clearTimeout(timer);
      }
    };

    const callGemini = async (geminiModel?: string): Promise<{ reply: string; model: string }> => {
      const targetModel =
        geminiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : LUX_GEMINI_MODEL;
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const contents = sanitizedMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const response = await ai.models.generateContent({
        model: targetModel,
        contents,
        config:
          targetModel === 'gemini-4-hydrogen'
            ? {
                systemInstruction: systemPrompt,
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              }
            : {
                systemInstruction: systemPrompt,
              },
      });
      const reply = response.text?.trim();
      if (!reply) {
        throw new Error('Empty response from Gemini.');
      }
      return { reply, model: targetModel };
    };

    const plan = resolveAiExecutionPlan(requestedModel, hasGemini, hasGroq);

    try {
      if (plan.primaryProvider === 'gemini') {
        const result = await callGemini(plan.primaryModel);
        res.json({ ok: true, configured: true, ...result });
        return;
      }

      try {
        const result = await callGroq(plan.primaryModel);
        res.json({ ok: true, configured: true, ...result });
        return;
      } catch (groqErr) {
        const msg = groqErr instanceof Error ? groqErr.message.toLowerCase() : '';
        const isAuthErr = msg.includes('invalid api key') || msg.includes('401') || msg.includes('unauthorized');
        if (!isAuthErr && plan.fallbackGroqModel) {
          try {
            const retryResult = await callGroq(plan.fallbackGroqModel);
            res.json({ ok: true, configured: true, ...retryResult });
            return;
          } catch {
            // continue to Gemini fallback if available
          }
        }
        if (plan.fallbackToGemini) {
          const geminiResult = await callGemini(LUX_GEMINI_MODEL);
          res.json({ ok: true, configured: true, ...geminiResult });
          return;
        }
        throw groqErr;
      }
    } catch (err) {
      res.status(502).json({
        ok: false,
        configured: true,
        error: err instanceof Error ? err.message : 'AI request failed.',
      });
    }
  });

  // High-speed HTTP Range Streaming Media Relay (/api/media/stream?url=...) for Video & Audio
  app.all('/api/media/stream', async (req, res) => {
    applyCorsHeaders(res);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }

    try {
      const parsedTarget = await assertSafeExternalUrl(rawUrl);
      const forwardHeaders: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Referer: `${parsedTarget.origin}/`,
      };
      if (typeof req.headers.range === 'string' && req.headers.range.trim()) {
        forwardHeaders['Range'] = req.headers.range;
      }
      if (typeof req.headers['if-range'] === 'string' && req.headers['if-range'].trim()) {
        forwardHeaders['If-Range'] = req.headers['if-range'];
      }

      const { response: upstream } = await fetchWithSafeRedirects(rawUrl, {
        method: req.method,
        headers: forwardHeaders,
        timeoutMs: 18000,
      });

      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', ct);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(upstream.status);

      if (req.method === 'HEAD' || !upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      req.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      sendProxyError(res, err);
    }
  });

  // Safe caching image proxy for movie posters, backdrops & music album art
  const imageCache = new Map<string, { contentType: string; buf: Buffer; expiresAt: number }>();

  app.get('/api/media/image', async (req, res) => {
    applyCorsHeaders(res);
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const fallbackTitle =
      typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 32) : 'Lux Media';

    const renderFallbackSvg = () => {
      const safeTitle = fallbackTitle.replace(/[<>&"']/g, (ch) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ''),
      );
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="400" height="560">
  <defs>
    <radialGradient id="mg" cx="50%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#25221d"/>
      <stop offset="65%" stop-color="#0d0e13"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
  </defs>
  <rect width="400" height="560" fill="url(#mg)"/>
  <rect x="14" y="14" width="372" height="532" rx="12" fill="none" stroke="#FFFFFF" stroke-opacity="0.1"/>
  <text x="28" y="492" fill="#F5F3EF" font-family="system-ui, -apple-system, sans-serif" font-size="21" font-weight="700">${safeTitle}</text>
</svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(svg);
    };

    if (!rawUrl) {
      renderFallbackSvg();
      return;
    }

    const cached = imageCache.get(rawUrl);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(cached.buf);
      return;
    }

    try {
      const { response: upstream } = await fetchWithSafeRedirects(rawUrl, {
        method: 'GET',
        timeoutMs: 6500,
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!upstream.ok || !ct.startsWith('image/')) {
        renderFallbackSvg();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length < 400 || buf.length > 4_000_000) {
        renderFallbackSvg();
        return;
      }
      if (imageCache.size > 600) {
        const oldestKey = imageCache.keys().next().value;
        if (oldestKey) imageCache.delete(oldestKey);
      }
      imageCache.set(rawUrl, {
        contentType: ct,
        buf,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(buf);
    } catch {
      renderFallbackSvg();
    }
  });

  // 500,000+ Cinema Discovery, Netflix Swimlanes, Pagination & Metadata Resolver
  const discoverMoviesCache = new Map<string, { items: CinemaTitleItem[]; expiresAt: number }>();
  const cinemaRowsCache: { rows: CinemaRow[] | null; expiresAt: number } = {
    rows: null,
    expiresAt: 0,
  };
  const cinemaMetaCache = new Map<string, { meta: CinemaMetaDetails; expiresAt: number }>();

  const CINEMETA_GENRE_MAP: Record<string, string> = {
    popular: '',
    'top-rated': '',
    series: '',
    action: 'Action',
    'sci-fi': 'Sci-Fi',
    horror: 'Horror',
    thriller: 'Thriller',
    comedy: 'Comedy',
    drama: 'Drama',
    crime: 'Crime',
    mystery: 'Mystery',
    fantasy: 'Fantasy',
    adventure: 'Adventure',
    animation: 'Animation',
    documentary: 'Documentary',
  };

  function getArchiveCinemaItems(): CinemaTitleItem[] {
    return FEATURED_PUBLIC_DOMAIN_MOVIES.map((m) => ({
      id: m.id,
      imdbId: m.imdbId || '',
      tmdbId: '',
      mediaType: 'movie',
      title: m.title,
      year: m.year,
      rating: '',
      runtime: m.runtime,
      genres: m.genre.split('·').map((g) => g.trim()).filter(Boolean),
      genre: m.genre,
      description: m.description,
      posterUrl: m.posterUrl,
      backdropUrl: m.posterUrl,
      trailerYtId: '',
      archiveId: m.id,
      source: 'archive',
    }));
  }

  async function fetchCinemetaCatalog(
    url: string,
    fallbackType: 'movie' | 'series' = 'movie',
    limit = 48,
  ): Promise<CinemaTitleItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { metas?: RawCinemetaItem[] };
      const out: CinemaTitleItem[] = [];
      for (const raw of (data.metas ?? []).slice(0, limit)) {
        const norm = normalizeCinemetaItem(raw, fallbackType);
        if (norm) out.push(norm);
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchImdbGlobalSuggestions(query: string): Promise<CinemaTitleItem[]> {
    const clean = query.trim().toLowerCase();
    if (!clean) return [];
    const firstChar = clean.replace(/[^a-z0-9]/g, '')[0] || 'a';
    const url = `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(firstChar)}/${encodeURIComponent(clean)}.json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { d?: RawImdbSuggestion[] };
      const out: CinemaTitleItem[] = [];
      for (const raw of data.d ?? []) {
        const norm = normalizeImdbSuggestionItem(raw);
        if (norm) out.push(norm);
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/movies/rows', async (_req, res) => {
    if (cinemaRowsCache.rows && cinemaRowsCache.expiresAt > Date.now()) {
      res.json({ ok: true, catalogSizeLabel: '500,000+', rows: cinemaRowsCache.rows });
      return;
    }

    const rowSpecs: Array<{
      id: string;
      title: string;
      subtitle: string;
      kind?: 'ranked' | 'standard' | 'wide';
      url: string;
      type: 'movie' | 'series';
      limit?: number;
    }> = [
      {
        id: 'trending',
        title: 'Trending Worldwide',
        subtitle: 'Most streamed feature films right now',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top.json',
        type: 'movie',
        limit: 36,
      },
      {
        id: 'top-rated',
        title: 'Critically Acclaimed',
        subtitle: 'Highest IMDb & audience ratings',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/imdbRating.json',
        type: 'movie',
        limit: 32,
      },
      {
        id: 'series',
        title: 'Binge-Worthy TV Series',
        subtitle: 'Full seasons & episodes via Vidzee',
        url: 'https://v3-cinemeta.strem.io/catalog/series/top.json',
        type: 'series',
        limit: 32,
      },
      {
        id: 'action',
        title: 'High-Octane Action',
        subtitle: 'Blockbusters, stunts & tactical thrillers',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Action.json',
        type: 'movie',
        limit: 28,
      },
      {
        id: 'sci-fi',
        title: 'Sci-Fi & Cybernetics',
        subtitle: 'Dystopian futures & space epics',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Sci-Fi.json',
        type: 'movie',
        limit: 28,
      },
      {
        id: 'horror',
        title: 'Horror & Midnight',
        subtitle: 'Supernatural terror & slasher classics',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Horror.json',
        type: 'movie',
        limit: 28,
      },
      {
        id: 'thriller',
        title: 'Crime & Suspense',
        subtitle: 'Mind-bending twists & noir mysteries',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Thriller.json',
        type: 'movie',
        limit: 28,
      },
      {
        id: 'comedy',
        title: 'Comedy & Cult Hits',
        subtitle: 'Late-night laughs & modern classics',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Comedy.json',
        type: 'movie',
        limit: 28,
      },
      {
        id: 'animation',
        title: '3D & Studio Animation',
        subtitle: 'Award-winning animated cinema',
        url: 'https://v3-cinemeta.strem.io/catalog/movie/top/genre=Animation.json',
        type: 'movie',
        limit: 28,
      },
    ];

    const settled = await Promise.all(
      rowSpecs.map(async (spec) => {
        const items = await fetchCinemetaCatalog(spec.url, spec.type, spec.limit ?? 28);
        return { spec, items };
      }),
    );

    const rows: CinemaRow[] = [];
    const trendingItems = settled[0]?.items ?? [];

    if (trendingItems.length >= 10) {
      rows.push({
        id: 'top-10',
        title: 'Top 10 Global Today',
        subtitle: 'Most watched films across the network',
        kind: 'ranked',
        items: trendingItems.slice(0, 10),
      });
    }

    for (const { spec, items } of settled) {
      if (items.length > 0) {
        rows.push({
          id: spec.id,
          title: spec.title,
          subtitle: spec.subtitle,
          kind: 'standard',
          items,
        });
      }
    }

    rows.push({
      id: 'archive',
      title: 'Direct Archive Originals',
      subtitle: 'Instant MP4 & open cinema classics',
      kind: 'standard',
      items: getArchiveCinemaItems(),
    });

    if (trendingItems.length > 0) {
      cinemaRowsCache.rows = rows;
      cinemaRowsCache.expiresAt = Date.now() + 15 * 60 * 1000;
    }

    res.json({ ok: true, catalogSizeLabel: '500,000+', rows });
  });

  app.get('/api/movies/discover', async (req, res) => {
    const rawCat = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'popular';
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const rawLetter = typeof req.query.letter === 'string' ? req.query.letter.trim().toLowerCase().replace(/[^a-z0-9]/g, '')[0] || 'a' : 'a';
    const skip = Math.max(0, Math.min(5000, Number.parseInt(String(req.query.skip || '0'), 10) || 0));

    if (rawCat === 'archive' && !rawQ) {
      res.json({ ok: true, source: 'archive', items: getArchiveCinemaItems(), hasMore: false });
      return;
    }

    const cacheKey = `${rawCat}::${rawLetter}::${skip}::${rawQ.toLowerCase()}`;
    const cached = discoverMoviesCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        ok: true,
        source: rawCat === 'vault' ? 'global-500k' : 'cinemeta',
        items: cached.items,
        hasMore: !rawQ && (rawCat === 'vault' ? skip < 1200 : cached.items.length >= 24),
      });
      return;
    }

    try {
      let items: CinemaTitleItem[] = [];

      if (rawQ) {
        const [cinemetaMovies, cinemetaSeries, imdbGlobal] = await Promise.all([
          fetchCinemetaCatalog(
            `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(rawQ)}.json`,
            'movie',
            40,
          ),
          fetchCinemetaCatalog(
            `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(rawQ)}.json`,
            'series',
            30,
          ),
          fetchImdbGlobalSuggestions(rawQ),
        ]);
        items = mergeCinemaCatalogItems(
          mergeCinemaCatalogItems(cinemetaMovies, cinemetaSeries),
          imdbGlobal,
        );
      } else if (rawCat === 'vault') {
        const pageIdx = Math.floor(skip / 42);
        const shardsPool = [
          rawLetter,
          `${rawLetter}a`,
          `${rawLetter}e`,
          `${rawLetter}i`,
          `${rawLetter}o`,
          `${rawLetter}r`,
          `${rawLetter}s`,
          `${rawLetter}t`,
          `${rawLetter}n`,
          `${rawLetter}l`,
          `${rawLetter}c`,
          `${rawLetter}m`,
        ];
        const startOffset = (pageIdx * 3) % shardsPool.length;
        const selectedShards = [
          shardsPool[startOffset],
          shardsPool[(startOffset + 1) % shardsPool.length],
          shardsPool[(startOffset + 2) % shardsPool.length],
        ];
        const [shardA, shardB, shardC, cinemetaPage] = await Promise.all([
          fetchImdbGlobalSuggestions(selectedShards[0]),
          fetchImdbGlobalSuggestions(selectedShards[1]),
          fetchImdbGlobalSuggestions(selectedShards[2]),
          fetchCinemetaCatalog(
            skip > 0
              ? `https://v3-cinemeta.strem.io/catalog/movie/top/skip=${skip}.json`
              : 'https://v3-cinemeta.strem.io/catalog/movie/top.json',
            'movie',
            42,
          ),
        ]);
        const imdbCombined = mergeCinemaCatalogItems(
          mergeCinemaCatalogItems(shardA, shardB),
          shardC,
        );
        items = mergeCinemaCatalogItems(imdbCombined, cinemetaPage);
      } else if (rawCat === 'series') {
        const url =
          skip > 0
            ? `https://v3-cinemeta.strem.io/catalog/series/top/skip=${skip}.json`
            : 'https://v3-cinemeta.strem.io/catalog/series/top.json';
        items = await fetchCinemetaCatalog(url, 'series', 49);
      } else if (rawCat === 'top-rated') {
        const url =
          skip > 0
            ? `https://v3-cinemeta.strem.io/catalog/movie/imdbRating/skip=${skip}.json`
            : 'https://v3-cinemeta.strem.io/catalog/movie/imdbRating.json';
        items = await fetchCinemetaCatalog(url, 'movie', 49);
      } else {
        const genreParam = CINEMETA_GENRE_MAP[rawCat] ?? '';
        let url = 'https://v3-cinemeta.strem.io/catalog/movie/top.json';
        if (genreParam && skip > 0) {
          url = `https://v3-cinemeta.strem.io/catalog/movie/top/genre=${encodeURIComponent(genreParam)}&skip=${skip}.json`;
        } else if (genreParam) {
          url = `https://v3-cinemeta.strem.io/catalog/movie/top/genre=${encodeURIComponent(genreParam)}.json`;
        } else if (skip > 0) {
          url = `https://v3-cinemeta.strem.io/catalog/movie/top/skip=${skip}.json`;
        }
        items = await fetchCinemetaCatalog(url, 'movie', 49);
      }

      if (items.length > 0) {
        discoverMoviesCache.set(cacheKey, {
          items,
          expiresAt: Date.now() + 15 * 60 * 1000,
        });
      }

      res.json({
        ok: true,
        source: rawQ || rawCat === 'vault' ? 'global-500k' : 'cinemeta',
        items,
        hasMore: !rawQ && (rawCat === 'vault' ? skip < 1200 && items.length >= 12 : items.length >= 24),
      });
    } catch {
      const lowered = rawQ.toLowerCase();
      const fallback = getArchiveCinemaItems().filter((m) =>
        lowered ? m.title.toLowerCase().includes(lowered) || m.genre.toLowerCase().includes(lowered) : true,
      );
      res.json({ ok: true, source: 'archive-fallback', items: fallback, hasMore: false });
    }
  });

  // Zero-Sandbox Native HLS Relay, English Subtitle VTT Converter & Verified English Stream Resolver
  const cinemaStreamCache = new Map<
    string,
    { payload: { ok: boolean; provider: string; language: string; streamUrl: string; rawUrl?: string; subtitles: CinemaSubtitleTrack[] }; expiresAt: number }
  >();

  app.all('/api/cinema/hls', async (req, res) => {
    applyCorsHeaders(res);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const rawUrl = typeof req.query.u === 'string' ? req.query.u.trim() : '';
    const rawReferer = typeof req.query.r === 'string' ? req.query.r.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing stream url parameter' });
      return;
    }

    try {
      const parsedTarget = await assertSafeExternalUrl(rawUrl);
      let safeReferer = `${parsedTarget.origin}/`;
      let safeOrigin = parsedTarget.origin;
      if (rawReferer) {
        try {
          const parsedRef = await assertSafeExternalUrl(rawReferer);
          safeReferer = parsedRef.toString();
          safeOrigin = parsedRef.origin;
        } catch {
          // keep target origin
        }
      }

      const forwardHeaders: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
      };
      if (typeof req.headers.range === 'string' && req.headers.range.trim()) {
        forwardHeaders['Range'] = req.headers.range;
      }
      if (typeof req.headers['if-range'] === 'string' && req.headers['if-range'].trim()) {
        forwardHeaders['If-Range'] = req.headers['if-range'];
      }

      const { response: upstream, finalUrl } = await fetchWithSafeRedirects(rawUrl, {
        method: req.method,
        headers: forwardHeaders,
        timeoutMs: 18000,
        refererUrl: safeReferer,
        originUrl: safeOrigin,
        includeOrigin: true,
      });

      if (upstream.status === 204 || upstream.status === 304 || req.method === 'HEAD') {
        res.status(upstream.status).end();
        return;
      }

      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      const cleanPath = finalUrl.toLowerCase().split('?')[0];
      const looksLikeM3u8 =
        ct.includes('mpegurl') ||
        ct.includes('vnd.apple.mpegurl') ||
        cleanPath.endsWith('.m3u8');

      if (looksLikeM3u8) {
        const rawText = await upstream.text();
        if (!upstream.ok) {
          res.status(upstream.status).send(rawText);
          return;
        }
        const rewritten = rewriteHlsPlaylistForRelay(rawText, finalUrl, safeReferer);
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=45');
        res.send(rewritten);
        return;
      }

      // Check text/plain responses in case an .m3u8 manifest lacks extension or mime type
      if (ct.startsWith('text/')) {
        const rawText = await upstream.text();
        if (rawText.trimStart().startsWith('#EXTM3U')) {
          const rewritten = rewriteHlsPlaylistForRelay(rawText, finalUrl, safeReferer);
          res.status(upstream.status);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'public, max-age=45');
          res.send(rewritten);
          return;
        }
        res.status(upstream.status);
        res.setHeader('Content-Type', ct || 'text/plain; charset=utf-8');
        res.send(rawText);
        return;
      }

      // Direct zero-buffer streaming pass-through for TS/m4s/jpg-disguised HLS segments & AES keys
      res.setHeader(
        'Content-Type',
        cleanPath.endsWith('.ts')
          ? 'video/mp2t'
          : ct || 'application/octet-stream',
      );
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(upstream.status);

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      req.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      sendProxyError(res, err);
    }
  });

  app.get('/api/cinema/subtitle', async (req, res) => {
    applyCorsHeaders(res);
    const rawUrl = typeof req.query.u === 'string' ? req.query.u.trim() : '';
    if (!rawUrl) {
      res.status(400).send('WEBVTT\n\n');
      return;
    }

    try {
      const { response: upstream } = await fetchWithSafeRedirects(rawUrl, {
        method: 'GET',
        timeoutMs: 8500,
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('WEBVTT\n\n');
        return;
      }
      const rawText = await upstream.text();
      const vtt = convertSrtToVtt(rawText);
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(vtt);
    } catch {
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.status(200).send('WEBVTT\n\n');
    }
  });

  async function verifyEnglishStreamManifest(
    candidateUrl: string,
    referer: string,
  ): Promise<boolean> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      await assertSafeExternalUrl(candidateUrl);
      const refUrl = new URL(referer);
      const upstream = await fetch(candidateUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Referer: referer,
          Origin: refUrl.origin,
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!upstream.ok) return false;
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (ct.startsWith('video/')) return true;
      const head = (await upstream.text()).slice(0, 64).trimStart();
      return head.startsWith('#EXTM3U');
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchEnglishSubtitles(
    type: 'movie' | 'tv',
    imdbId: string,
    season: number,
    episode: number,
  ): Promise<CinemaSubtitleTrack[]> {
    if (!/^tt\d+$/i.test(imdbId)) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const targetId = type === 'tv' ? `${imdbId}:${season}:${episode}` : imdbId;
      const subApi = `https://opensubtitles-v3.strem.io/subtitles/${type === 'tv' ? 'series' : 'movie'}/${encodeURIComponent(targetId)}.json`;
      const res = await fetch(subApi, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        subtitles?: Array<{ id?: string; url?: string; lang?: string }>;
      };
      const eng = (data.subtitles ?? []).filter(
        (s) =>
          s.url &&
          s.lang &&
          (s.lang.toLowerCase() === 'eng' ||
            s.lang.toLowerCase() === 'en' ||
            s.lang.toLowerCase().startsWith('eng')),
      );
      const seen = new Set<string>();
      const out: CinemaSubtitleTrack[] = [];
      for (const s of eng) {
        if (!s.url || seen.has(s.url)) continue;
        seen.add(s.url);
        const idx = out.length + 1;
        out.push({
          id: s.id || `eng-${idx}`,
          label: idx === 1 ? 'English (CC)' : `English #${idx}`,
          lang: 'en',
          url: `/api/cinema/subtitle?u=${encodeURIComponent(s.url)}`,
        });
        if (out.length >= 5) break;
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/cinema/resolve', async (req, res) => {
    applyCorsHeaders(res);
    const type: 'movie' | 'tv' = req.query.type === 'tv' ? 'tv' : 'movie';
    const tmdbId = typeof req.query.tmdbId === 'string' ? req.query.tmdbId.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const imdbId = typeof req.query.imdbId === 'string' ? req.query.imdbId.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const season = Math.max(1, Number.parseInt(String(req.query.season || '1'), 10) || 1);
    const episode = Math.max(1, Number.parseInt(String(req.query.episode || '1'), 10) || 1);

    const cacheKey = `${type}:${tmdbId}:${imdbId}:${season}:${episode}`;
    const cached = cinemaStreamCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const queryIds = Array.from(new Set([tmdbId, imdbId].filter(Boolean)));
    const serversToProbe = ['v6:English', 'v4:English', 'v2:English', 'v1:English'];

    const subtitlesPromise = fetchEnglishSubtitles(type, imdbId, season, episode);

    const candidateUrls: Array<{ server: string; url: string; language: string }> = [];

    if (queryIds.length > 0) {
      const primaryId = queryIds[0];
      const probeResults = await Promise.allSettled(
        serversToProbe.map(async (srvTag) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          try {
            const apiPath =
              type === 'tv'
                ? `https://core.vidzee.wtf/streams/tv/${encodeURIComponent(primaryId)}/${season}/${episode}?s=${encodeURIComponent(srvTag)}`
                : `https://core.vidzee.wtf/streams/movie/${encodeURIComponent(primaryId)}?s=${encodeURIComponent(srvTag)}`;
            const r = await fetch(apiPath, {
              signal: controller.signal,
              headers: {
                'User-Agent': BROWSER_USER_AGENT,
                Referer: 'https://player.vidzee.wtf/',
                Origin: 'https://player.vidzee.wtf',
                'Accept-Language': 'en-US,en;q=0.9',
              },
            });
            if (!r.ok) return null;
            const json = (await r.json().catch(() => null)) as
              | {
                  language?: string;
                  url?: string | Array<{ link?: string; url?: string; lang?: string; language?: string }>;
                  sources?: Array<{ url?: string; link?: string; lang?: string; language?: string }>;
                }
              | Array<{ url?: string; link?: string; lang?: string; language?: string }>
              | null;

            const found: Array<{ server: string; url: string; language: string }> = [];
            const pushIfEnglish = (url?: string, lang?: string) => {
              if (!url || !/^https?:\/\//i.test(url)) return;
              const langStr = (lang || 'English').trim();
              if (langStr && !/eng/i.test(langStr)) return;
              found.push({ server: srvTag, url, language: 'English' });
            };

            if (Array.isArray(json)) {
              for (const entry of json) {
                pushIfEnglish(entry.url || entry.link, entry.language || entry.lang);
              }
            } else if (json && typeof json === 'object') {
              if (typeof json.url === 'string') {
                pushIfEnglish(json.url, json.language);
              } else if (Array.isArray(json.url)) {
                for (const entry of json.url) {
                  pushIfEnglish(entry.url || entry.link, entry.language || entry.lang || json.language);
                }
              }
              if (Array.isArray(json.sources)) {
                for (const entry of json.sources) {
                  pushIfEnglish(entry.url || entry.link, entry.language || entry.lang || json.language);
                }
              }
            }
            return found;
          } catch {
            return null;
          } finally {
            clearTimeout(timer);
          }
        }),
      );

      for (const settled of probeResults) {
        if (settled.status === 'fulfilled' && Array.isArray(settled.value)) {
          for (const item of settled.value) {
            if (!candidateUrls.some((c) => c.url === item.url)) {
              candidateUrls.push(item);
            }
          }
        }
      }
    }

    let verifiedWinner: { server: string; url: string; language: string } | null = null;
    for (const candidate of candidateUrls) {
      const ok = await verifyEnglishStreamManifest(candidate.url, 'https://player.vidzee.wtf/');
      if (ok) {
        verifiedWinner = candidate;
        break;
      }
    }

    const subtitles = await subtitlesPromise;

    if (verifiedWinner) {
      const streamUrl = `/api/cinema/hls?u=${encodeURIComponent(verifiedWinner.url)}&r=${encodeURIComponent('https://player.vidzee.wtf/')}`;
      const payload = {
        ok: true,
        provider: `Lux Native (${verifiedWinner.server.split(':')[0].toUpperCase()})`,
        language: 'English',
        streamUrl,
        rawUrl: verifiedWinner.url,
        subtitles,
      };
      if (cinemaStreamCache.size >= 150) {
        const oldest = cinemaStreamCache.keys().next().value;
        if (oldest) cinemaStreamCache.delete(oldest);
      }
      cinemaStreamCache.set(cacheKey, {
        payload,
        expiresAt: Date.now() + 12 * 60 * 1000,
      });
      res.json(payload);
      return;
    }

    res.json({
      ok: false,
      provider: 'vidzee.wtf',
      language: 'English',
      streamUrl: '',
      subtitles,
    });
  });

  app.get('/api/movies/meta', async (req, res) => {
    const rawId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const rawType = req.query.type === 'series' ? 'series' : 'movie';
    if (!/^tt\d+$/i.test(rawId)) {
      res.status(400).json({ ok: false, error: 'Valid IMDb ID required' });
      return;
    }

    const cacheKey = `${rawType}:${rawId}`;
    const cached = cinemaMetaCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ok: true, meta: cached.meta });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const upstream = await fetch(
        `https://v3-cinemeta.strem.io/meta/${rawType}/${encodeURIComponent(rawId)}.json`,
        {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_USER_AGENT },
        },
      );
      if (!upstream.ok) {
        res.status(404).json({ ok: false, error: 'Metadata unavailable' });
        return;
      }
      const payload = (await upstream.json()) as {
        meta?: RawCinemetaItem & {
          cast?: string[];
          director?: string[];
          videos?: Array<{
            season?: number;
            episode?: number;
            number?: number;
            title?: string;
            name?: string;
            overview?: string;
          }>;
        };
      };
      const m = payload.meta;
      if (!m) {
        res.status(404).json({ ok: false, error: 'Empty metadata' });
        return;
      }
      const normalized = normalizeCinemetaItem(m, rawType);
      const seasonMap = new Map<number, Array<{ episode: number; title: string; overview?: string }>>();
      for (const v of m.videos ?? []) {
        const sNum = Number(v.season ?? 0);
        const eNum = Number(v.episode ?? v.number ?? 0);
        if (sNum > 0 && eNum > 0) {
          const list = seasonMap.get(sNum) ?? [];
          list.push({
            episode: eNum,
            title: String(v.name || v.title || `Episode ${eNum}`).trim(),
            overview: v.overview ? String(v.overview).trim() : undefined,
          });
          seasonMap.set(sNum, list);
        }
      }
      const seasons: CinemaSeasonInfo[] = Array.from(seasonMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([seasonNum, episodes]) => ({
          season: seasonNum,
          episodes: episodes.sort((a, b) => a.episode - b.episode),
        }));

      const meta: CinemaMetaDetails = {
        imdbId: normalized?.imdbId || rawId,
        tmdbId: normalized?.tmdbId || '',
        mediaType: rawType,
        title: normalized?.title || rawId,
        year: normalized?.year || '',
        rating: normalized?.rating || '',
        runtime: normalized?.runtime || '',
        genres: normalized?.genres || [],
        description: normalized?.description || '',
        cast: Array.isArray(m.cast) ? m.cast.slice(0, 8) : [],
        director: Array.isArray(m.director) ? m.director.slice(0, 3) : [],
        posterUrl: normalized?.posterUrl || '',
        backdropUrl: normalized?.backdropUrl || normalized?.posterUrl || '',
        trailerYtId: normalized?.trailerYtId || '',
        seasons,
      };

      cinemaMetaCache.set(cacheKey, {
        meta,
        expiresAt: Date.now() + 30 * 60 * 1000,
      });

      res.json({ ok: true, meta });
    } catch {
      res.status(502).json({ ok: false, error: 'Failed to resolve metadata' });
    } finally {
      clearTimeout(timer);
    }
  });

  // Legal Free Cinema Catalog & Stream Resolver (Internet Archive)
  app.get('/api/movies/catalog', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (!rawQ) {
      res.json({ ok: true, source: 'featured', items: FEATURED_PUBLIC_DOMAIN_MOVIES });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const cleanTerm = rawQ.replace(/[^a-zA-Z0-9\s\-_]/g, ' ').trim();
      if (!cleanTerm) {
        res.json({ ok: true, source: 'featured', items: FEATURED_PUBLIC_DOMAIN_MOVIES });
        return;
      }

      const searchQuery = `(${cleanTerm}) AND (collection:opensource_movies OR collection:feature_films OR collection:blenderfoundation OR collection:SciFi_Horror OR collection:animationandcartoons) AND mediatype:movies`;
      const apiUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
        searchQuery,
      )}&fl[]=identifier,title,year,description,subject,runtime&sort[]=downloads+desc&rows=28&page=1&output=json`;

      const upstream = await fetch(apiUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Archive HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string;
            year?: string | number;
            runtime?: string;
            description?: string | string[];
            subject?: string | string[];
          }>;
        };
      };

      const docs = data.response?.docs ?? [];
      const items: ArchiveMovieItem[] = docs
        .filter((d) => typeof d.identifier === 'string' && /^[a-zA-Z0-9._-]+$/.test(d.identifier))
        .map((d) => {
          const id = d.identifier as string;
          const descRaw = Array.isArray(d.description) ? d.description[0] : d.description;
          const cleanDesc = String(descRaw || 'Public domain archive feature film.')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 180);
          const subj = Array.isArray(d.subject) ? d.subject[0] : d.subject;
          return {
            id,
            title: String(d.title || id).trim(),
            year: d.year ? String(d.year) : 'Classic',
            runtime: d.runtime ? String(d.runtime) : 'Full Film',
            genre: subj ? String(subj).split(';')[0].trim().slice(0, 28) : 'Public Domain',
            category: 'Classics',
            description: cleanDesc,
            posterUrl: `/api/movies/poster?id=${encodeURIComponent(id)}`,
          };
        });

      res.json({ ok: true, source: 'archive', items });
    } catch {
      const lowered = rawQ.toLowerCase();
      const filtered = FEATURED_PUBLIC_DOMAIN_MOVIES.filter(
        (m) =>
          m.title.toLowerCase().includes(lowered) ||
          m.genre.toLowerCase().includes(lowered),
      );
      res.json({ ok: true, source: 'featured-fallback', items: filtered });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/movies/stream', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid movie identifier' });
      return;
    }

    const featured = FEATURED_PUBLIC_DOMAIN_MOVIES.find((m) => m.id === id);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const metaUrl = `https://archive.org/metadata/${encodeURIComponent(id)}`;
      const upstream = await fetch(metaUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Metadata HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        metadata?: {
          title?: string;
          description?: string | string[];
          year?: string | number;
          runtime?: string;
        };
        files?: Array<{ name?: string; format?: string; size?: string }>;
      };

      const files = data.files ?? [];
      const mp4Candidate =
        files.find((f) => f.name && /\.mp4$/i.test(f.name) && f.format === 'MPEG4') ||
        files.find((f) => f.name && /\.mp4$/i.test(f.name)) ||
        files.find((f) => f.name && /\.(webm|ogv)$/i.test(f.name));

      const rawUpstreamMedia = mp4Candidate?.name
        ? `https://archive.org/download/${encodeURIComponent(id)}/${mp4Candidate.name
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`
        : '';

      const videoUrl = rawUpstreamMedia
        ? `/api/media/stream?url=${encodeURIComponent(rawUpstreamMedia)}`
        : '';

      const descRaw = Array.isArray(data.metadata?.description)
        ? data.metadata?.description[0]
        : data.metadata?.description;

      res.json({
        ok: true,
        id,
        title: String(featured?.title || data.metadata?.title || id),
        year: featured?.year || (data.metadata?.year ? String(data.metadata.year) : ''),
        runtime: featured?.runtime || (data.metadata?.runtime ? String(data.metadata.runtime) : ''),
        imdbId: featured?.imdbId || '',
        description:
          featured?.description ||
          String(descRaw || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 320),
        videoUrl,
        embedUrl: `/gw/https/archive.org/embed/${encodeURIComponent(id)}`,
        posterUrl: `/api/movies/poster?id=${encodeURIComponent(id)}`,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to resolve stream',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/movies/poster', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
      res.status(400).end();
      return;
    }

    const featured = FEATURED_PUBLIC_DOMAIN_MOVIES.find((m) => m.id === id);
    const escapeXml = (s: string) =>
      s.replace(/[<>&"']/g, (ch) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ''),
      );

    const renderObsidianPoster = () => {
      const title = escapeXml((featured?.title || id.replace(/[_-]+/g, ' ')).slice(0, 30));
      const meta = escapeXml(
        featured ? `${featured.year} · ${featured.genre}` : 'OPEN ARCHIVE CINEMA',
      );
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 620" width="420" height="620">
  <defs>
    <radialGradient id="g" cx="50%" cy="28%" r="65%">
      <stop offset="0%" stop-color="#27241e"/>
      <stop offset="62%" stop-color="#0d0e13"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
  </defs>
  <rect width="420" height="620" fill="url(#g)"/>
  <rect x="16" y="16" width="388" height="588" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.1"/>
  <circle cx="210" cy="235" r="76" fill="none" stroke="#EDE6DA" stroke-opacity="0.16" stroke-width="1.5"/>
  <polygon points="196,208 242,235 196,262" fill="#EDE6DA" fill-opacity="0.65"/>
  <text x="34" y="510" fill="#F5F3EF" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.02em">${title}</text>
  <text x="34" y="544" fill="#9E9B94" font-family="ui-monospace, monospace" font-size="13" letter-spacing="0.06em">${meta}</text>
</svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(svg);
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(`https://archive.org/services/img/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (
        upstream.ok &&
        !upstream.url.includes('notfound') &&
        ct.startsWith('image/')
      ) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.length >= 1200) {
          res.setHeader('Content-Type', ct);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.status(200).send(buf);
          return;
        }
      }

      // Secondary check: look for a real JPG/PNG frame inside metadata files (e.g. SCP Overlord)
      const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (metaRes.ok) {
        const metaData = (await metaRes.json()) as {
          files?: Array<{ name?: string }>;
        };
        const coverFile = (metaData.files ?? []).find(
          (f) => f.name && /\.(jpg|jpeg|png)$/i.test(f.name) && !/notfound/i.test(f.name),
        );
        if (coverFile?.name) {
          const encodedFile = coverFile.name.split('/').map(encodeURIComponent).join('/');
          const fileRes = await fetch(
            `https://archive.org/download/${encodeURIComponent(id)}/${encodedFile}`,
            { signal: controller.signal, headers: { 'User-Agent': BROWSER_USER_AGENT } },
          );
          const fileCt = (fileRes.headers.get('content-type') || '').toLowerCase();
          if (fileRes.ok && fileCt.startsWith('image/')) {
            const fileBuf = Buffer.from(await fileRes.arrayBuffer());
            if (fileBuf.length >= 1200) {
              res.setHeader('Content-Type', fileCt);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.status(200).send(fileBuf);
              return;
            }
          }
        }
      }
      renderObsidianPoster();
    } catch {
      renderObsidianPoster();
    } finally {
      clearTimeout(timer);
    }
  });

  // Modern Popular Music Catalog (Deezer Top Charts + Audius Full Tracks + Internet Archive)
  const musicChartCache = new Map<string, { items: ArchiveMusicItem[]; expiresAt: number }>();

  async function resolveAudiusApiHost(): Promise<string> {
    try {
      const res = await fetch('https://api.audius.co', {
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      const data = (await res.json()) as { data?: string[] };
      const host = data.data?.find((u) => typeof u === 'string' && u.startsWith('https://'));
      return host ? host.replace(/\/+$/, '') : 'https://discoveryprovider.audius.co';
    } catch {
      return 'https://discoveryprovider.audius.co';
    }
  }

  function formatDurationLabel(sec?: number): string {
    if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  }

  interface ServerSaavnSong {
    id?: string;
    name?: string;
    title?: string;
    year?: string | number;
    duration?: string | number;
    primaryArtists?: string;
    artists?: { primary?: Array<{ name?: string }> };
    album?: { id?: string; name?: string };
    image?: Array<{ quality?: string; url?: string; link?: string }>;
    downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
  }

  function decodeEntityText(raw: string): string {
    return raw
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&apos;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
  }

  function pickServerSaavnMediaUrl(
    entries?: Array<{ quality?: string; url?: string; link?: string }>,
  ): string {
    if (!Array.isArray(entries) || entries.length === 0) return '';
    for (const q of ['320kbps', '160kbps', '96kbps', '500x500', '150x150']) {
      const m = entries.find((e) => e?.quality?.toLowerCase() === q && (e.url || e.link));
      if (m) return String(m.url || m.link || '').replace(/^http:\/\//i, 'https://');
    }
    for (let i = entries.length - 1; i >= 0; i--) {
      const u = entries[i]?.url || entries[i]?.link;
      if (u) return String(u).replace(/^http:\/\//i, 'https://');
    }
    return '';
  }

  function getServerSaavnArtist(song: ServerSaavnSong): string {
    if (song.artists?.primary?.length) {
      const names = song.artists.primary
        .map((a) => decodeEntityText(String(a?.name || '')))
        .filter(Boolean);
      if (names.length > 0) return names.slice(0, 3).join(', ');
    }
    return song.primaryArtists ? decodeEntityText(song.primaryArtists) : 'Chart Artist';
  }

  async function searchServerSaavnSongs(query: string, limit = 18): Promise<ServerSaavnSong[]> {
    const endpoints = [
      `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`,
      `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`,
    ];
    for (const url of endpoints) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(url, {
          signal: ctrl.signal,
          headers: { 'User-Agent': BROWSER_USER_AGENT },
        });
        if (!res.ok) continue;
        const json = (await res.json()) as {
          data?: { results?: ServerSaavnSong[] } | ServerSaavnSong[];
        };
        const rows = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.results)
            ? json.data.results
            : [];
        if (rows.length > 0) return rows;
      } catch {
        // try fallback mirror
      } finally {
        clearTimeout(timer);
      }
    }
    return [];
  }

  function pickServerBestMatch(
    candidates: ServerSaavnSong[],
    title: string,
    artist: string,
  ): ServerSaavnSong | null {
    const cleanTitle = title.toLowerCase().replace(/\([^)]*\)/g, '').trim();
    const cleanArtist = artist.toLowerCase().split(/[,&]/)[0].trim();
    let best: ServerSaavnSong | null = null;
    let bestScore = -1;
    for (const s of candidates) {
      if (!pickServerSaavnMediaUrl(s.downloadUrl)) continue;
      const dur = Number(s.duration || 0);
      if (dur > 0 && dur < 45) continue;
      const sName = decodeEntityText(String(s.name || s.title || '')).toLowerCase();
      const sArtist = getServerSaavnArtist(s).toLowerCase();
      let score = 0;
      if (sName === cleanTitle) score += 6;
      else if (sName.includes(cleanTitle) || cleanTitle.includes(sName)) score += 3;
      if (cleanArtist && sArtist.includes(cleanArtist)) score += 4;
      if (sName.includes('nightcore') && !cleanTitle.includes('nightcore')) score -= 5;
      if (sName.includes('sped up') && !cleanTitle.includes('sped up')) score -= 5;
      if (dur >= 90) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best || candidates.find((c) => Boolean(pickServerSaavnMediaUrl(c.downloadUrl))) || null;
  }

  app.get('/api/music/catalog', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const rawSource = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'popular';

    if (rawSource === 'archive' && !rawQ) {
      res.json({ ok: true, source: 'archive', items: FEATURED_OPEN_MUSIC });
      return;
    }

    const cacheKey = `${rawSource}::${rawQ.toLowerCase()}`;
    const cached = musicChartCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ok: true, source: rawSource, items: cached.items });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    try {
      if (rawSource === 'trending') {
        const host = await resolveAudiusApiHost();
        const url = rawQ
          ? `${host}/v1/tracks/search?query=${encodeURIComponent(rawQ)}&app_name=LuxPortal&limit=42`
          : `${host}/v1/tracks/trending?app_name=LuxPortal&limit=42`;
        const upstream = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US,en;q=0.9' },
        });
        if (!upstream.ok) throw new Error(`Audius HTTP ${upstream.status}`);
        const payload = (await upstream.json()) as {
          data?: Array<{
            id?: string;
            title?: string;
            genre?: string;
            duration?: number;
            play_count?: number;
            release_date?: string;
            description?: string;
            user?: { name?: string };
            artwork?: { '480x480'?: string; '150x150'?: string };
            stream?: { url?: string };
          }>;
        };
        const items = (payload.data ?? [])
          .filter((t) => t?.id && t?.title)
          .map((t) => {
            const art = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';
            const yr = t.release_date ? String(t.release_date).slice(0, 4) : '2026';
            const dur = formatDurationLabel(t.duration);
            return {
              id: `au:${t.id}`,
              title: String(t.title).trim(),
              artist: String(t.user?.name || 'Audius Artist').trim(),
              year: dur ? `${yr} · ${dur}` : yr,
              genre: String(t.genre || 'Trending').trim(),
              category: 'Featured' as const,
              description: String(
                t.description || `Full-length streaming track by ${t.user?.name || 'Audius Artist'} (${(t.play_count || 0).toLocaleString()} plays).`,
              )
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 220),
              coverUrl: art
                ? `/api/media/image?url=${encodeURIComponent(art)}&title=${encodeURIComponent(String(t.title))}`
                : `/api/media/image?title=${encodeURIComponent(String(t.title))}`,
              streamUrl: t.stream?.url
                ? `/api/media/stream?url=${encodeURIComponent(t.stream.url)}`
                : `/api/media/stream?url=${encodeURIComponent(`${host}/v1/tracks/${encodeURIComponent(String(t.id))}/stream?app_name=LuxPortal`)}`,
            };
          });

        if (items.length > 0) {
          musicChartCache.set(cacheKey, { items, expiresAt: Date.now() + 10 * 60 * 1000 });
        }
        res.json({ ok: true, source: 'audius', items });
        return;
      }

      if (rawSource === 'popular') {
        const defaultSeeds = [
          'The Weeknd Blinding Lights Starboy',
          'Kendrick Lamar Not Like Us',
          'Billie Eilish BIRDS OF A FEATHER',
          'SZA Snooze Kill Bill',
          'Drake Passionfruit',
          'Sabrina Carpenter Espresso',
        ];

        const [saavnResults, deezerRes] = await Promise.all([
          rawQ
            ? searchServerSaavnSongs(rawQ, 28)
            : Promise.allSettled(defaultSeeds.map((q) => searchServerSaavnSongs(q, 5))).then(
                (sets) =>
                  sets.flatMap((s) => (s.status === 'fulfilled' ? s.value : [])),
              ),
          fetch(
            rawQ
              ? `https://api.deezer.com/search?q=${encodeURIComponent(rawQ)}&limit=24`
              : 'https://api.deezer.com/chart/0/tracks?limit=24',
            {
              signal: controller.signal,
              headers: {
                'User-Agent': BROWSER_USER_AGENT,
                'Accept-Language': 'en-US,en;q=0.9',
              },
            },
          ).catch(() => null),
        ]);

        const merged: ArchiveMusicItem[] = [];
        const seenKeys = new Set<string>();

        for (const s of saavnResults) {
          const id = String(s.id || '').trim();
          const title = decodeEntityText(String(s.name || s.title || '').trim());
          const audioUrl = pickServerSaavnMediaUrl(s.downloadUrl);
          if (!id || !title || !audioUrl) continue;
          const artist = getServerSaavnArtist(s);
          const key = `${title.toLowerCase().replace(/\([^)]*\)/g, '').trim()}::${artist.toLowerCase().split(',')[0].trim()}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);

          const cover = pickServerSaavnMediaUrl(s.image);
          const durLabel = formatDurationLabel(Number(s.duration || 0));
          const yr = s.year ? String(s.year) : 'Full Track';
          merged.push({
            id: `sv:${id}:${s.album?.id || '0'}`,
            title,
            artist,
            year: durLabel ? `${yr} · ${durLabel}` : yr,
            genre: decodeEntityText(String(s.album?.name || 'Full Track')).slice(0, 28),
            category: 'Featured',
            description: `${title} by ${artist} — Full-length 320kbps studio audio (${durLabel || 'Full Song'}).`,
            coverUrl: cover
              ? `/api/media/image?url=${encodeURIComponent(cover)}&title=${encodeURIComponent(title)}`
              : `/api/media/image?title=${encodeURIComponent(title)}`,
          });
        }

        if (deezerRes && deezerRes.ok) {
          const payload = (await deezerRes.json().catch(() => null)) as {
            data?: Array<{
              id?: number | string;
              title?: string;
              title_short?: string;
              duration?: number;
              position?: number;
              artist?: { name?: string };
              album?: { id?: number | string; title?: string; cover_big?: string; cover_medium?: string };
            }>;
          } | null;
          for (const [idx, t] of (payload?.data ?? []).entries()) {
            if (!t?.id || !t?.title) continue;
            const title = String(t.title_short || t.title).trim();
            const artist = String(t.artist?.name || 'Chart Artist').trim();
            const key = `${title.toLowerCase().replace(/\([^)]*\)/g, '').trim()}::${artist.toLowerCase().split(',')[0].trim()}`;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);

            const cover = t.album?.cover_big || t.album?.cover_medium || '';
            const albumId = t.album?.id ? String(t.album.id) : '0';
            const dur = formatDurationLabel(t.duration);
            merged.push({
              id: `dz:${t.id}:${albumId}`,
              title,
              artist,
              year: dur ? `#${t.position || idx + 1} · ${dur}` : 'Charts',
              genre: t.album?.title ? String(t.album.title).slice(0, 28) : 'Popular Hits',
              category: 'Featured',
              description: `${title} by ${artist} — Full-length audio auto-matched on play.`,
              coverUrl: cover
                ? `/api/media/image?url=${encodeURIComponent(cover)}&title=${encodeURIComponent(title)}`
                : `/api/media/image?title=${encodeURIComponent(title)}`,
            });
          }
        }

        const finalItems = merged.slice(0, 42);
        if (finalItems.length > 0) {
          musicChartCache.set(cacheKey, { items: finalItems, expiresAt: Date.now() + 10 * 60 * 1000 });
        }
        res.json({ ok: true, source: 'full-popular', items: finalItems.length > 0 ? finalItems : FEATURED_OPEN_MUSIC });
        return;
      }

      const cleanTerm = rawQ.replace(/[^a-zA-Z0-9\s\-_]/g, ' ').trim();
      if (!cleanTerm) {
        res.json({ ok: true, source: 'archive', items: FEATURED_OPEN_MUSIC });
        return;
      }

      const searchQuery = `(${cleanTerm}) AND (collection:netlabels OR collection:freemusicarchive OR subject:electronic OR subject:lofi OR subject:jazz OR subject:soundtrack) AND mediatype:audio`;
      const apiUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
        searchQuery,
      )}&fl[]=identifier,title,creator,year,subject,description&sort[]=downloads+desc&rows=28&page=1&output=json`;

      const upstream = await fetch(apiUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Archive HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string;
            creator?: string | string[];
            year?: string | number;
            subject?: string | string[];
            description?: string | string[];
          }>;
        };
      };

      const docs = data.response?.docs ?? [];
      const items: ArchiveMusicItem[] = docs
        .filter((d) => typeof d.identifier === 'string' && /^[a-zA-Z0-9._-]+$/.test(d.identifier))
        .map((d) => {
          const id = d.identifier as string;
          const descRaw = Array.isArray(d.description) ? d.description[0] : d.description;
          const creatorRaw = Array.isArray(d.creator) ? d.creator[0] : d.creator;
          const subj = Array.isArray(d.subject) ? d.subject[0] : d.subject;
          return {
            id,
            title: String(d.title || id).trim(),
            artist: String(creatorRaw || 'Open Archive Artist').trim().slice(0, 48),
            year: d.year ? String(d.year) : 'Archive',
            genre: subj ? String(subj).split(';')[0].trim().slice(0, 26) : 'Open Audio',
            category: 'Featured',
            description: String(descRaw || 'Open Creative Commons archive release.')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 180),
            coverUrl: `/api/music/cover?id=${encodeURIComponent(id)}`,
          };
        });

      res.json({ ok: true, source: 'archive', items });
    } catch {
      const lowered = rawQ.toLowerCase();
      const filtered = FEATURED_OPEN_MUSIC.filter((m) =>
        lowered
          ? m.title.toLowerCase().includes(lowered) ||
            m.artist.toLowerCase().includes(lowered) ||
            m.genre.toLowerCase().includes(lowered)
          : true,
      );
      res.json({ ok: true, source: 'featured-fallback', items: filtered });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/music/stream', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._:-]+$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid audio identifier' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    try {
      const resolveSaavnById = async (songId: string, albumIdHint?: string, knownSong?: ServerSaavnSong) => {
        let primarySong = knownSong;
        if (!primarySong || !pickServerSaavnMediaUrl(primarySong.downloadUrl)) {
          for (const url of [
            `https://jiosaavn-api-privatecvc2.vercel.app/songs?id=${encodeURIComponent(songId)}`,
            `https://saavn.sumit.co/api/songs/${encodeURIComponent(songId)}`,
          ]) {
            try {
              const r = await fetch(url, {
                signal: controller.signal,
                headers: { 'User-Agent': BROWSER_USER_AGENT },
              });
              if (!r.ok) continue;
              const j = (await r.json()) as { data?: ServerSaavnSong[] | ServerSaavnSong };
              const found = Array.isArray(j.data) ? j.data[0] : j.data;
              if (found?.id && pickServerSaavnMediaUrl(found.downloadUrl)) {
                primarySong = found;
                break;
              }
            } catch {
              // continue
            }
          }
        }
        if (!primarySong) return null;
        const rawAudio = pickServerSaavnMediaUrl(primarySong.downloadUrl);
        if (!rawAudio) return null;

        const title = decodeEntityText(String(primarySong.name || primarySong.title || 'Selected Track'));
        const artist = getServerSaavnArtist(primarySong);
        const coverRaw = pickServerSaavnMediaUrl(primarySong.image);
        const resolvedCover = coverRaw
          ? `/api/media/image?url=${encodeURIComponent(coverRaw)}&title=${encodeURIComponent(title)}`
          : `/api/media/image?title=${encodeURIComponent(title)}`;
        const resolvedAlbumId =
          albumIdHint && albumIdHint !== '0' ? albumIdHint : String(primarySong.album?.id || '');

        const tracks: Array<{ index: number; title: string; length: string; audioUrl: string; isFullTrack: boolean }> = [
          {
            index: 0,
            title,
            length: formatDurationLabel(Number(primarySong.duration || 0)),
            audioUrl: `/api/media/stream?url=${encodeURIComponent(rawAudio)}`,
            isFullTrack: true,
          },
        ];

        if (resolvedAlbumId) {
          for (const albumUrl of [
            `https://jiosaavn-api-privatecvc2.vercel.app/albums?id=${encodeURIComponent(resolvedAlbumId)}`,
            `https://saavn.sumit.co/api/albums?id=${encodeURIComponent(resolvedAlbumId)}`,
          ]) {
            try {
              const ar = await fetch(albumUrl, {
                signal: controller.signal,
                headers: { 'User-Agent': BROWSER_USER_AGENT },
              });
              if (!ar.ok) continue;
              const aj = (await ar.json()) as { data?: { songs?: ServerSaavnSong[] } };
              for (const tr of aj.data?.songs ?? []) {
                if (!tr.id || String(tr.id) === songId) continue;
                const u = pickServerSaavnMediaUrl(tr.downloadUrl);
                if (!u) continue;
                tracks.push({
                  index: tracks.length,
                  title: decodeEntityText(String(tr.name || tr.title || `Track ${tracks.length + 1}`)),
                  length: formatDurationLabel(Number(tr.duration || 0)),
                  audioUrl: `/api/media/stream?url=${encodeURIComponent(u)}`,
                  isFullTrack: true,
                });
                if (tracks.length >= 20) break;
              }
              if (tracks.length > 1) break;
            } catch {
              // ignore
            }
          }
        }

        return {
          ok: true,
          id,
          title: decodeEntityText(String(primarySong.album?.name || title)),
          artist,
          year: primarySong.year ? String(primarySong.year) : 'Full Track',
          genre: '320kbps Full Track',
          coverUrl: resolvedCover,
          isFullTrack: true,
          sourceLabel: 'Full Studio Stream',
          tracks,
        };
      };

      // 1. Direct Full-Length Saavn Track (sv:<songId>:<albumId>)
      if (id.startsWith('sv:')) {
        const [, songId, albumId] = id.split(':');
        const resolved = await resolveSaavnById(songId, albumId);
        if (!resolved) {
          res.status(404).json({ ok: false, error: 'Full track stream unavailable.' });
          return;
        }
        res.json(resolved);
        return;
      }

      // 2. Deezer chart track -> auto-match FULL-LENGTH 320kbps track first, fallback to preview
      if (id.startsWith('dz:')) {
        const [, trackId, albumId] = id.split(':');
        const trackRes = await fetch(`https://api.deezer.com/track/${encodeURIComponent(trackId)}`, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US,en;q=0.9' },
        });
        if (!trackRes.ok) throw new Error(`Deezer track HTTP ${trackRes.status}`);
        const trackData = (await trackRes.json()) as {
          id?: number;
          title?: string;
          duration?: number;
          preview?: string;
          release_date?: string;
          artist?: { name?: string };
          album?: { id?: number; title?: string; cover_big?: string };
        };

        if (trackData.title) {
          const candidates = await searchServerSaavnSongs(
            `${trackData.title} ${trackData.artist?.name || ''}`.trim(),
            8,
          );
          const matched = pickServerBestMatch(
            candidates,
            trackData.title,
            trackData.artist?.name || '',
          );
          if (matched?.id) {
            const fullPayload = await resolveSaavnById(matched.id, matched.album?.id, matched);
            if (fullPayload) {
              res.json(fullPayload);
              return;
            }
          }
        }

        const coverUrlRaw = trackData.album?.cover_big || '';
        const resolvedCover = coverUrlRaw
          ? `/api/media/image?url=${encodeURIComponent(coverUrlRaw)}&title=${encodeURIComponent(trackData.title || 'Track')}`
          : `/api/media/image?title=${encodeURIComponent(trackData.title || 'Track')}`;

        const resolvedAlbumId = albumId || (trackData.album?.id ? String(trackData.album.id) : '');
        const tracks: Array<{ index: number; title: string; length: string; audioUrl: string; isFullTrack?: boolean }> = [];

        if (trackData.preview) {
          tracks.push({
            index: 0,
            title: trackData.title || 'Selected Track',
            length: formatDurationLabel(trackData.duration),
            audioUrl: `/api/media/stream?url=${encodeURIComponent(trackData.preview)}`,
            isFullTrack: false,
          });
        }

        if (resolvedAlbumId) {
          try {
            const albumTracksRes = await fetch(
              `https://api.deezer.com/album/${encodeURIComponent(resolvedAlbumId)}/tracks?limit=15`,
              {
                signal: controller.signal,
                headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US,en;q=0.9' },
              },
            );
            if (albumTracksRes.ok) {
              const albumTracksData = (await albumTracksRes.json()) as {
                data?: Array<{ id?: number; title?: string; duration?: number; preview?: string }>;
              };
              for (const tr of albumTracksData.data ?? []) {
                if (!tr.preview || String(tr.id) === trackId) continue;
                tracks.push({
                  index: tracks.length,
                  title: tr.title || `Track ${tracks.length + 1}`,
                  length: formatDurationLabel(tr.duration),
                  audioUrl: `/api/media/stream?url=${encodeURIComponent(tr.preview)}`,
                  isFullTrack: false,
                });
              }
            }
          } catch {
            // single track is still playable
          }
        }

        if (tracks.length === 0) {
          res.status(404).json({ ok: false, error: 'No playable stream returned for this track.' });
          return;
        }

        res.json({
          ok: true,
          id,
          title: trackData.album?.title || trackData.title || 'Top Hit',
          artist: trackData.artist?.name || 'Chart Artist',
          year: trackData.release_date ? trackData.release_date.slice(0, 4) : 'Popular Charts',
          genre: 'Chart Preview',
          coverUrl: resolvedCover,
          isFullTrack: false,
          sourceLabel: '30s Chart Preview',
          tracks,
        });
        return;
      }

      // 3. Audius full-length track resolution (au:<trackId>)
      if (id.startsWith('au:')) {
        const trackId = id.slice(3);
        const host = await resolveAudiusApiHost();
        const trackRes = await fetch(
          `${host}/v1/tracks/${encodeURIComponent(trackId)}?app_name=LuxPortal`,
          {
            signal: controller.signal,
            headers: { 'User-Agent': BROWSER_USER_AGENT },
          },
        );
        if (!trackRes.ok) throw new Error(`Audius track HTTP ${trackRes.status}`);
        const payload = (await trackRes.json()) as {
          data?: {
            id?: string;
            title?: string;
            genre?: string;
            duration?: number;
            release_date?: string;
            user?: { name?: string };
            artwork?: { '480x480'?: string; '150x150'?: string };
            stream?: { url?: string };
          };
        };
        const t = payload.data;
        if (!t?.title) {
          res.status(404).json({ ok: false, error: 'Audius track unavailable.' });
          return;
        }
        const rawStream =
          t.stream?.url ||
          `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=LuxPortal`;
        const art = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';

        res.json({
          ok: true,
          id,
          title: t.title,
          artist: t.user?.name || 'Audius Artist',
          year: t.release_date ? t.release_date.slice(0, 4) : '2026',
          genre: t.genre || 'Trending',
          isFullTrack: true,
          sourceLabel: 'Full Studio Stream',
          coverUrl: art
            ? `/api/media/image?url=${encodeURIComponent(art)}&title=${encodeURIComponent(t.title)}`
            : `/api/media/image?title=${encodeURIComponent(t.title)}`,
          tracks: [
            {
              index: 0,
              title: t.title,
              length: formatDurationLabel(t.duration),
              audioUrl: `/api/media/stream?url=${encodeURIComponent(rawStream)}`,
              isFullTrack: true,
            },
          ],
        });
        return;
      }

      const featured = FEATURED_OPEN_MUSIC.find((m) => m.id === id);
      const metaUrl = `https://archive.org/metadata/${encodeURIComponent(id)}`;
      const upstream = await fetch(metaUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Metadata HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        metadata?: {
          title?: string;
          creator?: string | string[];
          year?: string | number;
          description?: string | string[];
        };
        files?: Array<{ name?: string; title?: string; track?: string; length?: string; format?: string }>;
      };

      const files = data.files ?? [];
      const audioFiles = files.filter(
        (f) => f.name && /\.(mp3|ogg|m4a|flac)$/i.test(f.name),
      );
      const mp3Tracks = audioFiles.filter((f) => /\.mp3$/i.test(f.name || ''));
      const chosenTracks = (mp3Tracks.length > 0 ? mp3Tracks : audioFiles).slice(0, 24);

      const tracks = chosenTracks.map((f, index) => {
        const fileName = f.name as string;
        const upstreamTrackUrl = `https://archive.org/download/${encodeURIComponent(id)}/${fileName
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`;
        const fallbackTitle = fileName
          .split('/')
          .pop()
          ?.replace(/\.(mp3|ogg|m4a|flac)$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        return {
          index,
          title: (f.title || fallbackTitle || `Track ${index + 1}`).trim(),
          length: f.length || '',
          audioUrl: `/api/media/stream?url=${encodeURIComponent(upstreamTrackUrl)}`,
        };
      });

      if (tracks.length === 0) {
        res.status(404).json({ ok: false, error: 'No playable audio tracks found for this release.' });
        return;
      }

      const creatorRaw = Array.isArray(data.metadata?.creator)
        ? data.metadata?.creator[0]
        : data.metadata?.creator;

      res.json({
        ok: true,
        id,
        title: String(featured?.title || data.metadata?.title || id),
        artist: String(featured?.artist || creatorRaw || 'Open Archive Artist'),
        year: featured?.year || (data.metadata?.year ? String(data.metadata.year) : ''),
        genre: featured?.genre || 'Open Audio',
        coverUrl: `/api/music/cover?id=${encodeURIComponent(id)}`,
        tracks,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to resolve audio release',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/music/cover', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
      res.status(400).end();
      return;
    }

    const featured = FEATURED_OPEN_MUSIC.find((m) => m.id === id);
    const escapeXml = (s: string) =>
      s.replace(/[<>&"']/g, (ch) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ''),
      );

    const renderObsidianVinylCover = () => {
      const title = escapeXml((featured?.title || id.replace(/[_-]+/g, ' ')).slice(0, 26));
      const artist = escapeXml((featured?.artist || 'LUX AUDIO').slice(0, 28));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
  <defs>
    <radialGradient id="vg" cx="50%" cy="42%" r="60%">
      <stop offset="0%" stop-color="#2a2620"/>
      <stop offset="65%" stop-color="#0d0e13"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
  </defs>
  <rect width="500" height="500" fill="url(#vg)"/>
  <circle cx="250" cy="215" r="115" fill="#070709" stroke="#FFFFFF" stroke-opacity="0.1"/>
  <circle cx="250" cy="215" r="82" fill="none" stroke="#EDE6DA" stroke-opacity="0.12"/>
  <circle cx="250" cy="215" r="42" fill="#EDE6DA" fill-opacity="0.14"/>
  <circle cx="250" cy="215" r="10" fill="#050507"/>
  <text x="36" y="422" fill="#F5F3EF" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.02em">${title}</text>
  <text x="36" y="454" fill="#9E9B94" font-family="ui-monospace, monospace" font-size="14" letter-spacing="0.06em">${artist}</text>
</svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(svg);
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      // If featured entry names an exact crisp cover file, try it first
      if (featured?.coverFile) {
        const encodedCover = featured.coverFile.split('/').map(encodeURIComponent).join('/');
        const directRes = await fetch(
          `https://archive.org/download/${encodeURIComponent(id)}/${encodedCover}`,
          { signal: controller.signal, headers: { 'User-Agent': BROWSER_USER_AGENT } },
        );
        const directCt = (directRes.headers.get('content-type') || '').toLowerCase();
        if (directRes.ok && directCt.startsWith('image/')) {
          const directBuf = Buffer.from(await directRes.arrayBuffer());
          if (directBuf.length >= 1200) {
            res.setHeader('Content-Type', directCt);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.status(200).send(directBuf);
            return;
          }
        }
      }

      const upstream = await fetch(`https://archive.org/services/img/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (
        upstream.ok &&
        !upstream.url.includes('notfound') &&
        ct.startsWith('image/')
      ) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.length >= 1200) {
          res.setHeader('Content-Type', ct);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.status(200).send(buf);
          return;
        }
      }

      // Search metadata for any embedded jpg/png album artwork
      const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (metaRes.ok) {
        const metaData = (await metaRes.json()) as {
          files?: Array<{ name?: string }>;
        };
        const imgFile =
          (metaData.files ?? []).find(
            (f) => f.name && /\.(jpg|jpeg)$/i.test(f.name) && !/^__ia_thumb/i.test(f.name) && !/_thumb/i.test(f.name),
          ) ||
          (metaData.files ?? []).find(
            (f) => f.name && /(cover|front|folder|album).*\.(jpg|jpeg|png)$/i.test(f.name),
          );
        if (imgFile?.name) {
          const encodedImg = imgFile.name.split('/').map(encodeURIComponent).join('/');
          const imgRes = await fetch(
            `https://archive.org/download/${encodeURIComponent(id)}/${encodedImg}`,
            { signal: controller.signal, headers: { 'User-Agent': BROWSER_USER_AGENT } },
          );
          const imgCt = (imgRes.headers.get('content-type') || '').toLowerCase();
          if (imgRes.ok && imgCt.startsWith('image/')) {
            const imgBuf = Buffer.from(await imgRes.arrayBuffer());
            if (imgBuf.length >= 1200) {
              res.setHeader('Content-Type', imgCt);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.status(200).send(imgBuf);
              return;
            }
          }
        }
      }

      renderObsidianVinylCover();
    } catch {
      renderObsidianVinylCover();
    } finally {
      clearTimeout(timer);
    }
  });

  // CORS Preflights for /api/proxy and /gw/*
  app.options(['/api/proxy', '/gw', '/gw/*'], (_req, res) => {
    applyCorsHeaders(res);
    res.status(204).end();
  });

  // Built-in CORS & HTML Proxy Relay endpoint
  app.all('/api/proxy', rawBodyMiddleware, async (req, res) => {
    applyCorsHeaders(res);
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url query parameter' });
      return;
    }

    try {
      const parsedInitial = await assertSafeExternalUrl(rawUrl);
      const reqBody = Buffer.isBuffer(req.body) ? req.body : undefined;
      const { response: upstream, finalUrl } = await fetchWithSafeRedirects(rawUrl, {
        method: req.method,
        headers: buildForwardHeaders(
          req,
          parsedInitial,
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        ),
        body: reqBody,
        timeoutMs: 20000,
      });

      const contentType =
        upstream.headers.get('content-type') || 'text/html; charset=utf-8';
      const buffer = Buffer.from(await upstream.arrayBuffer());

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Lux-Proxy', '1');
      res.setHeader('X-Lux-Final-Url', finalUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      sendProxyError(res, err);
    }
  });

  // Full Same-Origin Reverse Proxy Gateway (/gw/<scheme>/<host>/<path>)
  app.use('/gw', rawBodyMiddleware, async (req, res) => {
    let targetUrlRaw = decodeGatewayPath(req.originalUrl);
    if (!targetUrlRaw) {
      applyCorsHeaders(res);
      res.status(400).json({ error: 'Malformed gateway target path' });
      return;
    }

    // Re-anchor leaked localhost gateway targets using Referer's upstream origin
    try {
      const parsedTarget = new URL(targetUrlRaw);
      if (parsedTarget.hostname === 'localhost' || parsedTarget.hostname === '127.0.0.1') {
        const referer = req.get('referer') || '';
        const refMatch = referer.match(/\/gw\/(https?)\/([^/?#]+)/i);
        if (refMatch) {
          targetUrlRaw = `${refMatch[1].toLowerCase()}://${refMatch[2]}${parsedTarget.pathname}${parsedTarget.search}${parsedTarget.hash}`;
        }
      }
    } catch {
      // ignore
    }

    await handleGatewayProxyRequest(req, res, targetUrlRaw);
  });

  // Catch unrewritten root-relative requests originating from a /gw/ iframe (e.g., /cdn-cgi/, /404, dynamic import())
  app.use(rawBodyMiddleware, async (req, res, next) => {
    if (isInternalLuxPath(req.path)) {
      next();
      return;
    }

    const referer = req.get('referer') || '';
    const refMatch = referer.match(/\/gw\/(https?)\/([^/?#]+)/i);
    if (!refMatch) {
      next();
      return;
    }

    const scheme = refMatch[1].toLowerCase();
    const host = refMatch[2];
    const dest = (req.get('sec-fetch-dest') || '').toLowerCase();
    const accept = (req.get('accept') || '').toLowerCase();

    if (
      req.method === 'GET' &&
      (dest === 'iframe' || dest === 'document' || accept.includes('text/html'))
    ) {
      res.redirect(307, `/gw/${scheme}/${host}${req.originalUrl}`);
      return;
    }

    const targetUrl = `${scheme}://${host}${req.originalUrl}`;
    await handleGatewayProxyRequest(req, res, targetUrl);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lux Unblocker server listening on http://0.0.0.0:${PORT}`);
  });

  // WebSocket reverse tunnel for Discord Gateway and real-time sites (/api/ws?url=wss://...)
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', async (req, socket, head) => {
    try {
      const parsedReqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
      if (parsedReqUrl.pathname !== '/api/ws') {
        socket.destroy();
        return;
      }

      const rawWsTarget = parsedReqUrl.searchParams.get('url')?.trim() || '';
      if (!/^wss?:\/\//i.test(rawWsTarget)) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }

      const httpEquivalent = rawWsTarget.replace(/^ws/i, 'http');
      const safeTarget = await assertSafeExternalUrl(httpEquivalent);

      const rawOriginParam = parsedReqUrl.searchParams.get('origin')?.trim() || '';
      let upstreamOrigin = safeTarget.origin;
      if (rawOriginParam) {
        try {
          const parsedOrigin = new URL(rawOriginParam);
          if (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') {
            upstreamOrigin = parsedOrigin.origin;
          }
        } catch {
          // keep safeTarget.origin
        }
      }

      const protocolHeader = req.headers['sec-websocket-protocol'];
      const subprotocols =
        typeof protocolHeader === 'string' && protocolHeader.trim()
          ? protocolHeader.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined;

      const upstreamWs = new WebSocket(rawWsTarget, subprotocols, {
        headers: {
          Origin: upstreamOrigin,
          'User-Agent': BROWSER_USER_AGENT,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        handshakeTimeout: 12000,
      });

      let upgraded = false;
      let clientSocket: WebSocket | null = null;
      const pendingUpstreamFrames: Array<{ data: WebSocket.RawData; isBinary: boolean }> = [];

      upstreamWs.on('message', (data, isBinary) => {
        if (clientSocket && clientSocket.readyState === WebSocket.OPEN) {
          clientSocket.send(data, { binary: isBinary });
        } else if (pendingUpstreamFrames.length < 128) {
          pendingUpstreamFrames.push({ data, isBinary });
        }
      });

      upstreamWs.once('open', () => {
        upgraded = true;
        wss.handleUpgrade(req, socket, head, (clientWs) => {
          clientSocket = clientWs;

          while (pendingUpstreamFrames.length > 0 && clientWs.readyState === WebSocket.OPEN) {
            const frame = pendingUpstreamFrames.shift();
            if (frame) {
              clientWs.send(frame.data, { binary: frame.isBinary });
            }
          }

          clientWs.on('message', (data, isBinary) => {
            if (upstreamWs.readyState === WebSocket.OPEN) {
              upstreamWs.send(data, { binary: isBinary });
            }
          });

          clientWs.on('close', (code, reason) => {
            if (
              upstreamWs.readyState === WebSocket.OPEN ||
              upstreamWs.readyState === WebSocket.CONNECTING
            ) {
              upstreamWs.close(sanitizeWsCloseCode(code), reason.toString());
            }
          });

          upstreamWs.on('close', (code, reason) => {
            if (
              clientWs.readyState === WebSocket.OPEN ||
              clientWs.readyState === WebSocket.CONNECTING
            ) {
              clientWs.close(sanitizeWsCloseCode(code), reason.toString());
            }
          });

          clientWs.on('error', () => {
            upstreamWs.terminate();
          });

          upstreamWs.on('error', () => {
            clientWs.terminate();
          });
        });
      });

      upstreamWs.once('unexpected-response', () => {
        if (!upgraded && !socket.destroyed) {
          socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
          socket.destroy();
        }
      });

      upstreamWs.once('error', () => {
        if (!upgraded && !socket.destroyed) {
          socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
          socket.destroy();
        }
      });
    } catch {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
