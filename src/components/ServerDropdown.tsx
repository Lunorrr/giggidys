import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Server } from 'lucide-react';
import { VIDEO_EMBED_SERVERS, type VideoServerSource } from '../utils/mediaServers';

interface ServerDropdownProps {
  selectedServerId: string;
  hasDirectMp4: boolean;
  onSelectServer: (server: VideoServerSource) => void;
}

export function ServerDropdown({
  selectedServerId,
  hasDirectMp4,
  onSelectServer,
}: ServerDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected =
    VIDEO_EMBED_SERVERS.find((s) => s.id === selectedServerId) || VIDEO_EMBED_SERVERS[0];

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="lux-btn-ghost inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
      >
        <Server className="w-3.5 h-3.5 text-[#A79CE8]" />
        <span className="text-[#E9E7F2]">{selected.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#84858D] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Video Stream Servers"
          className="absolute right-0 mt-2 w-[250px] max-h-[340px] overflow-y-auto rounded-2xl border border-white/[0.14] bg-[#16171E]/96 p-1.5 shadow-[0_24px_64px_rgba(0,0,0,0.92)] backdrop-blur-2xl z-50 flex flex-col gap-0.5"
        >
          {VIDEO_EMBED_SERVERS.map((server) => {
            const isSelected = server.id === selected.id;
            const disabled = server.id === 'direct' && !hasDirectMp4;
            return (
              <button
                key={server.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={disabled}
                onClick={() => {
                  onSelectServer(server);
                  setOpen(false);
                }}
                className={`w-full rounded-xl px-3.5 py-2 text-left text-[13px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[#B7ADE8] text-[#111218] font-semibold'
                    : 'text-[#E7E6EC] hover:bg-[#2A2B34]'
                }`}
              >
                <span className="truncate">{server.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
