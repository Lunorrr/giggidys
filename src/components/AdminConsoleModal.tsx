import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  KeyRound,
  Lock,
  LogIn,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Server,
  Shield,
  Sliders,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '../firebase';
import {
  DEFAULT_ADMIN_SITE_CONFIG,
  clearAdminSession,
  clearStoredVault,
  computeNextLockoutState,
  createAdminSession,
  createAdminVaultRecord,
  getRemainingLockoutSeconds,
  readActiveAdminSession,
  readLockoutState,
  readStoredVault,
  saveLockoutState,
  saveStoredVault,
  verifyPasscodeAgainstVault,
  type AdminLockoutState,
  type AdminSessionState,
  type AdminSiteConfig,
  type AnnouncementTone,
} from '../utils/adminAuth';
import type { ChatMessageItem, CloudSyncStatus } from '../utils/firebaseSync';
import type { CatalogGame } from '../utils/gamesCatalog';
import {
  type CloudProxyNode,
  type CloudProxyNodeKind,
} from '../utils/proxyEngine';

type AdminConsoleTab = 'policy' | 'proxies' | 'catalog' | 'chat' | 'vault';

interface AdminConsoleModalProps {
  config: AdminSiteConfig;
  games: CatalogGame[];
  cloudNodes: CloudProxyNode[];
  chatMessages: ChatMessageItem[];
  firebaseUser: User | null;
  isCloudAdmin: boolean;
  cloudStatus: CloudSyncStatus;
  onUpdateConfig: (next: AdminSiteConfig) => void;
  onPublishToCloud: (next: AdminSiteConfig) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onCreateProxyNode: (input: {
    label: string;
    kind: CloudProxyNodeKind;
    url: string;
    priority: number;
  }) => Promise<void>;
  onToggleProxyNode: (node: CloudProxyNode) => Promise<void>;
  onDeleteProxyNode: (nodeId: string) => Promise<void>;
  onDeleteChatMessage: (messageId: string) => Promise<void>;
  onPurgeChatMessages: (messageIds: string[]) => Promise<void>;
  onResetUserData: () => void;
  onClose: () => void;
}

const TONE_OPTIONS: Array<{ value: AnnouncementTone; label: string }> = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'silver', label: 'Silver' },
  { value: 'amber', label: 'Amber' },
  { value: 'alert', label: 'Alert' },
];

const NODE_KINDS: Array<{ value: CloudProxyNodeKind; label: string }> = [
  { value: 'firebase-proxy', label: 'Firebase Function' },
  { value: 'worker', label: 'Cloudflare Worker' },
  { value: 'cors-relay', label: 'CORS Relay' },
  { value: 'wisp', label: 'Wisp Socket' },
  { value: 'bare', label: 'Bare Server' },
  { value: 'uv', label: 'Ultraviolet' },
  { value: 'scramjet', label: 'Scramjet' },
];

export function AdminConsoleModal({
  config,
  games,
  cloudNodes,
  chatMessages,
  firebaseUser,
  isCloudAdmin,
  cloudStatus,
  onUpdateConfig,
  onPublishToCloud,
  onSignInGoogle,
  onCreateProxyNode,
  onToggleProxyNode,
  onDeleteProxyNode,
  onDeleteChatMessage,
  onPurgeChatMessages,
  onResetUserData,
  onClose,
}: AdminConsoleModalProps) {
  const [vault, setVault] = useState(() => readStoredVault());
  const [session, setSession] = useState<AdminSessionState | null>(() =>
    readActiveAdminSession(),
  );
  const [lockout, setLockout] = useState<AdminLockoutState>(() => readLockoutState());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<AdminConsoleTab>('policy');

  // Passcode gate inputs
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Cloud Sync feedback
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [publishingCloud, setPublishingCloud] = useState(false);

  // Proxy node creation form
  const [nodeLabel, setNodeLabel] = useState('');
  const [nodeKind, setNodeKind] = useState<CloudProxyNodeKind>('firebase-proxy');
  const [nodeUrl, setNodeUrl] = useState('');
  const [nodePriority, setNodePriority] = useState('1');
  const [nodeBusy, setNodeBusy] = useState(false);

  // Catalog & Vault state
  const [gameQuery, setGameQuery] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [rotateStatus, setRotateStatus] = useState<string | null>(null);
  const [confirmResetSite, setConfirmResetSite] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (session && session.expiresAt <= now) {
        clearAdminSession();
        setSession(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [session]);

  const remainingLockoutSec = getRemainingLockoutSeconds(lockout, nowMs);
  const remainingSessionSec = session
    ? Math.max(0, Math.ceil((session.expiresAt - nowMs) / 1000))
    : 0;

  const formatDuration = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
  };

  const handleInitializeVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcode.trim().length < 8) {
      setAuthError('Use at least 8 characters for the vault passcode.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }

    setSubmittingAuth(true);
    try {
      const nextVault = await createAdminVaultRecord(passcode);
      saveStoredVault(nextVault);
      saveLockoutState({ failedAttempts: 0, lockedUntil: 0 });
      setVault(nextVault);
      setLockout({ failedAttempts: 0, lockedUntil: 0 });
      setSession(createAdminSession());
      setPasscode('');
      setConfirmPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to initialize vault.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vault) return;
    if (remainingLockoutSec > 0) {
      setAuthError(`Locked out for ${formatDuration(remainingLockoutSec)}.`);
      return;
    }

    setAuthError('');
    setSubmittingAuth(true);
    try {
      const valid = await verifyPasscodeAgainstVault(passcode, vault);
      if (!valid) {
        const nextLockout = computeNextLockoutState(lockout, Date.now());
        saveLockoutState(nextLockout);
        setLockout(nextLockout);
        const waitSec = getRemainingLockoutSeconds(nextLockout, Date.now());
        setAuthError(
          waitSec > 0
            ? `Invalid passcode. Cooldown active for ${formatDuration(waitSec)}.`
            : `Invalid passcode (${nextLockout.failedAttempts} failed attempt${
                nextLockout.failedAttempts === 1 ? '' : 's'
              }).`,
        );
        setPasscode('');
        return;
      }

      const resetLockout = { failedAttempts: 0, lockedUntil: 0 };
      saveLockoutState(resetLockout);
      setLockout(resetLockout);
      setSession(createAdminSession());
      setPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLockNow = () => {
    clearAdminSession();
    setSession(null);
    setPasscode('');
    setAuthError('');
  };

  const handleRotatePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setRotateStatus(null);
    if (newPasscode.trim().length < 8) {
      setRotateStatus('New passcode must be at least 8 characters.');
      return;
    }
    try {
      const updatedVault = await createAdminVaultRecord(newPasscode);
      saveStoredVault(updatedVault);
      setVault(updatedVault);
      setNewPasscode('');
      setRotateStatus('Vault passcode updated (PBKDF2-SHA256).');
    } catch (err) {
      setRotateStatus(err instanceof Error ? err.message : 'Failed to update passcode.');
    }
  };

  const handlePublishCloud = async () => {
    setCloudNotice(null);
    setPublishingCloud(true);
    try {
      await onPublishToCloud(config);
      setCloudNotice('Published global policy & proxy config to Firebase Firestore.');
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Failed to publish to cloud.');
    } finally {
      setPublishingCloud(false);
    }
  };

  const handleAddProxyNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCloudNotice(null);
    setNodeBusy(true);
    try {
      await onCreateProxyNode({
        label: nodeLabel,
        kind: nodeKind,
        url: nodeUrl,
        priority: Number(nodePriority) || 10,
      });
      setNodeLabel('');
      setNodeUrl('');
      setNodePriority('1');
      setCloudNotice('Added cloud proxy node to Firestore.');
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Unable to add proxy node.');
    } finally {
      setNodeBusy(false);
    }
  };

  const filteredGames = useMemo(() => {
    const q = gameQuery.trim().toLowerCase();
    const list = q
      ? games.filter(
          (g) =>
            g.title.toLowerCase().includes(q) ||
            g.category.toLowerCase().includes(q),
        )
      : games.filter(
          (g) =>
            config.pinnedGameIds.includes(g.id) ||
            config.disabledGameIds.includes(g.id),
        );

    const fallbackList = list.length > 0 ? list : games.slice(0, 12);
    return fallbackList.slice(0, 20);
  }, [games, gameQuery, config.pinnedGameIds, config.disabledGameIds]);

  const togglePinnedGame = (id: string) => {
    const exists = config.pinnedGameIds.includes(id);
    const nextPinned = exists
      ? config.pinnedGameIds.filter((x) => x !== id)
      : [id, ...config.pinnedGameIds];
    onUpdateConfig({ ...config, pinnedGameIds: nextPinned });
  };

  const toggleDisabledGame = (id: string) => {
    const exists = config.disabledGameIds.includes(id);
    const nextDisabled = exists
      ? config.disabledGameIds.filter((x) => x !== id)
      : [...config.disabledGameIds, id];
    onUpdateConfig({ ...config, disabledGameIds: nextDisabled });
  };

  const toggleFeature = (key: keyof AdminSiteConfig['features']) => {
    onUpdateConfig({
      ...config,
      features: {
        ...config.features,
        [key]: !config.features[key],
      },
    });
  };

  const configured = isFirebaseConfigured();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Operator Admin Console"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto"
    >
      {!session ? (
        <form
          onSubmit={vault ? handleUnlockVault : handleInitializeVault}
          className="lux-card w-full max-w-[420px] rounded-2xl p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-black/50 border border-white/[0.08] flex items-center justify-center">
                <Shield className="w-4 h-4 lux-accent-text" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F4F4F6]">
                  {vault ? 'Unlock Operator Vault' : 'Initialize Operator Vault'}
                </h2>
                <p className="text-[11px] font-mono-tabular text-[#71717A]">
                  PBKDF2-SHA256 · 150k rounds
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin modal"
              className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {!vault && (
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              No operator passcode is stored yet. Set an 8+ character passcode to seal this vault using a salted Web Crypto PBKDF2 digest.
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-passcode-input" className="text-xs font-medium text-[#A1A1AA]">
              {vault ? 'Operator Passcode' : 'New Passcode (min 8 chars)'}
            </label>
            <input
              id="admin-passcode-input"
              type="password"
              autoFocus
              disabled={remainingLockoutSec > 0 || submittingAuth}
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value);
                setAuthError('');
              }}
              placeholder="Enter passcode..."
              className="rounded-xl px-3.5 py-2.5 bg-black/45 border border-white/[0.08] text-sm font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25 disabled:opacity-50"
            />
          </div>

          {!vault && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-passcode-confirm" className="text-xs font-medium text-[#A1A1AA]">
                Confirm Passcode
              </label>
              <input
                id="admin-passcode-confirm"
                type="password"
                disabled={submittingAuth}
                value={confirmPasscode}
                onChange={(e) => {
                  setConfirmPasscode(e.target.value);
                  setAuthError('');
                }}
                placeholder="Confirm passcode..."
                className="rounded-xl px-3.5 py-2.5 bg-black/45 border border-white/[0.08] text-sm font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25"
              />
            </div>
          )}

          {remainingLockoutSec > 0 && (
            <div className="rounded-xl px-3 py-2 bg-red-950/30 border border-red-500/25 text-xs font-mono-tabular text-red-200 flex items-center justify-between">
              <span>Cooldown active</span>
              <span>{formatDuration(remainingLockoutSec)}</span>
            </div>
          )}

          {authError && (
            <p role="alert" className="text-xs text-red-400">
              {authError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="lux-btn-ghost rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={remainingLockoutSec > 0 || submittingAuth}
              className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {submittingAuth
                  ? 'Deriving key...'
                  : vault
                    ? 'Unlock Vault'
                    : 'Create & Unlock'}
              </span>
            </button>
          </div>
        </form>
      ) : (
        <div className="lux-card w-full max-w-[840px] max-h-[90vh] rounded-2xl flex flex-col overflow-hidden">
          {/* Console Header */}
          <div className="px-5 py-3.5 border-b border-white/[0.08] bg-black/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 lux-accent-text" />
              <h2 className="text-sm font-semibold text-[#F4F4F6]">
                Operator Command Console
              </h2>
              <span className="font-mono-tabular text-[11px] text-[#71717A]">
                Auto-locks {formatDuration(remainingSessionSec)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLockNow}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock Vault</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close console"
                className="lux-btn-ghost w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Firebase Cloud Sync Bar */}
          <div className="px-5 py-2.5 border-b border-white/[0.06] bg-black/25 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <Cloud className="w-4 h-4 lux-accent-text shrink-0" />
              <span className="text-[#A1A1AA] truncate">
                {!configured
                  ? 'Firebase not configured (local mode)'
                  : firebaseUser
                    ? isCloudAdmin
                      ? `Cloud Operator: ${firebaseUser.email}`
                      : `Signed in (${firebaseUser.email}) — not an operator`
                    : cloudStatus.connected
                      ? 'Firebase connected — sign in to push global changes'
                      : 'Firebase offline fallback'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!firebaseUser ? (
                <button
                  type="button"
                  disabled={!configured}
                  onClick={() => void onSignInGoogle()}
                  className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Connect Google Admin</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!isCloudAdmin || publishingCloud}
                  onClick={handlePublishCloud}
                  className="lux-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>{publishingCloud ? 'Publishing...' : 'Publish to Cloud'}</span>
                </button>
              )}
            </div>
          </div>

          {cloudNotice && (
            <div className="px-5 py-2 border-b border-white/[0.06] bg-black/35 text-xs text-[#A1A1AA]">
              {cloudNotice}
            </div>
          )}

          {/* Console Section Tabs */}
          <div className="px-5 pt-3 border-b border-white/[0.07] bg-black/20 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {(
              [
                { id: 'policy', label: 'Site Policy', icon: Sliders },
                { id: 'proxies', label: `Cloud Proxies (${cloudNodes.length})`, icon: Server },
                { id: 'catalog', label: 'Catalog Control', icon: Pin },
                { id: 'chat', label: `Chat Mod (${chatMessages.length})`, icon: MessageSquare },
                { id: 'vault', label: 'Vault & Reset', icon: KeyRound },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-t-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#F4F4F6] border-[var(--lux-accent)] bg-white/[0.03]'
                      : 'text-[#71717A] border-transparent hover:text-[#F4F4F6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body */}
          <div className="p-5 overflow-y-auto flex flex-col gap-5">
            {activeTab === 'policy' && (
              <>
                {/* 1. Site Lockdown / Maintenance Mode */}
                <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#A1A1AA]" />
                      <div>
                        <h3 className="text-xs font-semibold text-[#F4F4F6]">
                          Site Lockdown / Maintenance Mode
                        </h3>
                        <p className="text-[11px] text-[#71717A]">
                          Replaces the portal with a full-screen lock screen across visitors when published.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Toggle site lockdown"
                      aria-checked={config.lockdownEnabled}
                      onClick={() =>
                        onUpdateConfig({
                          ...config,
                          lockdownEnabled: !config.lockdownEnabled,
                        })
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                        config.lockdownEnabled
                          ? 'bg-red-500/90 text-white'
                          : 'lux-btn-ghost text-[#A1A1AA]'
                      }`}
                    >
                      {config.lockdownEnabled ? 'Lockdown Active' : 'Enable Lockdown'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      aria-label="Lockdown title"
                      value={config.lockdownTitle}
                      onChange={(e) =>
                        onUpdateConfig({ ...config, lockdownTitle: e.target.value })
                      }
                      placeholder="Maintenance Title"
                      className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs text-[#F4F4F6] focus:outline-none focus:border-white/25"
                    />
                    <input
                      type="text"
                      aria-label="Lockdown message"
                      value={config.lockdownMessage}
                      onChange={(e) =>
                        onUpdateConfig({ ...config, lockdownMessage: e.target.value })
                      }
                      placeholder="Lockdown explanation message..."
                      className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs text-[#F4F4F6] focus:outline-none focus:border-white/25"
                    />
                  </div>
                </div>

                {/* 2. Global Announcement Broadcast */}
                <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-[#A1A1AA]" />
                      <div>
                        <h3 className="text-xs font-semibold text-[#F4F4F6]">
                          Global Announcement Broadcast
                        </h3>
                        <p className="text-[11px] text-[#71717A]">
                          Broadcast a live banner across the header. Pin to keep it visible.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {config.announcement.text && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateConfig({
                              ...config,
                              announcement: {
                                ...config.announcement,
                                enabled: false,
                                text: '',
                                pinned: false,
                              },
                            })
                          }
                          className="lux-btn-ghost rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-label="Toggle global announcement"
                        aria-checked={config.announcement.enabled}
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            announcement: {
                              ...config.announcement,
                              enabled: !config.announcement.enabled,
                            },
                          })
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          config.announcement.enabled
                            ? 'lux-btn-primary'
                            : 'lux-btn-ghost text-[#A1A1AA]'
                        }`}
                      >
                        {config.announcement.enabled ? 'Live' : 'Off'}
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    aria-label="Global announcement message"
                    value={config.announcement.text}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        announcement: {
                          ...config.announcement,
                          text: e.target.value,
                        },
                      })
                    }
                    placeholder="Enter announcement text to broadcast..."
                    className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {TONE_OPTIONS.map((opt) => {
                        const active = config.announcement.tone === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              onUpdateConfig({
                                ...config,
                                announcement: {
                                  ...config.announcement,
                                  tone: opt.value,
                                },
                              })
                            }
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                              active ? 'lux-btn-primary font-semibold' : 'lux-btn-ghost text-[#A1A1AA]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            announcement: {
                              ...config.announcement,
                              pinned: !config.announcement.pinned,
                            },
                          })
                        }
                        className={`text-[11px] cursor-pointer ${
                          config.announcement.pinned ? 'lux-accent-text font-semibold' : 'text-[#A1A1AA]'
                        }`}
                      >
                        Pinned: {config.announcement.pinned ? 'Yes' : 'No'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            announcement: {
                              ...config.announcement,
                              dismissible: !config.announcement.dismissible,
                            },
                          })
                        }
                        className="text-[11px] text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                      >
                        Dismissible: {config.announcement.dismissible ? 'Yes' : 'Locked'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Full Site Feature Toggles */}
                <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#A1A1AA]" />
                    <h3 className="text-xs font-semibold text-[#F4F4F6]">
                      Section &amp; Feature Toggles
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {(
                      [
                        { key: 'appsEnabled', label: 'Apps Section' },
                        { key: 'gamesEnabled', label: 'Games Catalog' },
                        { key: 'chatEnabled', label: 'Chatroom Tab' },
                        { key: 'chatLocked', label: 'Lock Chatroom' },
                        { key: 'settingsEnabled', label: 'Settings Tab' },
                        { key: 'aboutBlankEnabled', label: 'about:blank Cloak' },
                        { key: 'disableAds', label: 'Disable Ads & Trackers' },
                      ] as const
                    ).map((item) => {
                      const enabled = config.features[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          onClick={() => toggleFeature(item.key)}
                          className="rounded-lg px-3 py-2.5 bg-[#08090C] border border-white/[0.07] flex items-center justify-between gap-2 cursor-pointer hover:border-white/20 transition-colors"
                        >
                          <span className="text-xs text-[#F4F4F6] truncate">{item.label}</span>
                          <span
                            className={`text-[11px] font-mono-tabular font-semibold ${
                              enabled ? 'lux-accent-text' : 'text-[#71717A]'
                            }`}
                          >
                            {enabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'proxies' && (
              <>
                {/* Cloud Default Proxy Overrides */}
                <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#F4F4F6]">
                        Global Cloud Proxy Defaults
                      </h3>
                      <p className="text-[11px] text-[#71717A]">
                        When published to Firestore, visitors automatically use these cloud endpoints instead of local defaults.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.cloudProxy.enabled}
                      onClick={() =>
                        onUpdateConfig({
                          ...config,
                          cloudProxy: {
                            ...config.cloudProxy,
                            enabled: !config.cloudProxy.enabled,
                          },
                        })
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        config.cloudProxy.enabled
                          ? 'lux-btn-primary'
                          : 'lux-btn-ghost text-[#A1A1AA]'
                      }`}
                    >
                      {config.cloudProxy.enabled ? 'Cloud Defaults On' : 'Cloud Defaults Off'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    <input
                      type="text"
                      aria-label="Global cloud CORS relay or Firebase Function URL"
                      value={config.cloudProxy.corsRelayUrl}
                      onChange={(e) =>
                        onUpdateConfig({
                          ...config,
                          cloudProxy: { ...config.cloudProxy, corsRelayUrl: e.target.value },
                        })
                      }
                      placeholder="Primary Cloud Relay / Firebase Function (https://...cloudfunctions.net/luxProxy?url={url})"
                      className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25"
                    />
                    <input
                      type="text"
                      aria-label="Global cloud Wisp or Bare URL"
                      value={config.cloudProxy.wispUrl}
                      onChange={(e) =>
                        onUpdateConfig({
                          ...config,
                          cloudProxy: { ...config.cloudProxy, wispUrl: e.target.value },
                        })
                      }
                      placeholder="Global Wisp / Bare endpoint (wss://...)"
                      className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25"
                    />
                    <input
                      type="text"
                      aria-label="Global cloud custom proxy URL"
                      value={config.cloudProxy.customProxyUrl}
                      onChange={(e) =>
                        onUpdateConfig({
                          ...config,
                          cloudProxy: { ...config.cloudProxy, customProxyUrl: e.target.value },
                        })
                      }
                      placeholder="Custom Interactive Proxy / Worker URL for Heavy Apps (https://...)"
                      className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25"
                    />
                  </div>
                </div>

                {/* Firestore /proxyNodes Live Pool */}
                <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#F4F4F6]">
                      Firebase Proxy Node Pool
                    </h3>
                    <span className="font-mono-tabular text-[11px] text-[#71717A]">
                      {cloudNodes.filter((n) => n.enabled).length} active / {cloudNodes.length} total
                    </span>
                  </div>

                  <form onSubmit={handleAddProxyNode} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={nodeLabel}
                      onChange={(e) => setNodeLabel(e.target.value)}
                      placeholder="Label (e.g. Firebase US-Central)"
                      className="sm:col-span-3 rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs text-[#F4F4F6] placeholder:text-[#71717A]"
                    />
                    <select
                      aria-label="Proxy node kind"
                      value={nodeKind}
                      onChange={(e) => setNodeKind(e.target.value as CloudProxyNodeKind)}
                      className="sm:col-span-3 rounded-lg px-2.5 py-2 bg-[#08090C] border border-white/[0.07] text-xs text-[#F4F4F6]"
                    >
                      {NODE_KINDS.map((k) => (
                        <option key={k.value} value={k.value}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={nodeUrl}
                      onChange={(e) => setNodeUrl(e.target.value)}
                      placeholder="https://...cloudfunctions.net/luxProxy"
                      className="sm:col-span-4 rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={nodePriority}
                      onChange={(e) => setNodePriority(e.target.value)}
                      aria-label="Priority"
                      className="sm:col-span-1 rounded-lg px-2 py-2 bg-[#08090C] border border-white/[0.07] text-xs font-mono-tabular text-[#F4F4F6]"
                    />
                    <button
                      type="submit"
                      disabled={nodeBusy || !isCloudAdmin}
                      className="sm:col-span-1 lux-btn-primary rounded-lg px-2.5 py-2 text-xs font-semibold flex items-center justify-center cursor-pointer disabled:opacity-45"
                      title={isCloudAdmin ? 'Add node' : 'Connect Google Admin first'}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  <div className="flex flex-col gap-1.5 max-h-[180px] overflow-y-auto pr-1">
                    {cloudNodes.length === 0 ? (
                      <p className="text-xs text-[#71717A] py-2">
                        No cloud proxy nodes stored yet. Add an active proxy URL above to route traffic for visitors.
                      </p>
                    ) : (
                      cloudNodes.map((node) => (
                        <div
                          key={node.id}
                          className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.06] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#F4F4F6] truncate">
                              {node.label}{' '}
                              <span className="font-mono-tabular text-[10px] text-[#71717A]">
                                · {node.kind} · #{node.priority}
                              </span>
                            </p>
                            <p className="text-[11px] font-mono-tabular text-[#71717A] truncate">
                              {node.url}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={!isCloudAdmin}
                              onClick={() => void onToggleProxyNode(node)}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-45 ${
                                node.enabled ? 'lux-btn-primary font-semibold' : 'lux-btn-ghost text-[#A1A1AA]'
                              }`}
                            >
                              {node.enabled ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              disabled={!isCloudAdmin}
                              onClick={() => void onDeleteProxyNode(node.id)}
                              aria-label={`Delete proxy node ${node.label}`}
                              className="lux-btn-ghost w-7 h-7 rounded-md flex items-center justify-center cursor-pointer disabled:opacity-45"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'catalog' && (
              <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Pin className="w-4 h-4 text-[#A1A1AA]" />
                    <h3 className="text-xs font-semibold text-[#F4F4F6]">
                      Catalog Governance ({games.length.toLocaleString()} titles)
                    </h3>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#71717A]">
                    {config.pinnedGameIds.length} pinned · {config.disabledGameIds.length} hidden
                  </span>
                </div>

                <div className="flex items-center gap-2 rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07]">
                  <Search className="w-3.5 h-3.5 text-[#71717A]" />
                  <input
                    type="search"
                    aria-label="Search games to pin or disable"
                    value={gameQuery}
                    onChange={(e) => setGameQuery(e.target.value)}
                    placeholder="Search games or ports to pin or disable..."
                    className="w-full bg-transparent text-xs text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none"
                  />
                </div>

                <div className="max-h-[300px] overflow-y-auto flex flex-col gap-1.5 pr-1">
                  {filteredGames.map((g) => {
                    const isPinned = config.pinnedGameIds.includes(g.id);
                    const isDisabled = config.disabledGameIds.includes(g.id);
                    return (
                      <div
                        key={g.id}
                        className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.06] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#F4F4F6] truncate">
                            {g.title}
                          </p>
                          <p className="text-[10px] text-[#71717A] truncate">
                            {g.category}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePinnedGame(g.id)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                              isPinned ? 'lux-btn-primary font-semibold' : 'lux-btn-ghost text-[#A1A1AA]'
                            }`}
                          >
                            {isPinned ? 'Pinned' : 'Pin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDisabledGame(g.id)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                              isDisabled
                                ? 'bg-red-500/80 text-white'
                                : 'lux-btn-ghost text-[#A1A1AA]'
                            }`}
                          >
                            {isDisabled ? 'Hidden' : 'Hide'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#F4F4F6]">
                      Live Chat Moderation
                    </h3>
                    <p className="text-[11px] text-[#71717A]">
                      Lock the room, delete individual posts, or clear recent chat history.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFeature('chatLocked')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        config.features.chatLocked
                          ? 'bg-red-500/90 text-white'
                          : 'lux-btn-ghost text-[#A1A1AA]'
                      }`}
                    >
                      {config.features.chatLocked ? 'Chat Locked' : 'Lock Chat'}
                    </button>
                    {chatMessages.length > 0 && (
                      <button
                        type="button"
                        disabled={!isCloudAdmin}
                        onClick={() =>
                          void onPurgeChatMessages(chatMessages.map((m) => m.id))
                        }
                        className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Purge {chatMessages.length}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-[280px] overflow-y-auto flex flex-col gap-1.5 pr-1">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-[#71717A] py-4 text-center">
                      No chat messages loaded.
                    </p>
                  ) : (
                    chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.06] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#F4F4F6] truncate">
                            {m.handle}{' '}
                            <span className="font-mono-tabular text-[10px] text-[#71717A]">
                              · {m.role}
                            </span>
                          </p>
                          <p className="text-xs text-[#A1A1AA] truncate">{m.text}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!isCloudAdmin}
                          onClick={() => void onDeleteChatMessage(m.id)}
                          aria-label={`Remove message from ${m.handle}`}
                          className="lux-btn-ghost w-7 h-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === 'vault' && (
              <div className="flex flex-col gap-4">
                <div className="rounded-xl p-4 bg-black/40 border border-white/[0.07] flex flex-col gap-3">
                  <form onSubmit={handleRotatePasscode} className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      aria-label="New operator passcode"
                      value={newPasscode}
                      onChange={(e) => {
                        setNewPasscode(e.target.value);
                        setRotateStatus(null);
                      }}
                      placeholder="Rotate passcode (8+ chars)..."
                      className="flex-1 min-w-[180px] rounded-lg px-3 py-2 bg-[#08090C] border border-white/[0.07] text-xs font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-white/25"
                    />
                    <button
                      type="submit"
                      className="lux-btn-ghost rounded-lg px-3 py-2 text-xs font-medium cursor-pointer"
                    >
                      Update Passcode
                    </button>
                  </form>

                  {rotateStatus && (
                    <p className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{rotateStatus}</span>
                    </p>
                  )}

                  <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirmResetSite) {
                            setConfirmResetSite(true);
                            return;
                          }
                          onResetUserData();
                          setConfirmResetSite(false);
                        }}
                        className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {confirmResetSite ? 'Click Again to Wipe User Data' : 'Clear Site Data'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onUpdateConfig(DEFAULT_ADMIN_SITE_CONFIG)}
                        className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Site Policy</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        clearStoredVault();
                        setVault(null);
                        setSession(null);
                      }}
                      className="text-[11px] text-[#71717A] hover:text-red-400 transition-colors cursor-pointer inline-flex items-center gap-1"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Reset Vault Key</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
