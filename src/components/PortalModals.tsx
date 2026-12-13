import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import type { CatalogGame } from '../utils/gamesCatalog';
import { GameIcon } from './GameIcon';

interface AddTileModalProps {
  onAdd: (label: string, url: string) => void;
  onClose: () => void;
}

export function AddTileModal({ onAdd, onClose }: AddTileModalProps) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    const cleanUrl = url.trim();
    if (!cleanLabel || !cleanUrl) {
      setError('Please enter both a shortcut name and URL.');
      return;
    }
    const normalized = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
    onAdd(cleanLabel, normalized);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Quick-Launch Shortcut"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    >
      <form
        onSubmit={handleSubmit}
        className="lux-surface w-full max-w-[400px] rounded-xl p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F4F4F6]">
            New Shortcut
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="tile-name-input" className="text-xs font-medium text-[#A1A1AA]">
            Shortcut Label
          </label>
          <input
            id="tile-name-input"
            type="text"
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setError('');
            }}
            placeholder="e.g. Wikipedia"
            className="rounded-lg px-3 py-2 bg-[#040406] border border-white/[0.06] text-sm text-[#F4F4F6] placeholder:text-[#686872] focus:outline-none focus:border-white/20"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="tile-url-input" className="text-xs font-medium text-[#A1A1AA]">
            Destination URL
          </label>
          <input
            id="tile-url-input"
            type="text"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError('');
            }}
            placeholder="e.g. en.wikipedia.org"
            className="rounded-lg px-3 py-2 bg-[#040406] border border-white/[0.06] text-sm font-mono-tabular text-[#F4F4F6] placeholder:text-[#686872] focus:outline-none focus:border-white/20"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="lux-btn-ghost rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="lux-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            Add Shortcut
          </button>
        </div>
      </form>
    </div>
  );
}

interface PortalInfoModalProps {
  title: string;
  bookmarks?: CatalogGame[];
  mode: 'cloak' | 'bookmarks';
  onPlayBookmarked?: (game: CatalogGame) => void;
  onLaunchAboutBlankPortal?: () => void;
  onActivateCloak?: () => void;
  onClose: () => void;
}

export function PortalInfoModal({
  title,
  bookmarks = [],
  mode,
  onPlayBookmarked,
  onLaunchAboutBlankPortal,
  onActivateCloak,
  onClose,
}: PortalInfoModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="lux-surface w-full max-w-[460px] rounded-xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#F4F4F6] truncate">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {mode === 'bookmarks' ? (
          bookmarks.length === 0 ? (
            <p className="text-xs text-[#686872] py-4">
              No bookmarked games yet. Open any game and click Bookmark to save it here.
            </p>
          ) : (
            <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
              {bookmarks.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-3 rounded-lg p-2.5 bg-[#040406] border border-white/[0.06]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GameIcon
                      title={g.title}
                      src={g.coverUrl}
                      aspectSquare
                      className="w-9 h-9 rounded-md shrink-0"
                    />
                    <span className="text-xs font-medium text-[#F4F4F6] truncate">
                      {g.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayBookmarked?.(g)}
                    className="lux-btn-primary inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play</span>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Launch Lux Unblocker inside an <code className="font-mono-tabular text-[#F4F4F6]">about:blank</code> window or cloak the current tab title to Google Drive.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="lux-btn-ghost rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onActivateCloak?.();
                  onClose();
                }}
                className="lux-btn-ghost rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                Apply Google Drive Title
              </button>
              <button
                type="button"
                onClick={() => {
                  onLaunchAboutBlankPortal?.();
                  onClose();
                }}
                className="lux-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Launch about:blank
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
