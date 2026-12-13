import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  CornerUpLeft,
  Hash,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  PanelLeft,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { extractChatDisplayName } from '../utils/chatAuthHelpers';
import {
  buildDmThreadId,
  type ChatMessageItem,
  type CloudSyncStatus,
  type DirectoryUserItem,
  type DmMessageItem,
  type DmThreadItem,
} from '../utils/firebaseSync';
import { censorHandle, censorText, containsProfanity } from '../utils/profanityFilter';

interface ChatroomViewProps {
  messages: ChatMessageItem[];
  dmThreads?: DmThreadItem[];
  dmMessages?: DmMessageItem[];
  directoryUsers?: DirectoryUserItem[];
  activeDmThreadId?: string | null;
  chatLocked: boolean;
  firebaseUser: User | null;
  isCloudAdmin: boolean;
  cloudStatus: CloudSyncStatus;
  onSignInUser: (username: string, password: string) => Promise<void>;
  onSignUpUser: (username: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSendMessage: (handle: string, text: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onSelectDmThread?: (threadId: string | null) => void;
  onSendDmMessage?: (input: {
    myHandle: string;
    targetUid: string;
    targetHandle: string;
    text: string;
  }) => Promise<string>;
  onDeleteDmMessage?: (threadId: string, messageId: string) => Promise<void>;
  onUpdateDisplayHandle?: (handle: string) => void;
}

type ActiveChannel =
  | { kind: 'general' }
  | { kind: 'dm'; uid: string; handle: string; threadId: string };

const HANDLE_STORAGE_KEY = 'lux_chat_handle_v1';
const COOLDOWN_MS = 1500;
const QUICK_EMOJIS = ['🔥', '🎮', '🚀', '👀', '✅', '⚡'];

const AVATAR_SWATCHES = [
  'bg-sky-500/20 text-sky-300 border-sky-400/25',
  'bg-emerald-500/20 text-emerald-300 border-emerald-400/25',
  'bg-amber-500/20 text-amber-300 border-amber-400/25',
  'bg-rose-500/20 text-rose-300 border-rose-400/25',
  'bg-indigo-500/20 text-indigo-300 border-indigo-400/25',
  'bg-cyan-500/20 text-cyan-300 border-cyan-400/25',
];

function avatarStyleForHandle(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_SWATCHES[Math.abs(hash) % AVATAR_SWATCHES.length];
}

function readSavedHandle(): string {
  try {
    return localStorage.getItem(HANDLE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function formatMessageTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatroomView({
  messages,
  dmThreads = [],
  dmMessages = [],
  directoryUsers = [],
  activeDmThreadId = null,
  chatLocked,
  firebaseUser,
  isCloudAdmin,
  cloudStatus,
  onSignInUser,
  onSignUpUser,
  onSignOut,
  onSendMessage,
  onDeleteMessage,
  onSelectDmThread,
  onSendDmMessage,
  onDeleteDmMessage,
  onUpdateDisplayHandle,
}: ChatroomViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [handle, setHandle] = useState<string>(() => readSavedHandle());
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [lastSentAt, setLastSentAt] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [peopleQuery, setPeopleQuery] = useState('');
  const [replyTo, setReplyTo] = useState<{ handle: string; text: string } | null>(null);
  const [activeChannel, setActiveChannel] = useState<ActiveChannel>({ kind: 'general' });

  const feedEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);

  const accountName = firebaseUser ? extractChatDisplayName(firebaseUser) : '';

  const activeParticipantsCount = useMemo(() => {
    const names = new Set<string>();
    for (const m of messages) {
      if (m.handle) names.add(m.handle.toLowerCase());
    }
    return names.size;
  }, [messages]);

  // Merge userDirectory with active #general speakers so any speaker can be messaged directly
  const peopleList = useMemo(() => {
    const map = new Map<string, { uid: string; handle: string; lastSeen: number }>();
    for (const u of directoryUsers) {
      if (!u.uid || (firebaseUser && u.uid === firebaseUser.uid)) continue;
      map.set(u.uid, {
        uid: u.uid,
        handle: censorHandle(u.handle),
        lastSeen: u.updatedAtMs,
      });
    }
    for (const m of messages) {
      if (!m.authorUid || (firebaseUser && m.authorUid === firebaseUser.uid)) continue;
      const prev = map.get(m.authorUid);
      if (!prev || m.createdAtMs > prev.lastSeen) {
        map.set(m.authorUid, {
          uid: m.authorUid,
          handle: censorHandle(m.handle),
          lastSeen: m.createdAtMs,
        });
      }
    }
    const q = peopleQuery.trim().toLowerCase();
    const list = Array.from(map.values()).sort((a, b) => b.lastSeen - a.lastSeen);
    return q ? list.filter((p) => p.handle.toLowerCase().includes(q)) : list;
  }, [directoryUsers, messages, firebaseUser, peopleQuery]);

  useEffect(() => {
    if (firebaseUser && accountName && !handle) {
      const clean = censorHandle(accountName);
      setHandle(clean);
      try {
        localStorage.setItem(HANDLE_STORAGE_KEY, clean);
      } catch {
        // ignore
      }
    }
  }, [firebaseUser, accountName, handle]);

  useEffect(() => {
    if (!firebaseUser && activeChannel.kind === 'dm') {
      setActiveChannel({ kind: 'general' });
      onSelectDmThread?.(null);
    }
  }, [firebaseUser, activeChannel.kind, onSelectDmThread]);

  const displayedCount =
    activeChannel.kind === 'general' ? messages.length : dmMessages.length;

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [displayedCount, activeChannel.kind, activeDmThreadId]);

  useEffect(() => {
    if (!lastSentAt) return;
    const id = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current - lastSentAt >= COOLDOWN_MS) {
        window.clearInterval(id);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [lastSentAt]);

  const cooldownRemainingMs = Math.max(0, COOLDOWN_MS - (nowMs - lastSentAt));

  const handleSaveHandle = (next: string) => {
    const trimmed = next.slice(0, 24);
    setHandle(trimmed);
    setErrorMsg(null);
    try {
      localStorage.setItem(HANDLE_STORAGE_KEY, trimmed);
    } catch {
      // ignore
    }
    if (trimmed.trim() && firebaseUser) {
      onUpdateDisplayHandle?.(censorHandle(trimmed));
    }
  };

  const openGeneralRoom = () => {
    setActiveChannel({ kind: 'general' });
    setErrorMsg(null);
    setMobileRailOpen(false);
    onSelectDmThread?.(null);
  };

  const openDirectMessage = (targetUid: string, targetHandle: string) => {
    setErrorMsg(null);
    if (!firebaseUser) {
      setErrorMsg('Log in or sign up below to open Direct Messages.');
      return;
    }
    if (!targetUid || targetUid === firebaseUser.uid) {
      return;
    }
    const threadId = buildDmThreadId(firebaseUser.uid, targetUid);
    setActiveChannel({
      kind: 'dm',
      uid: targetUid,
      handle: censorHandle(targetHandle),
      threadId,
    });
    setReplyTo(null);
    setMobileRailOpen(false);
    onSelectDmThread?.(threadId);
    window.setTimeout(() => composerRef.current?.focus(), 40);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setAuthBusy(true);
    try {
      if (authMode === 'signup') {
        await onSignUpUser(username, password);
      } else {
        await onSignInUser(username, password);
      }
      const cleanName = censorHandle(username.trim().slice(0, 24));
      if (cleanName) {
        handleSaveHandle(cleanName);
      }
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (activeChannel.kind === 'general' && chatLocked && !isCloudAdmin) {
      setErrorMsg('Chatroom is currently locked by an operator.');
      return;
    }
    if (!firebaseUser) {
      setErrorMsg('Log in or create an account below to send messages.');
      return;
    }
    const cleanHandle = censorHandle(handle.trim() || accountName);
    const rawBody =
      activeChannel.kind === 'general' &&
      replyTo &&
      !draft.trim().toLowerCase().startsWith(`@${replyTo.handle.toLowerCase()}`)
        ? `@${replyTo.handle} ${draft.trim()}`
        : draft.trim();
    const cleanDraft = censorText(rawBody.slice(0, 400));

    if (!cleanHandle) {
      setErrorMsg('Enter a nickname before sending a message.');
      return;
    }
    if (!cleanDraft) {
      setErrorMsg('Message cannot be empty.');
      return;
    }
    if (cooldownRemainingMs > 0) {
      setErrorMsg(`Wait ${(cooldownRemainingMs / 1000).toFixed(1)}s before sending again.`);
      return;
    }

    setSending(true);
    try {
      if (activeChannel.kind === 'dm') {
        if (!onSendDmMessage) {
          throw new Error('Direct messages are unavailable right now.');
        }
        const resolvedThreadId = await onSendDmMessage({
          myHandle: cleanHandle,
          targetUid: activeChannel.uid,
          targetHandle: activeChannel.handle,
          text: cleanDraft,
        });
        onSelectDmThread?.(resolvedThreadId);
      } else {
        await onSendMessage(cleanHandle, cleanDraft);
      }
      setDraft('');
      setReplyTo(null);
      setLastSentAt(Date.now());
      setNowMs(Date.now());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleReplyMention = (msg: ChatMessageItem) => {
    setReplyTo({ handle: censorHandle(msg.handle), text: censorText(msg.text) });
    composerRef.current?.focus();
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(censorText(text));
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((cur) => (cur === msgId ? null : cur)), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const statusText = chatLocked
    ? 'Chat Locked'
    : cloudStatus.connected
      ? 'Live · Connected'
      : 'Connecting...';

  const draftHasFilteredTerms = containsProfanity(draft);

  return (
    <section
      aria-label="Lux Live Chatroom & Direct Messages"
      className="lux-enter flex-1 w-full max-w-[1160px] mx-auto px-4 md:px-8 py-6 flex flex-col gap-4"
    >
      {/* Header & Account Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-tight text-[#F5F3EF]">
              Chat &amp; DMs
            </h2>
            <span className="font-mono-tabular text-[11px] text-[#787882]">
              · {statusText}
            </span>
          </div>
          <p className="text-xs text-[#787882] mt-1">
            Live community room &amp; private 1-on-1 DMs with automatic profanity censorship.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileRailOpen((v) => !v)}
            className="md:hidden lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span>Channels &amp; DMs</span>
          </button>

          {firebaseUser && (
            <>
              <span className="text-xs text-[#A1A1AA] font-mono-tabular">
                @{censorHandle(accountName)}
              </span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Split-Pane Frosted Chat Frame */}
      <div className="lux-card rounded-2xl flex flex-1 min-h-[560px] max-h-[75vh] overflow-hidden relative">
        {/* Left Sidebar: Channels, DM Inbox, People Directory */}
        <aside
          aria-label="Channels and Direct Messages"
          className={`${
            mobileRailOpen
              ? 'flex absolute inset-y-0 left-0 z-20 w-72 bg-[#070a14]/92 backdrop-blur-2xl shadow-2xl'
              : 'hidden'
          } md:flex md:static md:w-64 shrink-0 flex-col border-r border-white/[0.08] bg-white/[0.025]`}
        >
          <div className="px-3.5 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#84858D]">
              Channels
            </span>
            {mobileRailOpen && (
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={() => setMobileRailOpen(false)}
                className="md:hidden w-6 h-6 rounded flex items-center justify-center text-[#84858D] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="p-2 flex flex-col gap-1">
            <button
              type="button"
              onClick={openGeneralRoom}
              className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                activeChannel.kind === 'general'
                  ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                  : 'text-[#D6D2C9] hover:bg-white/[0.06]'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Hash className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">general</span>
              </span>
              <span
                className={`font-mono-tabular text-[10.5px] ${
                  activeChannel.kind === 'general' ? 'opacity-75' : 'text-[#787882]'
                }`}
              >
                {messages.length}
              </span>
            </button>
          </div>

          {/* Direct Messages Section */}
          <div className="px-3.5 pt-3 pb-1.5 flex items-center justify-between border-t border-white/[0.06]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#84858D]">
              Direct Messages
            </span>
            <span className="font-mono-tabular text-[10.5px] text-[#787882]">
              {dmThreads.length}
            </span>
          </div>

          <div className="px-2 pb-2 flex flex-col gap-1 max-h-[168px] overflow-y-auto">
            {!firebaseUser ? (
              <p className="px-2.5 py-2 text-[11px] text-[#787882] leading-snug">
                Sign in below to view and send 1-on-1 DMs.
              </p>
            ) : dmThreads.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-[#787882] leading-snug">
                No DM conversations yet. Pick someone below or click DM on a message.
              </p>
            ) : (
              dmThreads.map((th) => {
                const iAmA = th.uidA === firebaseUser.uid;
                const peerUid = iAmA ? th.uidB : th.uidA;
                const peerHandle = censorHandle(iAmA ? th.handleB : th.handleA);
                const selected =
                  activeChannel.kind === 'dm' && activeChannel.threadId === th.id;

                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => openDirectMessage(peerUid, peerHandle)}
                    className={`w-full rounded-xl px-2.5 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/[0.11] border border-white/[0.12]'
                        : 'hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-[10px] font-semibold shrink-0 ${avatarStyleForHandle(
                        peerHandle,
                      )}`}
                    >
                      {peerHandle.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-[#F4F4F6] truncate">
                        @{peerHandle}
                      </span>
                      <span className="block text-[10.5px] text-[#787882] truncate">
                        {censorText(th.lastMessageText)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Member Directory for Starting New DMs */}
          <div className="px-3.5 pt-3 pb-2 border-t border-white/[0.06] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#84858D]">
                <Users className="w-3 h-3" />
                <span>People</span>
              </span>
              <span className="font-mono-tabular text-[10.5px] text-[#787882]">
                {peopleList.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 bg-black/45 border border-white/[0.07]">
              <Search className="w-3 h-3 text-[#787882] shrink-0" />
              <input
                type="search"
                aria-label="Search members to message"
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Find handle..."
                className="w-full bg-transparent text-[11.5px] text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-3 flex flex-col gap-0.5">
            {peopleList.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-[#787882]">
                {peopleQuery ? 'No matching members.' : 'Other active members appear here.'}
              </p>
            ) : (
              peopleList.slice(0, 24).map((person) => (
                <button
                  key={person.uid}
                  type="button"
                  onClick={() => openDirectMessage(person.uid, person.handle)}
                  className="w-full rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.06] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-md border flex items-center justify-center text-[10px] font-semibold shrink-0 ${avatarStyleForHandle(
                        person.handle,
                      )}`}
                    >
                      {person.handle.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="text-xs text-[#D6D2C9] group-hover:text-white truncate">
                      {person.handle}
                    </span>
                  </div>
                  <Mail className="w-3 h-3 text-[#787882] group-hover:text-[var(--lux-accent)] shrink-0" />
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right Active Conversation Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Channel / DM Bar */}
          <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-white/[0.02]">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#F4F4F6]">
              {activeChannel.kind === 'general' ? (
                <>
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 lux-accent-text" />
                    <span className="font-semibold"># general</span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#787882]">
                    {messages.length} msgs · {activeParticipantsCount} active
                  </span>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 lux-accent-text" />
                    <span className="font-semibold">@{activeChannel.handle}</span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#787882]">
                    Direct Message · Private 1-on-1
                  </span>
                </>
              )}

              <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-emerald-300/90">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Safe Filter · Censored</span>
              </span>

              {isCloudAdmin && (
                <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-sky-300">
                  Operator
                </span>
              )}
            </div>

            {firebaseUser && (
              <div className="flex items-center gap-2">
                <label htmlFor="chat-handle-input" className="text-[11px] text-[#787882]">
                  Display Name
                </label>
                <input
                  id="chat-handle-input"
                  type="text"
                  maxLength={24}
                  value={handle}
                  onChange={(e) => handleSaveHandle(e.target.value)}
                  placeholder={accountName || 'Nickname...'}
                  className="w-36 rounded-lg px-2.5 py-1 bg-black/45 border border-white/[0.08] text-xs text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none focus:border-white/25"
                />
              </div>
            )}
          </div>

          {/* Message Feed */}
          <div
            data-testid="chat-message-feed"
            className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-1"
          >
            {activeChannel.kind === 'general' ? (
              messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 py-12">
                  <p className="text-sm font-medium text-[#F4F4F6]">No messages yet</p>
                  <p className="text-xs text-[#787882]">
                    Start the conversation below. All messages are filtered and update live.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const prev = idx > 0 ? messages[idx - 1] : null;
                  const isGrouped = Boolean(
                    prev &&
                      prev.authorUid === msg.authorUid &&
                      prev.handle === msg.handle &&
                      Math.abs(msg.createdAtMs - prev.createdAtMs) < 150000,
                  );
                  const isMine = Boolean(firebaseUser && msg.authorUid === firebaseUser.uid);
                  const canDelete = isMine || isCloudAdmin;
                  const safeHandle = censorHandle(msg.handle);
                  const safeText = censorText(msg.text);
                  const initials = (safeHandle || '?').slice(0, 2).toUpperCase();

                  return (
                    <div
                      key={msg.id}
                      className={`group relative rounded-xl px-3 py-1.5 hover:bg-white/[0.03] transition-colors flex items-start gap-3 ${
                        isGrouped ? 'mt-0' : 'mt-2.5'
                      }`}
                    >
                      {isGrouped ? (
                        <div className="w-8 shrink-0 text-right pt-0.5">
                          <span className="opacity-0 group-hover:opacity-100 font-mono-tabular text-[10px] text-[#787882] transition-opacity">
                            {formatMessageTime(msg.createdAtMs)}
                          </span>
                        </div>
                      ) : (
                        <div
                          aria-hidden="true"
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5 ${
                            msg.role === 'operator'
                              ? 'bg-white/15 text-white border-white/30'
                              : avatarStyleForHandle(safeHandle)
                          }`}
                        >
                          {initials}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        {!isGrouped && (
                          <div className="flex flex-wrap items-baseline gap-2 mb-0.5">
                            <span
                              className={`text-xs font-semibold ${
                                msg.role === 'operator' ? 'text-white' : 'text-[#F4F4F6]'
                              }`}
                            >
                              {safeHandle}
                            </span>
                            {msg.role === 'operator' && (
                              <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-sky-300">
                                Operator
                              </span>
                            )}
                            <span className="font-mono-tabular text-[10px] text-[#787882]">
                              {formatMessageTime(msg.createdAtMs)}
                            </span>
                          </div>
                        )}

                        <p className="text-[13.5px] text-[#E4E4E7] leading-relaxed break-words">
                          {safeText}
                        </p>
                      </div>

                      {/* Message Hover Actions */}
                      <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1 shrink-0">
                        {firebaseUser && (
                          <button
                            type="button"
                            onClick={() => handleReplyMention(msg)}
                            title={`Reply / Mention @${safeHandle}`}
                            aria-label={`Reply to ${safeHandle}`}
                            className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                          >
                            <CornerUpLeft className="w-3 h-3" />
                          </button>
                        )}
                        {firebaseUser && !isMine && msg.authorUid && (
                          <button
                            type="button"
                            onClick={() => openDirectMessage(msg.authorUid, safeHandle)}
                            title={`Direct Message @${safeHandle}`}
                            aria-label={`Direct Message ${safeHandle}`}
                            className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                          >
                            <Mail className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg.id, safeText)}
                          title="Copy message"
                          aria-label={`Copy message from ${safeHandle}`}
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDeleteMessage(msg.id)}
                            title="Delete message"
                            aria-label={`Delete message from ${safeHandle}`}
                            className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : dmMessages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 py-12">
                <p className="text-sm font-medium text-[#F4F4F6]">
                  Direct conversation with @{activeChannel.handle}
                </p>
                <p className="text-xs text-[#787882]">
                  Private 1-on-1 messages with automatic profanity filtering. Send the first message below.
                </p>
              </div>
            ) : (
              dmMessages.map((dm, idx) => {
                const prev = idx > 0 ? dmMessages[idx - 1] : null;
                const isGrouped = Boolean(
                  prev &&
                    prev.senderUid === dm.senderUid &&
                    Math.abs(dm.createdAtMs - prev.createdAtMs) < 150000,
                );
                const isMine = Boolean(firebaseUser && dm.senderUid === firebaseUser.uid);
                const safeHandle = censorHandle(dm.senderHandle);
                const safeText = censorText(dm.text);
                const initials = (safeHandle || '?').slice(0, 2).toUpperCase();

                return (
                  <div
                    key={dm.id}
                    className={`group relative rounded-xl px-3 py-1.5 hover:bg-white/[0.03] transition-colors flex items-start gap-3 ${
                      isGrouped ? 'mt-0' : 'mt-2.5'
                    }`}
                  >
                    {isGrouped ? (
                      <div className="w-8 shrink-0 text-right pt-0.5">
                        <span className="opacity-0 group-hover:opacity-100 font-mono-tabular text-[10px] text-[#787882] transition-opacity">
                          {formatMessageTime(dm.createdAtMs)}
                        </span>
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5 ${avatarStyleForHandle(
                          safeHandle,
                        )}`}
                      >
                        {initials}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      {!isGrouped && (
                        <div className="flex flex-wrap items-baseline gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-[#F4F4F6]">
                            {safeHandle}
                          </span>
                          <span className="font-mono-tabular text-[10px] text-[#787882]">
                            {formatMessageTime(dm.createdAtMs)}
                          </span>
                        </div>
                      )}
                      <p className="text-[13.5px] text-[#E4E4E7] leading-relaxed break-words">
                        {safeText}
                      </p>
                    </div>

                    <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(dm.id, safeText)}
                        title="Copy message"
                        aria-label={`Copy message from ${safeHandle}`}
                        className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                      >
                        {copiedMsgId === dm.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      {isMine && onDeleteDmMessage && (
                        <button
                          type="button"
                          onClick={() => void onDeleteDmMessage(activeChannel.threadId, dm.id)}
                          title="Delete DM"
                          aria-label="Delete DM"
                          className="lux-btn-ghost w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:text-red-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Auth Gate or Message Composer */}
          <div className="p-3 sm:p-4 border-t border-white/[0.08] bg-white/[0.025] flex flex-col gap-2.5">
            {activeChannel.kind === 'general' && chatLocked && !isCloudAdmin ? (
              <div className="rounded-xl px-3.5 py-2.5 bg-black/40 border border-white/[0.08] flex items-center gap-2 text-xs text-[#A1A1AA]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Chatroom is currently locked by an operator.</span>
              </div>
            ) : !firebaseUser ? (
              <form onSubmit={handleAuthSubmit} className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Chat authentication mode"
                    className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-black/45 border border-white/[0.07]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'login'}
                      onClick={() => {
                        setAuthMode('login');
                        setErrorMsg(null);
                      }}
                      className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                        authMode === 'login'
                          ? 'lux-btn-primary font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
                      }`}
                    >
                      Log In
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'signup'}
                      onClick={() => {
                        setAuthMode('signup');
                        setErrorMsg(null);
                      }}
                      className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                        authMode === 'signup'
                          ? 'lux-btn-primary font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
                      }`}
                    >
                      Sign Up
                    </button>
                  </div>

                  <span className="text-[11px] text-[#787882]">
                    {authMode === 'signup'
                      ? 'Pick a clean handle & password (6+ chars) for live chat & DMs'
                      : 'Sign in with your chatroom handle'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4">
                    <label htmlFor="chat-auth-username" className="sr-only">
                      Username
                    </label>
                    <input
                      id="chat-auth-username"
                      type="text"
                      autoComplete="username"
                      maxLength={24}
                      disabled={authBusy}
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Username"
                      className="w-full rounded-xl px-3.5 py-2 bg-black/45 border border-white/[0.08] text-xs text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none focus:border-white/25"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label htmlFor="chat-auth-password" className="sr-only">
                      Password
                    </label>
                    <input
                      id="chat-auth-password"
                      type="password"
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      disabled={authBusy}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Password (min 6 chars)"
                      className="w-full rounded-xl px-3.5 py-2 bg-black/45 border border-white/[0.08] text-xs text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none focus:border-white/25"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="sm:col-span-3 lux-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {authMode === 'signup' ? (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{authBusy ? 'Creating...' : 'Create Account'}</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{authBusy ? 'Logging in...' : 'Log In'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSendSubmit} className="flex flex-col gap-2">
                {replyTo && activeChannel.kind === 'general' && (
                  <div className="rounded-lg px-3 py-1.5 bg-white/[0.04] border border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#A1A1AA] truncate">
                      Replying to <strong className="text-white">@{replyTo.handle}</strong>:{' '}
                      <span className="text-[#787882]">{replyTo.text}</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Cancel reply"
                      onClick={() => setReplyTo(null)}
                      className="text-[#787882] hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => `${prev}${em}`.slice(0, 400));
                          composerRef.current?.focus();
                        }}
                        className="rounded-md px-1.5 py-0.5 text-xs hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                    {draftHasFilteredTerms && (
                      <span className="ml-2 text-[10.5px] font-mono-tabular text-amber-300/90">
                        Profanity will be censored
                      </span>
                    )}
                  </div>
                  <span className="font-mono-tabular text-[10px] text-[#787882]">
                    {draft.length}/400
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="chat-message-input" className="sr-only">
                    Chat message
                  </label>
                  <input
                    ref={composerRef}
                    id="chat-message-input"
                    type="text"
                    maxLength={400}
                    disabled={sending}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={
                      activeChannel.kind === 'dm'
                        ? `Message @${activeChannel.handle} privately...`
                        : `Message #general as ${censorHandle(handle.trim() || accountName) || 'member'}...`
                    }
                    className="flex-1 rounded-xl px-3.5 py-2.5 bg-black/45 border border-white/[0.08] text-sm text-[#F4F4F6] placeholder:text-[#787882] focus:outline-none focus:border-white/25"
                  />
                  <button
                    type="submit"
                    disabled={sending || cooldownRemainingMs > 0}
                    className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {cooldownRemainingMs > 0
                        ? `${(cooldownRemainingMs / 1000).toFixed(1)}s`
                        : sending
                          ? 'Sending'
                          : 'Send'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {errorMsg && (
              <p role="alert" className="text-xs text-red-400 px-1">
                {errorMsg}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
