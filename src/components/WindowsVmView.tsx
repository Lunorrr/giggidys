import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  ExternalLink,
  FileCode2,
  Gamepad2,
  HardDrive,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
} from 'lucide-react';
import type { CatalogGame } from '../utils/gamesCatalog';
import {
  CLOUD_GPU_TARGETS,
  VM_RUNTIMES,
  getVmRuntimeById,
  inspectPeHeader,
  resolveVmIframeSrc,
  type PeInspectionResult,
  type VmRuntimeId,
} from '../utils/vmRuntimes';

interface WindowsVmViewProps {
  gta3Game: CatalogGame | null;
  onPlayGta3: () => void;
  onOpenExternalUrl: (url: string, title: string) => void;
  onBackHome: () => void;
}

export function WindowsVmView({
  gta3Game,
  onPlayGta3,
  onOpenExternalUrl,
  onBackHome,
}: WindowsVmViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [activeRuntimeId, setActiveRuntimeId] = useState<VmRuntimeId>('win2000');
  const [bootGeneration, setBootGeneration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [peResult, setPeResult] = useState<PeInspectionResult | null>(null);

  const activeRuntime = useMemo(
    () => getVmRuntimeById(activeRuntimeId),
    [activeRuntimeId],
  );

  const iframeSrc = useMemo(
    () => resolveVmIframeSrc(activeRuntime),
    [activeRuntime],
  );

  const handleSelectRuntime = (id: VmRuntimeId) => {
    if (id === activeRuntimeId) return;
    setActiveRuntimeId(id);
    setBootGeneration((n) => n + 1);
  };

  const handleReboot = () => {
    setBootGeneration((n) => n + 1);
  };

  const handleToggleFullscreen = async () => {
    const el = viewportRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleInspectExe = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.slice(0, 512).arrayBuffer();
      const parsed = inspectPeHeader(new Uint8Array(buffer), file.name, file.size);
      setPeResult(parsed);
      if (parsed.recommendedRuntime === 'exe-runner' && activeRuntimeId !== 'exe-runner') {
        handleSelectRuntime('exe-runner');
      }
    } catch {
      setPeResult(null);
    }
  };

  return (
    <section
      aria-label="Real Windows Virtual Machines and EXE Execution"
      className="lux-enter flex-1 w-full max-w-[1380px] mx-auto px-4 md:px-8 py-5 flex flex-col gap-4"
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F4F4F6] truncate">
              Windows VM &amp; .EXE Runtime
            </h1>
            <p className="text-xs text-[#8E8E99] truncate">
              Real x86 WebAssembly virtual machines and Win32 Wine execution — no simulated mockups
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap">
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Check .EXE Arch</span>
            <input
              type="file"
              accept=".exe,.dll,.bin,.iso,.img"
              onChange={handleInspectExe}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={handleReboot}
            className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reboot VM</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="lux-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* PE Header Inspection Notice (only shown after user chooses a local .exe) */}
      {peResult && (
        <div className="lux-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <HardDrive className="w-4 h-4 text-[var(--lux-accent)] shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#F4F4F6] truncate">
                  {peResult.fileName}
                </span>
                <span aria-hidden="true" className="text-[#52525B]">·</span>
                <span className="font-mono-tabular text-[#A1A1AA]">
                  {peResult.archLabel}
                </span>
                <span aria-hidden="true" className="text-[#52525B]">·</span>
                <span className="font-mono-tabular text-[#787882]">
                  {peResult.sizeLabel}
                </span>
              </div>
              <p className="text-xs text-[#9A9AA6] mt-0.5">
                {peResult.compatibilityNote}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {peResult.recommendedRuntime === 'cloud-gpu' ? (
              <button
                type="button"
                onClick={() =>
                  onOpenExternalUrl('https://www.easyfun.gg/games/roblox.html', 'Roblox Cloud GPU')
                }
                className="lux-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Cloud GPU</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSelectRuntime('exe-runner')}
                className="lux-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <span>Open Win32 .EXE Loader</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPeResult(null)}
              className="lux-btn-ghost rounded-lg px-2.5 py-1.5 text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Segmented Real Runtime Selector */}
      <div
        role="tablist"
        aria-label="Select virtual machine or EXE runtime"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
      >
        {VM_RUNTIMES.map((rt) => {
          const active = rt.id === activeRuntimeId;
          return (
            <button
              key={rt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectRuntime(rt.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active ? 'lux-btn-primary font-semibold' : 'lux-btn-ghost text-[#A1A1AA]'
              }`}
            >
              {rt.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Main Live Hardware / Wine Viewport */}
      <div
        ref={viewportRef}
        className="lux-card rounded-2xl overflow-hidden flex flex-col"
      >
        {/* Minimal Hardware Console Bar */}
        <div className="px-4 py-2.5 border-b border-white/[0.08] bg-white/[0.03] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 text-xs">
            <Cpu className="w-3.5 h-3.5 text-[var(--lux-accent)] shrink-0" />
            <span className="font-semibold text-[#F4F4F6] whitespace-nowrap">
              {activeRuntime.label}
            </span>
            <span aria-hidden="true" className="text-[#52525B]">·</span>
            <span className="font-mono-tabular text-[11px] text-[#8E8E99] truncate">
              {activeRuntime.engineLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenExternalUrl(activeRuntime.targetUrl, activeRuntime.label)}
              className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open in Proxy Tab</span>
            </button>
          </div>
        </div>

        {/* Embedded Live x86 VM or BoxedWine WASM .EXE Runner */}
        <div className="relative w-full h-[640px] sm:h-[700px] bg-black">
          <iframe
            key={`${activeRuntime.id}-${bootGeneration}`}
            src={iframeSrc}
            title={activeRuntime.label}
            className="w-full h-full border-0 block bg-black"
            allow="fullscreen; autoplay; clipboard-read; clipboard-write; gamepad"
          />
        </div>

        {/* Runtime Capability Summary */}
        <div className="px-4 py-3 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#9A9AA6] max-w-3xl leading-relaxed">
            {activeRuntime.description}
          </p>
          <span className="font-mono-tabular text-[11px] text-[#787882] whitespace-nowrap">
            {activeRuntime.supportsExeDrop
              ? 'Supports local Win32 .exe & .zip upload'
              : activeRuntime.supportsIsoBoot
                ? 'Supports .iso / .img disk mounting & state save'
                : 'Live WebAssembly x86 sandbox'}
          </span>
        </div>
      </div>

      {/* Bottom Cloud GPU & Direct Port Strip (for 64-bit DX12 titles like Roblox & GTA 3) */}
      <div className="lux-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F4F4F6]">
            Need 64-Bit GPU Apps like Roblox or Fortnite?
          </h2>
          <span className="text-xs text-[#787882]">
            Browser x86/Wine executes 32-bit Windows &amp; Win32 .exe files; modern 64-bit DX12 binaries stream via Cloud GPUs
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {gta3Game && (
            <button
              type="button"
              onClick={onPlayGta3}
              className="lux-surface-interactive rounded-xl p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#F4F4F6] truncate">
                  Grand Theft Auto 3
                </span>
                <span className="block text-[11px] text-[#787882] truncate mt-0.5">
                  Instant full-speed browser port
                </span>
              </div>
              <Gamepad2 className="w-4 h-4 text-[var(--lux-accent)] shrink-0" />
            </button>
          )}

          {CLOUD_GPU_TARGETS.map((node) => (
            <button
              key={node.id}
              type="button"
              onClick={() => onOpenExternalUrl(node.url, node.label)}
              className="lux-surface-interactive rounded-xl p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#F4F4F6] truncate">
                  {node.label}
                </span>
                <span className="block text-[11px] text-[#787882] truncate mt-0.5">
                  {node.detail}
                </span>
              </div>
              <Monitor className="w-4 h-4 text-[#A1A1AA] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
