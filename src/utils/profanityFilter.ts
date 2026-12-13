/**
 * Real-time profanity, slur, and inappropriate content censorship utility
 * for Lux Unblocker Chatroom & Direct Messages.
 */

const BLOCKED_EXACT_TERMS = [
  'fuck',
  'fucker',
  'fuckers',
  'fucking',
  'fucked',
  'fucks',
  'motherfucker',
  'motherfucking',
  'shit',
  'shitting',
  'shitty',
  'bullshit',
  'bitch',
  'bitches',
  'bitching',
  'asshole',
  'assholes',
  'dumbass',
  'jackass',
  'bastard',
  'dick',
  'dicks',
  'dickhead',
  'cock',
  'cocks',
  'pussy',
  'cunt',
  'cunts',
  'whore',
  'whores',
  'slut',
  'sluts',
  'skank',
  'retard',
  'retarded',
  'retards',
  'fag',
  'fags',
  'faggot',
  'faggots',
  'dyke',
  'nigger',
  'niggers',
  'nigga',
  'niggas',
  'chink',
  'spic',
  'kike',
  'wetback',
  'tranny',
  'kys',
  'porn',
  'pornhub',
  'hentai',
  'xvideos',
  'xnxx',
  'cum',
  'cumming',
  'jizz',
  'blowjob',
  'handjob',
  'dildo',
  'vagina',
  'penis',
  'boobs',
  'titties',
  'tits',
  'wank',
  'wanker',
  'twat',
  'prick',
  'stfu',
  'gtfo',
  'lmfao',
];

const BLOCKED_STEM_PATTERN =
  /(?:f+[u\*@_]+c+k+|s+h+[i1!\*]+t+|b+[i1!\*]+t+c+h+|n+[i1!]+g+g+[ae3r]+|f+[a@4]+g+g*[o0]*t*|r+[e3]+t+[a@4]+r+d+|c+u+n+t+|p+u+s+s+y+|w+h+[o0]+r+[e3]+|a+s+s+h+[o0]+l+[e3]+)/i;

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '*': '',
  '.': '',
  '_': '',
  '-': '',
};

const EXACT_SET = new Set(BLOCKED_EXACT_TERMS);

function normalizeToken(token: string): string {
  const lower = token.toLowerCase();
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    out += ch in LEET_MAP ? LEET_MAP[ch] : ch;
  }
  return out.replace(/(.)\1{2,}/g, '$1$1');
}

export function maskWord(word: string): string {
  if (word.length <= 2) return '*'.repeat(word.length);
  return `${word[0]}${'*'.repeat(Math.max(2, word.length - 1))}`;
}

export function isProfaneToken(rawToken: string): boolean {
  const stripped = rawToken.replace(/^[^a-zA-Z0-9@!$*]+|[^a-zA-Z0-9@!$*]+$/g, '');
  if (!stripped) return false;

  const plainLower = stripped.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (EXACT_SET.has(plainLower)) return true;

  const normalized = normalizeToken(stripped);
  if (EXACT_SET.has(normalized)) return true;

  if (BLOCKED_STEM_PATTERN.test(stripped) || BLOCKED_STEM_PATTERN.test(normalized)) {
    return true;
  }

  return false;
}

/**
 * Replaces profane words, slurs, and common leet-speak variants with masked stars
 * while leaving punctuation, spacing, URLs, and normal words intact.
 */
export function censorText(input: string): string {
  if (!input) return '';
  return input.replace(/[^\s]+/g, (segment) => {
    if (/^https?:\/\//i.test(segment)) return segment;
    if (isProfaneToken(segment)) {
      const match = segment.match(/^([^a-zA-Z0-9@!$*]*)([a-zA-Z0-9@!$*._-]+)([^a-zA-Z0-9@!$*]*)$/);
      if (match) {
        return `${match[1]}${maskWord(match[2])}${match[3]}`;
      }
      return maskWord(segment);
    }
    return segment;
  });
}

export function censorHandle(handle: string): string {
  const censored = censorText(handle.trim());
  return censored.slice(0, 24) || 'Member';
}

export function containsProfanity(input: string): boolean {
  return censorText(input) !== input;
}
