import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  Copy,
  EyeOff,
  FileText,
  Headphones,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  AMBIENT_SOUND_PRESETS,
  evaluateCalculatorExpression,
  type AmbientSoundscapeId,
} from '../utils/ambientAudio';
import { TAB_CLOAK_META, type TabCloakPreset } from '../utils/portalLogic';

interface ToolsModalProps {
  open: boolean;
  soundscape: AmbientSoundscapeId;
  volume: number;
  tabCloak: TabCloakPreset;
  onChangeSoundscape: (next: AmbientSoundscapeId) => void;
  onChangeVolume: (next: number) => void;
  onChangeTabCloak: (next: TabCloakPreset) => void;
  onClose: () => void;
}

type ToolTab = 'audio' | 'notes' | 'calc' | 'cloak';

const SCRATCHPAD_KEY = 'lux_scratchpad_v1';

const CALC_KEYS = [
  '7', '8', '9', '/',
  '4', '5', '6', '*',
  '1', '2', '3', '-',
  '0', '.', '(', ')',
  'sqrt(', '^', '%', '+',
];

export function ToolsModal({
  open,
  soundscape,
  volume,
  tabCloak,
  onChangeSoundscape,
  onChangeVolume,
  onChangeTabCloak,
  onClose,
}: ToolsModalProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>('audio');
  const [notes, setNotes] = useState<string>(() => {
    try {
      return localStorage.getItem(SCRATCHPAD_KEY) || '';
    } catch {
      return '';
    }
  });
  const [copiedNotes, setCopiedNotes] = useState(false);

  const [expr, setExpr] = useState('');
  const [calcOutput, setCalcOutput] = useState<{
    result: string;
    error: string | null;
  }>({ result: '', error: null });

  useEffect(() => {
    try {
      localStorage.setItem(SCRATCHPAD_KEY, notes);
    } catch {
      // ignore
    }
  }, [notes]);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleEvaluateCalc = (e?: React.FormEvent) => {
    e?.preventDefault();
    const res = evaluateCalculatorExpression(expr);
    if (res.ok) {
      setCalcOutput({ result: res.result, error: null });
    } else {
      setCalcOutput({ result: '', error: res.error });
    }
  };

  const handleCopyNotes = async () => {
    try {
      await navigator.clipboard.writeText(notes);
      setCopiedNotes(true);
      window.setTimeout(() => setCopiedNotes(false), 1400);
    } catch {
      // ignore
    }
  };

  const tabs: Array<{ id: ToolTab; label: string; icon: React.ReactNode }> = [
    { id: 'audio', label: 'Focus Audio', icon: <Headphones className="w-3.5 h-3.5" /> },
    { id: 'notes', label: 'Scratchpad', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'calc', label: 'Calculator', icon: <Calculator className="w-3.5 h-3.5" /> },
    { id: 'cloak', label: 'Tab Cloak', icon: <EyeOff className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lux Focus Studio and Tools"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/78 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lux-card w-full max-w-[540px] rounded-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] bg-white/[0.03] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F7FF]">
              Focus Studio &amp; Utilities
            </h2>
            <p className="text-[11px] text-[#938eb0]">
              Built-in ambient audio, private notes, calculator, and instant stealth cloaking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tools modal"
            className="lux-btn-ghost w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tool Tabs */}
        <div
          role="tablist"
          aria-label="Studio tools"
          className="px-4 pt-3 border-b border-white/[0.07] bg-white/[0.015] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-t-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#f8faff] border-[var(--lux-accent)] bg-white/[0.04]'
                    : 'text-[#8e88ac] border-transparent hover:text-[#f8faff]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4">
          {activeTab === 'audio' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AMBIENT_SOUND_PRESETS.map((preset) => {
                  const active = soundscape === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeSoundscape(preset.id)}
                      className={`rounded-xl p-3 text-left border transition-all cursor-pointer ${
                        active
                          ? 'bg-white/[0.11] border-white/30 shadow-[0_0_20px_-8px_var(--lux-glow)]'
                          : 'bg-white/[0.035] border-white/[0.08] hover:bg-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f8faff]">
                          {preset.label}
                        </span>
                        {active && <Check className="w-3.5 h-3.5 lux-accent-text" />}
                      </div>
                      <p className="text-[11px] text-[#938eb0] mt-0.5">{preset.detail}</p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl px-4 py-3 bg-white/[0.035] border border-white/[0.08] flex items-center gap-3">
                <Volume2 className="w-4 h-4 text-[#b4add1] shrink-0" />
                <label htmlFor="ambient-volume-slider" className="text-xs text-[#b4add1] shrink-0">
                  Volume
                </label>
                <input
                  id="ambient-volume-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(volume * 100)}
                  onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                  className="flex-1 accent-[var(--lux-accent)] cursor-pointer"
                />
                <span className="font-mono-tabular text-xs text-[#f8faff] w-9 text-right">
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </>
          )}

          {activeTab === 'notes' && (
            <div className="flex flex-col gap-3">
              <textarea
                aria-label="Private scratchpad notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={8}
                placeholder="Jot down study notes, game passwords, links, or quick thoughts — auto-saved locally in your browser..."
                className="w-full rounded-xl p-3.5 bg-black/50 border border-white/[0.09] text-xs sm:text-sm text-[#f8faff] placeholder:text-[#827ca0] focus:outline-none focus:border-purple-400/45 resize-y"
              />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono-tabular text-[#787882]">
                  {notes.length.toLocaleString()} chars · saved locally
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNotes('')}
                    disabled={!notes}
                    className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyNotes()}
                    disabled={!notes}
                    className="lux-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    {copiedNotes ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedNotes ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'calc' && (
            <form onSubmit={handleEvaluateCalc} className="flex flex-col gap-3">
              <div className="rounded-xl p-3.5 bg-white/[0.04] border border-white/[0.09] flex flex-col gap-1.5">
                <label htmlFor="lux-calc-input" className="sr-only">
                  Math expression
                </label>
                <input
                  id="lux-calc-input"
                  type="text"
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  placeholder="e.g. (24 * 12) + sqrt(144)"
                  className="w-full bg-transparent text-sm font-mono-tabular text-[#F5F3EF] placeholder:text-[#787882] focus:outline-none"
                />
                <div className="min-h-6 flex items-center justify-between">
                  {calcOutput.error ? (
                    <span className="text-xs text-red-400">{calcOutput.error}</span>
                  ) : calcOutput.result ? (
                    <span
                      data-testid="calc-result"
                      className="text-lg font-semibold font-mono-tabular lux-accent-text"
                    >
                      = {calcOutput.result}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#787882]">
                      Supports +, -, *, /, ^, %, sqrt(), pi
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {CALC_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setExpr((prev) => `${prev}${key}`)}
                    className="lux-btn-ghost rounded-lg py-2 text-xs font-mono-tabular font-medium cursor-pointer"
                  >
                    {key}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setExpr('');
                    setCalcOutput({ result: '', error: null });
                  }}
                  className="lux-btn-ghost rounded-xl py-2 text-xs font-medium cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setExpr((prev) => prev.slice(0, -1))}
                  className="lux-btn-ghost rounded-xl py-2 text-xs font-medium cursor-pointer"
                >
                  Backspace
                </button>
                <button
                  type="submit"
                  className="lux-btn-primary rounded-xl py-2 text-xs font-semibold cursor-pointer"
                >
                  Evaluate (=)
                </button>
              </div>
            </form>
          )}

          {activeTab === 'cloak' && (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-[#A1A1AA]">
                Disguise this browser tab&apos;s title and favicon instantaneously across any view.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(TAB_CLOAK_META) as TabCloakPreset[]).map((key) => {
                  const meta = TAB_CLOAK_META[key];
                  const active = tabCloak === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeTabCloak(key)}
                      className={`rounded-xl px-3.5 py-2.5 text-left border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-white/[0.11] border-white/30'
                          : 'bg-white/[0.035] border-white/[0.08] hover:bg-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-semibold text-[#F5F3EF] truncate">
                          {meta.label}
                        </span>
                        <span className="block text-[10.5px] text-[#787882] truncate">
                          {meta.title}
                        </span>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 lux-accent-text shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
