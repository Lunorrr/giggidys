import { type AiModelOption } from './aiRouting';
import { isBackendAvailable, markBackendUnavailable } from './runtimeEnv';

export interface ClientAiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const KILO_OPEN_GATEWAY_URL = 'https://api.kilo.ai/api/gateway/chat/completions';

export const STATIC_AI_MODELS: AiModelOption[] = [
  { id: 'nvidia/nemotron-3.5-lightning:free', label: 'Lux AI · Nemotron 3.5 Instant', provider: 'groq' },
  { id: 'nvidia/nemotron-3.5-super-vl:free', label: 'Lux AI · Nemotron 3.5 Pro', provider: 'gemini' },
  { id: 'kilo-auto/free', label: 'Lux AI · Auto Free Router', provider: 'groq' },
];

const LUX_SYSTEM_PROMPT =
  'You are Lux AI, a crisp, accurate, helpful assistant built into Lux Unblocker. Give clear, concise, practical answers. Use clean markdown formatting and fenced code blocks when sharing code.';

interface GradioEdgeNode {
  id: string;
  baseUrl: string;
  hasSystemParam: boolean;
}

const GRADIO_FALLBACK_NODES: GradioEdgeNode[] = [
  {
    id: 'huggingface-projects/llama-3.2-3b',
    baseUrl: 'https://huggingface-projects-llama-3-2-3b-instruct.hf.space/gradio_api/call/generate',
    hasSystemParam: false,
  },
  {
    id: 'huggingface-projects/llama-2-7b',
    baseUrl: 'https://huggingface-projects-llama-2-7b-chat.hf.space/gradio_api/call/generate',
    hasSystemParam: true,
  },
];

export function mapModelToStaticEdge(requestedId: string): string {
  const clean = requestedId.trim();
  if (clean === 'nvidia/nemotron-3.5-super-vl:free' || clean === 'gemini-4-hydrogen') {
    return 'nvidia/nemotron-3.5-super-vl:free';
  }
  if (clean === 'kilo-auto/free' || clean === 'llama-3.1-8b-instant') {
    return 'kilo-auto/free';
  }
  if (clean === 'nvidia/nemotron-3.5-lightning:free') {
    return clean;
  }
  return 'nvidia/nemotron-3.5-lightning:free';
}

export function buildConversationPrompt(
  messages: ClientAiMessage[],
  includeSystemInline: boolean,
): string {
  const recent = messages.slice(-10);
  const lines: string[] = [];
  if (includeSystemInline) {
    lines.push(`System instructions: ${LUX_SYSTEM_PROMPT}`);
  }
  if (recent.length > 1) {
    lines.push('Conversation context:');
    for (const msg of recent.slice(0, -1)) {
      const speaker = msg.role === 'user' ? 'User' : 'Assistant';
      lines.push(`${speaker}: ${msg.content.trim()}`);
    }
  }
  const latest = recent[recent.length - 1];
  if (latest) {
    lines.push(recent.length > 1 ? `User: ${latest.content.trim()}` : latest.content.trim());
  }
  return lines.join('\n\n').trim();
}

export function extractOpenAiReplyText(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as {
    choices?: Array<{
      message?: { content?: unknown; reasoning?: unknown };
      text?: unknown;
    }>;
  };
  const first = record.choices?.[0];
  if (!first) return null;
  const direct =
    typeof first.message?.content === 'string'
      ? first.message.content.trim()
      : typeof first.text === 'string'
        ? first.text.trim()
        : '';
  if (direct) return direct;
  const fallbackReasoning =
    typeof first.message?.reasoning === 'string' ? first.message.reasoning.trim() : '';
  return fallbackReasoning || null;
}

export function parseGradioSseReply(sseText: string): string | null {
  if (!sseText) return null;
  const lines = sseText.split(/\r?\n/);
  let currentEvent = '';
  let latestCandidate: string | null = null;
  let errorDetail: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('event:')) {
      currentEvent = line.slice(6).trim().toLowerCase();
      continue;
    }
    if (line.startsWith('data:')) {
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === 'null') continue;
      try {
        const parsed = JSON.parse(jsonStr) as unknown;
        if (currentEvent === 'error') {
          if (parsed && typeof parsed === 'object' && 'error' in parsed) {
            errorDetail = String((parsed as { error?: unknown }).error || 'Space error');
          }
          continue;
        }
        if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
          const text = parsed[0].trim();
          if (text) {
            latestCandidate = text;
          }
        }
      } catch {
        // ignore partial SSE chunks
      }
    }
  }

  if (latestCandidate) {
    return latestCandidate;
  }
  if (errorDetail) {
    throw new Error(errorDetail);
  }
  return null;
}

export async function fetchAiStatusDualMode(): Promise<{
  mode: 'server' | 'edge';
  configured: boolean;
  defaultModel: string;
  models: AiModelOption[];
}> {
  const backendUp = await isBackendAvailable();
  if (backendUp) {
    try {
      const res = await fetch('/api/ai/status');
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as {
          configured?: boolean;
          defaultModel?: string;
          models?: AiModelOption[];
        };
        if (data.configured && Array.isArray(data.models) && data.models.length > 0) {
          return {
            mode: 'server',
            configured: true,
            defaultModel: data.defaultModel || data.models[0].id,
            models: data.models,
          };
        }
      }
    } catch {
      markBackendUnavailable();
    }
  }

  return {
    mode: 'edge',
    configured: true,
    defaultModel: STATIC_AI_MODELS[0].id,
    models: STATIC_AI_MODELS,
  };
}

async function callKiloOpenGateway(
  modelId: string,
  messages: ClientAiMessage[],
  timeoutMs = 15000,
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(KILO_OPEN_GATEWAY_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: 'system', content: LUX_SYSTEM_PROMPT },
          ...messages.slice(-12),
        ],
        max_tokens: 1024,
        temperature: 0.65,
      }),
    });

    if (!res.ok) {
      throw new Error(`Edge gateway ${modelId} HTTP ${res.status}`);
    }

    const data = (await res.json()) as unknown;
    const reply = extractOpenAiReplyText(data);
    if (!reply) {
      throw new Error(`Edge gateway ${modelId} returned an empty reply`);
    }
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

async function callGradioSpaceNode(
  node: GradioEdgeNode,
  messages: ClientAiMessage[],
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 14000);

  try {
    const promptText = buildConversationPrompt(messages, !node.hasSystemParam);
    const dataPayload = node.hasSystemParam
      ? [promptText, LUX_SYSTEM_PROMPT, 768, 0.6, 0.9, 50, 1.1]
      : [promptText, 768, 0.65, 0.9, 50, 1.1];

    const postRes = await fetch(node.baseUrl, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: dataPayload }),
    });

    if (!postRes.ok) {
      throw new Error(`Edge node ${node.id} HTTP ${postRes.status}`);
    }

    const postJson = (await postRes.json()) as { event_id?: string };
    if (!postJson?.event_id) {
      throw new Error(`Edge node ${node.id} did not return an event_id`);
    }

    const streamRes = await fetch(`${node.baseUrl}/${encodeURIComponent(postJson.event_id)}`, {
      signal: ctrl.signal,
    });

    if (!streamRes.ok) {
      throw new Error(`Edge stream ${node.id} HTTP ${streamRes.status}`);
    }

    const sseText = await streamRes.text();
    const reply = parseGradioSseReply(sseText);
    if (!reply) {
      throw new Error(`Edge node ${node.id} returned an empty reply`);
    }
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

async function callStaticEdgeAi(
  modelId: string,
  messages: ClientAiMessage[],
): Promise<{ ok: true; reply: string; model: string } | { ok: false; error: string }> {
  const preferredId = mapModelToStaticEdge(modelId);
  const kiloCandidates = [
    preferredId,
    ...STATIC_AI_MODELS.map((m) => m.id).filter((id) => id !== preferredId),
  ];

  let lastError = 'Edge AI endpoints are temporarily busy.';
  for (const kiloModel of kiloCandidates) {
    try {
      const reply = await callKiloOpenGateway(kiloModel, messages);
      return {
        ok: true,
        reply,
        model: kiloModel,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unable to reach edge gateway';
    }
  }

  for (const node of GRADIO_FALLBACK_NODES) {
    try {
      const reply = await callGradioSpaceNode(node, messages);
      return {
        ok: true,
        reply,
        model: node.id,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unable to reach fallback AI';
    }
  }

  return { ok: false, error: lastError };
}

export async function sendAiPromptDualMode(
  model: string,
  messages: ClientAiMessage[],
  preferServer: boolean,
): Promise<{ ok: true; reply: string; model: string } | { ok: false; error: string }> {
  if (preferServer && (await isBackendAvailable())) {
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as {
          ok?: boolean;
          reply?: string;
          model?: string;
          error?: string;
        };
        if (data?.ok && data.reply) {
          return { ok: true, reply: data.reply, model: data.model || model };
        }
      } else if (res.status === 404 || res.status === 405) {
        markBackendUnavailable();
      }
    } catch {
      markBackendUnavailable();
    }
  }

  return callStaticEdgeAi(model, messages);
}
