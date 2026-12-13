import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../firebase';
import {
  DEFAULT_ADMIN_SITE_CONFIG,
  normalizeAdminSiteConfig,
  type AdminSiteConfig,
} from './adminAuth';
import type { CloudProxyNode, CloudProxyNodeKind } from './proxyEngine';
import {
  mapChatAuthError,
  usernameToSyntheticEmail,
  validateChatPassword,
  validateChatUsername,
} from './chatAuthHelpers';
import { censorHandle, censorText } from './profanityFilter';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'tocktick637@gmail.com';

export interface ChatMessageItem {
  id: string;
  authorUid: string;
  handle: string;
  text: string;
  role: 'member' | 'operator';
  createdAtMs: number;
}

export interface DirectoryUserItem {
  uid: string;
  handle: string;
  updatedAtMs: number;
}

export interface DmThreadItem {
  id: string;
  participants: string[];
  uidA: string;
  uidB: string;
  handleA: string;
  handleB: string;
  lastMessageText: string;
  lastSenderUid: string;
  updatedAtMs: number;
}

export interface DmMessageItem {
  id: string;
  senderUid: string;
  senderHandle: string;
  text: string;
  createdAtMs: number;
}

export interface CloudSyncStatus {
  configured: boolean;
  connected: boolean;
  lastError: string | null;
}

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

export function buildDmThreadId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export function siteConfigDocToAdminConfig(raw: Record<string, unknown>): AdminSiteConfig {
  return normalizeAdminSiteConfig({
    lockdownEnabled: raw.lockdownEnabled,
    lockdownTitle: raw.lockdownTitle,
    lockdownMessage: raw.lockdownMessage,
    announcement: {
      enabled: raw.announcementEnabled,
      text: raw.announcementText,
      tone: raw.announcementTone,
      pinned: raw.announcementPinned,
      dismissible: raw.announcementDismissible,
    },
    features: {
      appsEnabled: raw.appsEnabled,
      gamesEnabled: raw.gamesEnabled,
      chatEnabled: raw.chatEnabled,
      chatLocked: raw.chatLocked,
      settingsEnabled: raw.settingsEnabled,
      aboutBlankEnabled: raw.aboutBlankEnabled,
      disableAds: raw.disableAds,
    },
    cloudProxy: {
      enabled: raw.cloudProxyEnabled,
      corsRelayUrl: raw.cloudRelayUrl,
      wispUrl: raw.cloudWispUrl,
      customProxyUrl: raw.cloudCustomProxyUrl,
    },
    pinnedGameIds: raw.pinnedGameIds,
    disabledGameIds: raw.disabledGameIds,
  });
}

export function adminConfigToFirestorePayload(config: AdminSiteConfig, uid: string) {
  const safe = normalizeAdminSiteConfig(config);
  return {
    lockdownEnabled: safe.lockdownEnabled,
    lockdownTitle: safe.lockdownTitle.trim() || DEFAULT_ADMIN_SITE_CONFIG.lockdownTitle,
    lockdownMessage: safe.lockdownMessage.trim() || DEFAULT_ADMIN_SITE_CONFIG.lockdownMessage,
    announcementEnabled: safe.announcement.enabled,
    announcementText: safe.announcement.text.slice(0, 500),
    announcementTone: safe.announcement.tone,
    announcementPinned: safe.announcement.pinned,
    announcementDismissible: safe.announcement.dismissible,
    appsEnabled: safe.features.appsEnabled,
    gamesEnabled: safe.features.gamesEnabled,
    chatEnabled: safe.features.chatEnabled,
    chatLocked: safe.features.chatLocked,
    settingsEnabled: safe.features.settingsEnabled,
    aboutBlankEnabled: safe.features.aboutBlankEnabled,
    disableAds: safe.features.disableAds,
    pinnedGameIds: safe.pinnedGameIds.slice(0, 100),
    disabledGameIds: safe.disabledGameIds.slice(0, 300),
    cloudProxyEnabled: safe.cloudProxy.enabled,
    cloudRelayUrl: safe.cloudProxy.corsRelayUrl.slice(0, 400),
    cloudWispUrl: safe.cloudProxy.wispUrl.slice(0, 400),
    cloudCustomProxyUrl: safe.cloudProxy.customProxyUrl.slice(0, 400),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
}

export function subscribeFirebaseAuth(
  onChange: (user: User | null) => void,
): Unsubscribe {
  if (!auth) {
    onChange(null);
    return () => {};
  }
  return onAuthStateChanged(auth, onChange);
}

export async function signInWithGooglePopup(): Promise<User | null> {
  if (!auth || !googleProvider) {
    throw new Error('Authentication service is unavailable.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signUpChatUser(usernameRaw: string, password: string): Promise<User> {
  if (!auth) {
    throw new Error('Authentication service is unavailable.');
  }
  const uCheck = validateChatUsername(usernameRaw);
  if (!uCheck.ok) {
    throw new Error(uCheck.error || 'Invalid username.');
  }
  const pCheck = validateChatPassword(password);
  if (!pCheck.ok) {
    throw new Error(pCheck.error || 'Invalid password.');
  }

  const safeHandle = censorHandle(uCheck.username);
  const email = usernameToSyntheticEmail(uCheck.username);
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: safeHandle });
    void upsertUserDirectoryEntry(safeHandle);
    return cred.user;
  } catch (err) {
    throw new Error(mapChatAuthError(err));
  }
}

export async function signInChatUser(usernameRaw: string, password: string): Promise<User> {
  if (!auth) {
    throw new Error('Authentication service is unavailable.');
  }
  const uCheck = validateChatUsername(usernameRaw);
  if (!uCheck.ok) {
    throw new Error(uCheck.error || 'Invalid username.');
  }
  const pCheck = validateChatPassword(password);
  if (!pCheck.ok) {
    throw new Error(pCheck.error || 'Invalid password.');
  }

  const safeHandle = censorHandle(uCheck.username);
  const email = usernameToSyntheticEmail(uCheck.username);
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (!cred.user.displayName) {
      await updateProfile(cred.user, { displayName: safeHandle });
    }
    void upsertUserDirectoryEntry(cred.user.displayName || safeHandle);
    return cred.user;
  } catch (err) {
    throw new Error(mapChatAuthError(err));
  }
}

export async function signOutFirebase(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function checkIsCloudAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  if (!db) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribeSiteConfig(
  onData: (config: AdminSiteConfig | null) => void,
  onStatus?: (status: CloudSyncStatus) => void,
): Unsubscribe {
  if (!db || !isFirebaseConfigured()) {
    onStatus?.({ configured: false, connected: false, lastError: 'Firebase keys not configured' });
    return () => {};
  }

  const ref = doc(db, 'siteConfig', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      onStatus?.({ configured: true, connected: true, lastError: null });
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(siteConfigDocToAdminConfig(snap.data() as Record<string, unknown>));
    },
    (error) => {
      onStatus?.({
        configured: true,
        connected: false,
        lastError: error.message,
      });
      if (error.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.GET, 'siteConfig/global');
      }
    },
  );
}

export async function publishSiteConfigToCloud(config: AdminSiteConfig): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in with your verified Google Admin account to sync changes to Firebase.');
  }
  const ref = doc(db, 'siteConfig', 'global');
  const payload = adminConfigToFirestorePayload(config, auth.currentUser.uid);
  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteConfig/global');
  }
}

export function subscribeProxyNodes(
  onData: (nodes: CloudProxyNode[]) => void,
  includeDisabled = false,
): Unsubscribe {
  if (!db || !isFirebaseConfigured()) {
    onData([]);
    return () => {};
  }

  const colRef = collection(db, 'proxyNodes');
  const q = includeDisabled
    ? query(colRef, limit(50))
    : query(colRef, where('enabled', '==', true), limit(25));

  return onSnapshot(
    q,
    (snap) => {
      const list: CloudProxyNode[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          label: String(data.label ?? 'Proxy Node'),
          kind: (data.kind as CloudProxyNodeKind) || 'cors-relay',
          url: String(data.url ?? ''),
          enabled: Boolean(data.enabled),
          priority: Number(data.priority) || 10,
        };
      });
      list.sort((a, b) => a.priority - b.priority);
      onData(list);
    },
    (error) => {
      if (error.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.LIST, 'proxyNodes');
      }
    },
  );
}

export async function createProxyNodeInCloud(input: {
  label: string;
  kind: CloudProxyNodeKind;
  url: string;
  priority: number;
}): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Connect Google Admin first to add cloud proxy endpoints.');
  }
  const cleanLabel = input.label.trim().slice(0, 60);
  const cleanUrl = input.url.trim().slice(0, 400);
  if (!cleanLabel || !/^(https?|wss?):\/\/.+/i.test(cleanUrl)) {
    throw new Error('Provide a valid label and http(s):// or ws(s):// endpoint URL.');
  }

  try {
    await addDoc(collection(db, 'proxyNodes'), {
      label: cleanLabel,
      kind: input.kind,
      url: cleanUrl,
      enabled: true,
      priority: Math.max(0, Math.min(1000, Math.round(input.priority))),
      createdBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'proxyNodes');
  }
}

export async function toggleProxyNodeInCloud(node: CloudProxyNode): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Connect Google Admin first.');
  }
  const ref = doc(db, 'proxyNodes', node.id);
  try {
    await updateDoc(ref, {
      enabled: !node.enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `proxyNodes/${node.id}`);
  }
}

export async function deleteProxyNodeInCloud(nodeId: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Connect Google Admin first.');
  }
  const ref = doc(db, 'proxyNodes', nodeId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `proxyNodes/${nodeId}`);
  }
}

export function subscribeChatMessages(
  onData: (messages: ChatMessageItem[]) => void,
  onError?: (errMessage: string) => void,
): Unsubscribe {
  if (!db || !isFirebaseConfigured()) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(db, 'chatMessages'),
    orderBy('createdAt', 'desc'),
    limit(60),
  );

  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessageItem[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            authorUid: String(data.authorUid ?? ''),
            handle: censorHandle(String(data.handle ?? 'Guest')),
            text: censorText(String(data.text ?? '')),
            role: (data.role === 'operator' ? 'operator' : 'member') as 'member' | 'operator',
            createdAtMs: timestampToMs(data.createdAt),
          };
        })
        .reverse();
      onData(msgs);
    },
    (error) => {
      onError?.(error.message);
      if (error.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.LIST, 'chatMessages');
      }
    },
  );
}

export async function sendChatMessageToCloud(
  handle: string,
  text: string,
  isOperator: boolean,
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Log in or sign up to post in the live chatroom.');
  }

  const cleanHandle = censorHandle(handle);
  const cleanText = censorText(text.trim().slice(0, 400));
  if (!cleanHandle) {
    throw new Error('Choose a nickname before sending messages.');
  }
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }

  try {
    await addDoc(collection(db, 'chatMessages'), {
      authorUid: auth.currentUser.uid,
      handle: cleanHandle,
      text: cleanText,
      role: isOperator ? 'operator' : 'member',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'chatMessages');
  }
}

export async function deleteChatMessageInCloud(messageId: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in required to delete messages.');
  }
  try {
    await deleteDoc(doc(db, 'chatMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatMessages/${messageId}`);
  }
}

export async function purgeChatMessagesInCloud(messageIds: string[]): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Connect Google Admin first.');
  }
  if (!messageIds.length) return;
  try {
    const batch = writeBatch(db);
    for (const id of messageIds.slice(0, 50)) {
      batch.delete(doc(db, 'chatMessages', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'chatMessages');
  }
}

export async function upsertUserDirectoryEntry(handleRaw: string): Promise<void> {
  if (!db || !auth?.currentUser || !isFirebaseConfigured()) return;
  const uid = auth.currentUser.uid;
  const handle = censorHandle(handleRaw);
  const ref = doc(db, 'userDirectory', uid);
  try {
    await setDoc(ref, {
      uid,
      handle,
      handleLower: handle.toLowerCase(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal if rules haven't been deployed yet on remote project
  }
}

export function subscribeUserDirectory(
  onData: (users: DirectoryUserItem[]) => void,
): Unsubscribe {
  if (!db || !auth?.currentUser || !isFirebaseConfigured()) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'userDirectory'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: DirectoryUserItem[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          uid: String(data.uid ?? d.id),
          handle: censorHandle(String(data.handle ?? 'Member')),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    () => {
      onData([]);
    },
  );
}

export function subscribeDmThreads(
  myUid: string | null,
  onData: (threads: DmThreadItem[]) => void,
): Unsubscribe {
  if (!db || !myUid || !isFirebaseConfigured()) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'dmThreads'),
    where('participants', 'array-contains', myUid),
    limit(40),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DmThreadItem[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          participants: Array.isArray(data.participants)
            ? data.participants.map(String)
            : [],
          uidA: String(data.uidA ?? ''),
          uidB: String(data.uidB ?? ''),
          handleA: censorHandle(String(data.handleA ?? 'Member')),
          handleB: censorHandle(String(data.handleB ?? 'Member')),
          lastMessageText: censorText(String(data.lastMessageText ?? '')),
          lastSenderUid: String(data.lastSenderUid ?? ''),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    () => {
      onData([]);
    },
  );
}

export function subscribeDmMessages(
  threadId: string | null,
  myUid: string | null,
  onData: (messages: DmMessageItem[]) => void,
): Unsubscribe {
  if (!db || !threadId || !myUid || !isFirebaseConfigured()) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'dmThreads', threadId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: DmMessageItem[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            senderUid: String(data.senderUid ?? ''),
            senderHandle: censorHandle(String(data.senderHandle ?? 'Member')),
            text: censorText(String(data.text ?? '')),
            createdAtMs: timestampToMs(data.createdAt),
          };
        })
        .reverse();
      onData(msgs);
    },
    () => {
      onData([]);
    },
  );
}

export async function sendDmMessageToCloud(input: {
  myHandle: string;
  targetUid: string;
  targetHandle: string;
  text: string;
}): Promise<string> {
  if (!db || !auth?.currentUser) {
    throw new Error('Log in or sign up to send direct messages.');
  }
  const myUid = auth.currentUser.uid;
  const targetUid = input.targetUid.trim();
  if (!targetUid || targetUid === myUid) {
    throw new Error('Select another member to message.');
  }

  const cleanText = censorText(input.text.trim().slice(0, 400));
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }

  const safeMyHandle = censorHandle(input.myHandle);
  const safeTargetHandle = censorHandle(input.targetHandle);
  const uidA = myUid < targetUid ? myUid : targetUid;
  const uidB = myUid < targetUid ? targetUid : myUid;
  const handleA = uidA === myUid ? safeMyHandle : safeTargetHandle;
  const handleB = uidB === myUid ? safeMyHandle : safeTargetHandle;
  const threadId = buildDmThreadId(myUid, targetUid);
  const threadRef = doc(db, 'dmThreads', threadId);

  try {
    const existingSnap = await getDoc(threadRef);
    if (!existingSnap.exists()) {
      await setDoc(threadRef, {
        participants: [uidA, uidB],
        uidA,
        uidB,
        handleA,
        handleB,
        lastMessageText: cleanText,
        lastSenderUid: myUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(threadRef, {
        handleA,
        handleB,
        lastMessageText: cleanText,
        lastSenderUid: myUid,
        updatedAt: serverTimestamp(),
      });
    }

    await addDoc(collection(db, 'dmThreads', threadId, 'messages'), {
      senderUid: myUid,
      senderHandle: safeMyHandle,
      text: cleanText,
      createdAt: serverTimestamp(),
    });

    return threadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dmThreads/${threadId}`);
  }
}

export async function deleteDmMessageInCloud(
  threadId: string,
  messageId: string,
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in required to delete messages.');
  }
  try {
    await deleteDoc(doc(db, 'dmThreads', threadId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `dmThreads/${threadId}/messages/${messageId}`);
  }
}
