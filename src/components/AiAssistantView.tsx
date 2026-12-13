import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Bot,
  Bug,
  Check,
  ChevronDown,
  Code2,
  Compass,
  Copy,
  Film,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  AI_MODEL_CATALOG,
  LUX_GEMINI_MODEL,
  type AiModelOption,
} from '../utils/aiRouting';
import {
  fetchAiStatusDualMode,
  sendAiPromptDualMode,
} from '../utils/clientAiEngine';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
}

const STARTER_PROMPTS = [
  {
    category: 'Portal Guide',
    prompt: 'What can I do on Lux Unblocker right now?',
    icon: Compass,
  },
  {
    category: 'Debugging',
    prompt: 'Debug why an async fetch drops cookies across origins',
    icon: Bug,
  },
  {
    category: 'Cinema Picks',
    prompt: 'Recommend modern sci-fi and action films to watch free',
    icon: Film,
  },
  {
    category: 'TypeScript',
    prompt: 'Write a clean TypeScript debounce hook',
    icon: Code2,
  },
] as const;

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-white/[0.1] bg-[#05050a]/90 backdrop-blur-md">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/[0.045] border-b border-white/[0.08] text-[11px] font-mono-tabular text-[#b8b1d6]">
        <span>{lang || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs font-mono-tabular text-[#E4E2DD] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono-tabular text-[12px] text-[var(--lux-accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function FormattedAiContent({ content }: { content: string }) {
  const parts = content.split(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g);
  const blocks: React.ReactNode[] = [];

  for (let i = 0; i < parts.length; i += 3) {
    const plain = parts[i];
    if (plain) {
      const lines = plain.split('\n');
      blocks.push(
        <div key={`p-${i}`} className="flex flex-col gap-1.5">
          {lines.map((line, lIdx) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={lIdx} className="h-1" />;
            if (trimmed.startsWith('### ')) {
              return (
                <h4 key={lIdx} className="text-sm font-semibold text-white mt-1">
                  {renderInlineSegments(trimmed.slice(4))}
                </h4>
              );
            }
            if (trimmed.startsWith('## ')) {
              return (
                <h3 key={lIdx} className="text-[15px] font-bold text-white mt-1.5">
                  {renderInlineSegments(trimmed.slice(3))}
                </h3>
              );
            }
            if (/^[-*]\s+/.test(trimmed)) {
              return (
                <div key={lIdx} className="flex items-start gap-2 pl-1">
                  <span aria-hidden="true" className="text-[var(--lux-accent)] mt-0.5">
                    •
                  </span>
                  <span className="flex-1">{renderInlineSegments(trimmed.replace(/^[-*]\s+/, ''))}</span>
                </div>
              );
            }
            return <p key={lIdx}>{renderInlineSegments(line)}</p>;
          })}
        </div>,
      );
    }
    if (i + 2 < parts.length) {
      const lang = parts[i + 1] || 'text';
      const code = parts[i + 2].replace(/\n$/, '');
      blocks.push(<CodeBlock key={`c-${i}`} lang={lang} code={code} />);
    }
  }

  return <div className="text-sm leading-relaxed text-[#E4E4E7] break-words">{blocks}</div>;
}

export function AiAssistantView() {
  const [models, setModels] = useState<AiModelOption[]>(AI_MODEL_CATALOG);
  const [model, setModel] = useState(LUX_GEMINI_MODEL);
  const [preferServer, setPreferServer] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (ev: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(ev.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAiStatusDualMode().then((status) => {
      if (!active) return;
      setPreferServer(status.mode === 'server');
      setModels(status.models);
      setModel((cur) =>
        status.models.some((m) => m.id === cur) ? cur : status.defaultModel,
      );
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, busy]);

  const executePrompt = async (nextTurns: ChatTurn[]) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await sendAiPromptDualMode(
        model,
        nextTurns.map((t) => ({ role: t.role, content: t.content })),
        preferServer,
      );
      if (!result.ok) {
        setErrorMsg(result.error || 'Unable to generate a response right now.');
        return;
      }
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: result.reply,
          model: result.model,
        },
      ]);
    } catch {
      setErrorMsg('Unable to reach the AI endpoint right now.');
    } finally {
      setBusy(false);
    }
  };

  const sendPrompt = async (rawPrompt: string) => {
    const clean = rawPrompt.trim();
    if (!clean || busy) return;
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput('');
    await executePrompt(nextTurns);
  };

  const handleRegenerate = async () => {
    if (busy || turns.length === 0) return;
    const lastUserIdx = [...turns].reverse().findIndex((t) => t.role === 'user');
    if (lastUserIdx === -1) return;
    const cutoff = turns.length - lastUserIdx;
    const trimmedTurns = turns.slice(0, cutoff);
    setTurns(trimmedTurns);
    await executePrompt(trimmedTurns);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const handleCopy = async (turn: ChatTurn) => {
    try {
      await navigator.clipboard.writeText(turn.content);
      setCopiedId(turn.id);
      setTimeout(() => setCopiedId((cur) => (cur === turn.id ? null : cur)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      aria-label="Lux AI Workspace"
      className="lux-enter flex-1 w-full max-w-[960px] mx-auto px-5 md:px-8 py-6 flex flex-col gap-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-[var(--lux-accent)]">
            <Bot className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#F4F4F6] flex items-center gap-2.5">
              <span>Lux AI</span>
              <span className="font-mono-tabular text-[11px] font-medium px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.09] text-[var(--lux-accent)]">
                {preferServer ? 'Gateway Edge' : 'Static CORS Edge'}
              </span>
            </h2>
            <p className="text-xs text-[#787882] mt-0.5">
              Zero-key reasoning, debugging, and media picks — works everywhere.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div ref={modelMenuRef} className="relative">
            <button
              type="button"
              aria-label="Select AI Model"
              aria-expanded={modelMenuOpen}
              aria-haspopup="menu"
              onClick={() => setModelMenuOpen((v) => !v)}
              className="lux-btn-ghost inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <span className="truncate max-w-[180px]">
                {models.find((m) => m.id === model)?.label ?? model}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-75" />
            </button>

            {modelMenuOpen && (
              <div
                role="menu"
                aria-label="AI Models"
                className="lux-command-dropdown absolute right-0 top-[calc(100%+6px)] z-40 w-56 rounded-xl p-1 flex flex-col gap-0.5"
              >
                {models.map((opt) => {
                  const active = model === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        setModel(opt.id);
                        setModelMenuOpen(false);
                      }}
                      className={`w-full rounded-lg px-2.5 py-2 text-left text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-purple-500/20 text-white font-semibold'
                          : 'text-[#b4add1] hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setErrorMsg(null);
              }}
              className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Workspace Card */}
      <div className="lux-card rounded-2xl flex flex-col flex-1 min-h-[520px] max-h-[74vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {turns.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 py-10">
              <div className="max-w-md">
                <h3 className="text-lg font-semibold text-[#F4F4F6]">
                  Ask anything
                </h3>
                <p className="text-xs text-[#8E8B84] mt-1.5 leading-relaxed">
                  Code debugging, homework explanations, creative writing, or curated film and music picks.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
                {STARTER_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => void sendPrompt(item.prompt)}
                      className="group lux-surface-interactive rounded-xl px-4 py-3.5 text-left flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.1] flex items-center justify-center text-[var(--lux-accent)] shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10.5px] font-mono-tabular uppercase tracking-wider text-[#8E8B84] mb-0.5">
                            {item.category}
                          </span>
                          <span className="block text-xs text-[#D6D2C9] group-hover:text-white leading-snug transition-colors">
                            {item.prompt}
                          </span>
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#787882] group-hover:text-[var(--lux-accent)] shrink-0 mt-0.5 transition-colors" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            turns.map((turn, idx) => {
              const isLastAssistant =
                turn.role === 'assistant' && idx === turns.length - 1;
              return (
                <div
                  key={turn.id}
                  className={`flex flex-col gap-1.5 ${
                    turn.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                      turn.role === 'user'
                        ? 'bg-white/[0.12] border border-white/[0.18] text-sm text-[#F5F8FF] whitespace-pre-wrap break-words shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                        : 'bg-white/[0.04] border border-white/[0.08] backdrop-blur-xl'
                    }`}
                  >
                    {turn.role === 'user' ? (
                      turn.content
                    ) : (
                      <FormattedAiContent content={turn.content} />
                    )}
                  </div>

                  {turn.role === 'assistant' && (
                    <div className="flex items-center gap-3 px-1 text-[11px] text-[#787882]">
                      {turn.model && (
                        <span className="font-mono-tabular">{turn.model}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopy(turn)}
                        className="inline-flex items-center gap-1 hover:text-[#F4F4F6] transition-colors cursor-pointer"
                      >
                        {copiedId === turn.id ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      {isLastAssistant && !busy && (
                        <button
                          type="button"
                          onClick={() => void handleRegenerate()}
                          className="inline-flex items-center gap-1 hover:text-[#F4F4F6] transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {busy && (
            <div className="flex items-start">
              <div className="rounded-2xl px-4 py-3 bg-white/[0.045] border border-white/[0.09] text-xs font-mono-tabular text-[#B6C6E2] flex items-center gap-2.5">
                <span className="inline-flex items-end gap-[2.5px] h-3.5" aria-hidden="true">
                  <span className="w-[2.5px] h-2.5 bg-[var(--lux-accent)] rounded-sm lux-eq-bar" />
                  <span
                    className="w-[2.5px] h-3.5 bg-[var(--lux-accent)] rounded-sm lux-eq-bar"
                    style={{ animationDelay: '0.16s' }}
                  />
                  <span
                    className="w-[2.5px] h-2 bg-[var(--lux-accent)] rounded-sm lux-eq-bar"
                    style={{ animationDelay: '0.32s' }}
                  />
                </span>
                <span>Generating response...</span>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-white/[0.08] bg-white/[0.025] flex flex-col gap-2"
        >
          {errorMsg && (
            <p role="alert" className="text-xs text-red-400 px-1">
              {errorMsg}
            </p>
          )}

          <div className="flex items-end gap-2">
            <label htmlFor="ai-prompt-input" className="sr-only">
              Message Lux AI
            </label>
            <textarea
              id="ai-prompt-input"
              rows={1}
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Lux AI... (Enter to send, Shift+Enter for newline)"
              className="flex-1 resize-none rounded-xl px-3.5 py-2.5 bg-black/50 border border-white/[0.09] text-sm text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none focus:border-purple-400/40 max-h-36"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send prompt"
              className="lux-btn-primary w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
