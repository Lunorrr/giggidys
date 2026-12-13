export type AmbientSoundscapeId = 'off' | 'rain' | 'brown' | 'drone' | 'focus';

export interface AmbientSoundPreset {
  id: AmbientSoundscapeId;
  label: string;
  detail: string;
}

export const AMBIENT_SOUND_PRESETS: AmbientSoundPreset[] = [
  { id: 'off', label: 'Off', detail: 'Silence active audio' },
  { id: 'rain', label: 'Soft Rain', detail: 'Filtered studio rainfall texture' },
  { id: 'brown', label: 'Brown Noise', detail: 'Warm low-frequency focus masking' },
  { id: 'drone', label: 'Obsidian Drone', detail: 'Subtle harmonic ambient pad' },
  { id: 'focus', label: 'Deep Focus', detail: 'Balanced pink noise + calm hum' },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopCurrentNodes: (() => void) | null = null;
  private currentPreset: AmbientSoundscapeId = 'off';
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(nextVol: number): void {
    this.volume = Math.max(0, Math.min(1, nextVol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public stop(): void {
    this.currentPreset = 'off';
    if (this.stopCurrentNodes) {
      this.stopCurrentNodes();
      this.stopCurrentNodes = null;
    }
  }

  public play(preset: AmbientSoundscapeId, volume = this.volume): void {
    this.setVolume(volume);
    if (preset === 'off') {
      this.stop();
      return;
    }
    if (this.currentPreset === preset && this.stopCurrentNodes) {
      return;
    }

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.currentPreset = preset;
    const cleanups: Array<() => void> = [];

    const createNoiseBuffer = (mode: 'brown' | 'pink') => {
      const length = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      if (mode === 'brown') {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.8;
        }
      } else {
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
        }
      }
      return buffer;
    };

    if (preset === 'brown' || preset === 'rain' || preset === 'focus') {
      const source = ctx.createBufferSource();
      source.buffer = createNoiseBuffer(preset === 'brown' ? 'brown' : 'pink');
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = preset === 'rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = preset === 'rain' ? 1150 : preset === 'brown' ? 380 : 620;
      filter.Q.value = preset === 'rain' ? 0.55 : 0.7;

      const nodeGain = ctx.createGain();
      nodeGain.gain.value = preset === 'brown' ? 0.85 : 0.65;

      source.connect(filter);
      filter.connect(nodeGain);
      nodeGain.connect(this.masterGain);
      source.start();

      cleanups.push(() => {
        try {
          source.stop();
          source.disconnect();
          filter.disconnect();
          nodeGain.disconnect();
        } catch {
          // ignore cleanup errors
        }
      });
    }

    if (preset === 'drone' || preset === 'focus') {
      const freqs = preset === 'drone' ? [110, 164.81, 220] : [130.81, 196];
      const droneGain = ctx.createGain();
      droneGain.gain.value = preset === 'drone' ? 0.16 : 0.07;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 420;

      droneGain.connect(lowpass);
      lowpass.connect(this.masterGain);

      const oscs = freqs.map((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        osc.connect(droneGain);
        osc.start();
        return osc;
      });

      cleanups.push(() => {
        for (const osc of oscs) {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // ignore
          }
        }
        try {
          droneGain.disconnect();
          lowpass.disconnect();
        } catch {
          // ignore
        }
      });
    }

    this.stopCurrentNodes = () => {
      for (const fn of cleanups) fn();
    };
  }
}

export const ambientAudio = new AmbientAudioEngine();

type CalcToken =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '^' }
  | { type: 'fn'; value: 'sqrt' }
  | { type: 'paren'; value: '(' | ')' };

export function evaluateCalculatorExpression(
  rawExpr: string,
): { ok: true; result: string } | { ok: false; error: string } {
  const input = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '')
    .trim();

  if (!input) {
    return { ok: false, error: 'Enter an expression' };
  }
  if (input.length > 120) {
    return { ok: false, error: 'Expression too long' };
  }

  const tokens: CalcToken[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/[0-9.]/.test(ch)) {
      let end = i;
      let dots = 0;
      while (end < input.length && /[0-9.]/.test(input[end])) {
        if (input[end] === '.') dots++;
        end++;
      }
      if (dots > 1) return { ok: false, error: 'Invalid decimal number' };
      const num = Number(input.slice(i, end));
      if (!Number.isFinite(num)) return { ok: false, error: 'Invalid number' };
      tokens.push({ type: 'num', value: num });
      i = end;
      continue;
    }

    if (input.slice(i, i + 4).toLowerCase() === 'sqrt') {
      tokens.push({ type: 'fn', value: 'sqrt' });
      i += 4;
      continue;
    }

    if (ch === 'p' && input[i + 1] === 'i') {
      tokens.push({ type: 'num', value: Math.PI });
      i += 2;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    return { ok: false, error: `Unsupported symbol "${ch}"` };
  }

  let pos = 0;

  const peek = (): CalcToken | undefined => tokens[pos];
  const consume = (): CalcToken | undefined => tokens[pos++];

  const parseExpression = (): number => {
    let val = parseTerm();
    while (true) {
      const tok = peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const rhs = parseTerm();
        val = tok.value === '+' ? val + rhs : val - rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (true) {
      const tok = peek();
      if (
        tok?.type === 'op' &&
        (tok.value === '*' || tok.value === '/' || tok.value === '%')
      ) {
        consume();
        const rhs = parsePower();
        if (tok.value === '*') val *= rhs;
        else if (tok.value === '/') {
          if (rhs === 0) throw new Error('Division by zero');
          val /= rhs;
        } else {
          if (rhs === 0) throw new Error('Modulo by zero');
          val %= rhs;
        }
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    const tok = peek();
    if (tok?.type === 'op' && (tok.value === '-' || tok.value === '+')) {
      consume();
      const val = parseUnary();
      return tok.value === '-' ? -val : val;
    }
    if (tok?.type === 'fn' && tok.value === 'sqrt') {
      consume();
      const val = parsePrimary();
      if (val < 0) throw new Error('Square root of negative number');
      return Math.sqrt(val);
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = consume();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') return tok.value;
    if (tok.type === 'paren' && tok.value === '(') {
      const inner = parseExpression();
      const closing = consume();
      if (closing?.type !== 'paren' || closing.value !== ')') {
        throw new Error('Missing closing parenthesis');
      }
      return inner;
    }
    throw new Error('Invalid syntax');
  };

  try {
    const raw = parseExpression();
    if (pos < tokens.length) {
      return { ok: false, error: 'Unexpected trailing syntax' };
    }
    if (!Number.isFinite(raw)) {
      return { ok: false, error: 'Result out of range' };
    }
    const rounded = Number(raw.toPrecision(12));
    return { ok: true, result: String(rounded) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}
