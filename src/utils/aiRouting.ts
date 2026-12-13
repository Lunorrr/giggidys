export interface AiModelOption {
  id: string;
  label: string;
  provider: 'gemini' | 'groq';
}

export const LUX_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const LUX_GEMINI_REASONING_MODEL = 'gemini-4-hydrogen';

export const GROQ_SUPPORTED_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'qwen/qwen3-32b',
] as const;

export const AI_MODEL_CATALOG: AiModelOption[] = [
  { id: LUX_GEMINI_MODEL, label: 'Lux AI · Instant', provider: 'gemini' },
  { id: LUX_GEMINI_REASONING_MODEL, label: 'Lux AI · Gemini 4', provider: 'gemini' },
  { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', provider: 'groq' },
  { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Fast (Groq)', provider: 'groq' },
  { id: 'qwen/qwen3-32b', label: 'Qwen 3 32B (Groq)', provider: 'groq' },
];

export interface AiExecutionPlan {
  primaryProvider: 'gemini' | 'groq';
  primaryModel: string;
  fallbackGroqModel: string | null;
  fallbackToGemini: boolean;
}

export function getAvailableAiModels(hasGemini: boolean, hasGroq: boolean): AiModelOption[] {
  if (hasGemini && hasGroq) return AI_MODEL_CATALOG;
  if (hasGroq) return AI_MODEL_CATALOG.filter((m) => m.provider === 'groq');
  if (hasGemini) return AI_MODEL_CATALOG.filter((m) => m.provider === 'gemini');
  return AI_MODEL_CATALOG;
}

export function resolveAiExecutionPlan(
  requestedModel: string | undefined,
  hasGemini: boolean,
  hasGroq: boolean,
): AiExecutionPlan {
  const clean = (requestedModel || '').trim();
  const isGroqReq = (GROQ_SUPPORTED_MODELS as readonly string[]).includes(clean);
  const isGeminiReq = clean === LUX_GEMINI_MODEL || clean === LUX_GEMINI_REASONING_MODEL;
  const isDeprecatedScout = clean === 'meta-llama/llama-4-scout-17b-16e-instruct';

  if (isGeminiReq) {
    if (hasGemini) {
      return {
        primaryProvider: 'gemini',
        primaryModel: clean,
        fallbackGroqModel: hasGroq ? 'llama-3.3-70b-versatile' : null,
        fallbackToGemini: false,
      };
    }
    return {
      primaryProvider: 'groq',
      primaryModel: 'llama-3.3-70b-versatile',
      fallbackGroqModel: 'llama-3.1-8b-instant',
      fallbackToGemini: false,
    };
  }

  if ((isGroqReq || isDeprecatedScout) && hasGroq) {
    const groqModel = isDeprecatedScout ? 'llama-3.3-70b-versatile' : clean;
    return {
      primaryProvider: 'groq',
      primaryModel: groqModel,
      fallbackGroqModel: groqModel === 'llama-3.3-70b-versatile' ? 'llama-3.1-8b-instant' : 'llama-3.3-70b-versatile',
      fallbackToGemini: hasGemini,
    };
  }

  if (hasGemini) {
    return {
      primaryProvider: 'gemini',
      primaryModel: LUX_GEMINI_MODEL,
      fallbackGroqModel: hasGroq ? 'llama-3.3-70b-versatile' : null,
      fallbackToGemini: false,
    };
  }

  return {
    primaryProvider: 'groq',
    primaryModel: isGroqReq ? clean : 'llama-3.3-70b-versatile',
    fallbackGroqModel: 'llama-3.1-8b-instant',
    fallbackToGemini: false,
  };
}
