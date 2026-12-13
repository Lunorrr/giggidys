import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Clapperboard,
  Command,
  Cpu,
  Dices,
  Gamepad2,
  Globe,
  Headphones,
  Link2,
  MessageSquare,
  Monitor,
  Music2,
  Palette,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { CatalogGame } from '../utils/gamesCatalog';
import type { PortalTab } from '../utils/portalLogic';
import { THEME_PRESETS, type ThemePresetId } from '../utils/themes';

interface CommandPaletteProps {
  open: boolean;
  games: CatalogGame[];
  onClose: () => void;
  onNavigateTab: (tab: PortalTab) => void;
  onPlayGame: (game: CatalogGame) => void;
  onOpenRandomGame: () => void;
  onOpenTools: () => void;
  onOpenExternalUrl: (url: string, title: string) => void;
  onSelectThemePreset: (presetId: Exclude<ThemePresetId, 'custom'>) => void;
  onTriggerPanic: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  subtitle: string;
  group: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette({
  open,
  games,
  onClose,
  onNavigateTab,
  onPlayGame,
  onOpenRandomGame,
  onOpenTools,
  onOpenExternalUrl,
  onSelectThemePreset,
  onTriggerPanic,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const staticItems: PaletteItem[] = useMemo(
    () => [
      {
        id: 'nav-linkgen',
        label: 'Open Linkgen Studio (jsDelivr & Macro Links)',
        subtitle: 'Auto-generate mass jsDelivr CDN mirrors, Google Apps Script Code.gs & cloaked launchers',
        group: 'Workspace',
        icon: <Link2 className="w-4 h-4 text-[var(--lux-accent)]" />,
        action: () => onNavigateTab('linkgen'),
      },
      {
        id: 'nav-winvm',
        label: 'Boot Real Windows VM & .EXE Runner',
        subtitle: 'Windows 2000 x86 VM, Win32 BoxedWine .EXE loader, Windows 98 SE & Custom ISO',
        group: 'Workspace',
        icon: <Cpu className="w-4 h-4 text-[var(--lux-accent)]" />,
        action: () => onNavigateTab('winvm'),
      },
      {
        id: 'act-random-game',
        label: 'Surprise Me · Random Browser Game',
        subtitle: `Pick randomly from ${games.length.toLocaleString()} unblocked games`,
        group: 'Workspace',
        icon: <Dices className="w-4 h-4 text-[#D6D2C9]" />,
        action: onOpenRandomGame,
      },
      {
        id: 'act-tools',
        label: 'Focus Studio & Utilities',
        subtitle: 'Ambient focus audio, private scratchpad, calculator & tab cloaker',
        group: 'Workspace',
        icon: <Headphones className="w-4 h-4 text-[var(--lux-accent)]" />,
        action: onOpenTools,
      },
      {
        id: 'nav-movies',
        label: 'Open Lux Cinema',
        subtitle: '500,000+ global films & series, Vidzee & 16 proxy-tunneled servers',
        group: 'Workspace',
        icon: <Clapperboard className="w-4 h-4 text-[#D6D2C9]" />,
        action: () => onNavigateTab('movies'),
      },
      {
        id: 'nav-music',
        label: 'Open Lux Music Studio',
        subtitle: 'Album covers, 3D inverted-globe rotation & live spectrum player',
        group: 'Workspace',
        icon: <Music2 className="w-4 h-4 text-[var(--lux-accent)]" />,
        action: () => onNavigateTab('music'),
      },
      {
        id: 'nav-ai',
        label: 'Open Lux AI Assistant',
        subtitle: 'Instant Nemotron 3.5 & Gemini reasoning',
        group: 'Workspace',
        icon: <Bot className="w-4 h-4 text-[var(--lux-accent)]" />,
        action: () => onNavigateTab('ai'),
      },
      {
        id: 'nav-chat',
        label: 'Open Live Chat & Direct Messages',
        subtitle: 'Real-time #general room, 1-on-1 DMs & profanity filter',
        group: 'Workspace',
        icon: <MessageSquare className="w-4 h-4 text-[#D6D2C9]" />,
        action: () => onNavigateTab('chat'),
      },
      {
        id: 'web-tiktok',
        label: 'Watch TikTok Unblocked',
        subtitle: 'Launch TikTok desktop feed through Lux gateway',
        group: 'Cloud Sites',
        icon: <Globe className="w-4 h-4 text-[#D6D2C9]" />,
        action: () => onOpenExternalUrl('https://www.tiktok.com/explore', 'TikTok'),
      },
      {
        id: 'web-roblox',
        label: 'Play Roblox Cloud GPU',
        subtitle: 'Stream 64-bit Roblox via EasyFun Cloud GPU',
        group: 'Cloud Sites',
        icon: <Gamepad2 className="w-4 h-4 text-[#D6D2C9]" />,
        action: () =>
          onOpenExternalUrl('https://www.easyfun.gg/games/roblox.html', 'Roblox Cloud'),
      },
      {
        id: 'web-gfn',
        label: 'Launch GeForce Now Free Tier',
        subtitle: 'Cloud PC GPU streaming for Fortnite & PC games',
        group: 'Cloud Sites',
        icon: <Monitor className="w-4 h-4 text-[#D6D2C9]" />,
        action: () => onOpenExternalUrl('https://play.geforcenow.com', 'GeForce Now'),
      },
      {
        id: 'web-discord',
        label: 'Open Discord Web',
        subtitle: 'Voice & text channels inside Lux Browser',
        group: 'Cloud Sites',
        icon: <MessageSquare className="w-4 h-4 text-[#D6D2C9]" />,
        action: () => onOpenExternalUrl('https://discord.com/app', 'Discord'),
      },
      ...THEME_PRESETS.map((preset) => ({
        id: `theme-${preset.id}`,
        label: `Theme: ${preset.name}`,
        subtitle: preset.tagline,
        group: 'Appearance',
        icon: <Palette className="w-4 h-4 text-[#D6D2C9]" />,
        action: () => onSelectThemePreset(preset.id),
      })),
      {
        id: 'panic-cloak',
        label: 'Instant Panic Exit (Shift+Esc)',
        subtitle: 'Switch immediately to Google Classroom',
        group: 'Stealth',
        icon: <ShieldAlert className="w-4 h-4 text-amber-300" />,
        action: onTriggerPanic,
      },
    ],
    [
      games.length,
      onNavigateTab,
      onOpenRandomGame,
      onOpenTools,
      onOpenExternalUrl,
      onSelectThemePreset,
      onTriggerPanic,
    ],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const gta3 = games.find((g) => /grand theft auto\s*3/i.test(g.title));
      const base = [...staticItems];
      if (gta3) {
        base.unshift({
          id: `game-${gta3.id}`,
          label: `Play ${gta3.title}`,
          subtitle: `${gta3.category} · Direct Browser Port`,
          group: 'Spotlight Game',
          icon: <Gamepad2 className="w-4 h-4 text-[var(--lux-accent)]" />,
          action: () => onPlayGame(gta3),
        });
      }
      return base.slice(0, 12);
    }

    const matchedStatic = staticItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );

    const matchedGames: PaletteItem[] = games
      .filter((g) => g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q))
      .slice(0, 8)
      .map((g) => ({
        id: `game-${g.id}`,
        label: g.title,
        subtitle: `${g.category}${g.author ? ` · ${g.author}` : ''}`,
        group: 'Games',
        icon: <Gamepad2 className="w-4 h-4 text-[#9E9B94]" />,
        action: () => onPlayGame(g),
      }));

    return [...matchedStatic, ...matchedGames].slice(0, 14);
  }, [query, staticItems, games, onPlayGame]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length ? (prev - 1 + results.length) % results.length : 0,
      );
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      const target = results[selectedIndex];
      onClose();
      target.action();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lux Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center pt-[12vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="lux-command-dropdown w-full max-w-[600px] rounded-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#8E8B84] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${games.length.toLocaleString()} games, Windows VM, .EXE, TikTok...`}
            className="flex-1 bg-transparent text-sm text-[#F5F3EF] placeholder:text-[#7B7872] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="w-7 h-7 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#84858D] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 flex flex-col gap-0.5">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#84858D]">
              No matching commands or games for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onClose();
                    item.action();
                  }}
                  className={`w-full rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.1]' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#F5F3EF] truncate">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-[#84858D] truncate">
                        {item.subtitle}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[10px] text-[#84858D] shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/[0.07] bg-white/[0.025] flex items-center justify-between text-[11px] font-mono-tabular text-[#938eb0]">
          <span className="inline-flex items-center gap-1.5">
            <Command className="w-3 h-3" />
            <span>↑↓ navigate · Enter launch · Esc close</span>
          </span>
          <span>Shift+Esc · Panic Exit</span>
        </div>
      </div>
    </div>
  );
}
