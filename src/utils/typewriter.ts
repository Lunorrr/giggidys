export interface TypewriterStepState {
  phraseIndex: number;
  charIndex: number;
  phase: 'typing' | 'pausing' | 'deleting';
}

export function buildHeroTypewriterPhrases(gamesCount: number): string[] {
  const formattedCount = Math.max(gamesCount, 898).toLocaleString();
  return [
    'Lux is still in beta — free & unblocked everywhere...',
    `Play GTA 3, Minecraft & ${formattedCount}+ games free...`,
    'Watch TikTok, boot real Win11 / Windows x86 VM, or run .exe...',
    'Search DuckDuckGo or enter any website URL...',
  ];
}

export function stepTypewriter(
  state: TypewriterStepState,
  phrases: string[],
): { nextState: TypewriterStepState; delayMs: number } {
  if (!phrases.length) {
    return {
      nextState: { phraseIndex: 0, charIndex: 0, phase: 'typing' },
      delayMs: 400,
    };
  }

  const idx = state.phraseIndex % phrases.length;
  const current = phrases[idx] || '';

  if (state.phase === 'typing') {
    if (state.charIndex < current.length) {
      const nextChar = state.charIndex + 1;
      const reachedEnd = nextChar >= current.length;
      return {
        nextState: {
          phraseIndex: idx,
          charIndex: nextChar,
          phase: reachedEnd ? 'pausing' : 'typing',
        },
        delayMs: reachedEnd ? 1500 : 40,
      };
    }
    return {
      nextState: { phraseIndex: idx, charIndex: current.length, phase: 'pausing' },
      delayMs: 1500,
    };
  }

  if (state.phase === 'pausing') {
    return {
      nextState: { phraseIndex: idx, charIndex: current.length, phase: 'deleting' },
      delayMs: 28,
    };
  }

  if (state.charIndex > 0) {
    const nextChar = state.charIndex - 1;
    const cleared = nextChar === 0;
    return {
      nextState: {
        phraseIndex: cleared ? (idx + 1) % phrases.length : idx,
        charIndex: nextChar,
        phase: cleared ? 'typing' : 'deleting',
      },
      delayMs: cleared ? 320 : 21,
    };
  }

  return {
    nextState: {
      phraseIndex: (idx + 1) % phrases.length,
      charIndex: 0,
      phase: 'typing',
    },
    delayMs: 320,
  };
}
