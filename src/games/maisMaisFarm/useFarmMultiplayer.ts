import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { UserPublic } from '../../types';
import { playFarmSfx } from './sound';
import {
  FarmChatMessageDoc,
  FarmEmoteType,
  FarmPresenceDoc,
  FarmScene,
} from './types';

const STALE_MS = 45_000;
const STEADY_SYNC_MS = 110;

export interface LiveRemotePlayer extends FarmPresenceDoc {
  receivedAtMs: number;
}

interface LocalMoveState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  scene: FarmScene;
  facing: 'left' | 'right';
  moving: boolean;
}

export function useFarmMultiplayer(
  currentUser: UserPublic,
  activeFarmUid: string | null,
  farmReady: boolean
) {
  const [remotePlayers, setRemotePlayers] = useState<FarmPresenceDoc[]>([]);
  const [chatMessages, setChatMessages] = useState<FarmChatMessageDoc[]>([]);

  // High-frequency ref read directly by the 60fps canvas loop (zero React re-render delay)
  const liveRemotePlayersRef = useRef<LiveRemotePlayer[]>([]);

  const lastPosRef = useRef<LocalMoveState>({
    x: 205,
    y: 152,
    tx: 205,
    ty: 152,
    vx: 0,
    vy: 0,
    scene: 'exterior',
    facing: 'right',
    moving: false,
  });
  const localBubbleRef = useRef<{
    emote: FarmEmoteType;
    emoteAtMs: number;
    lastMessage: string;
    lastMessageAtMs: number;
  }>({
    emote: '',
    emoteAtMs: 0,
    lastMessage: '',
    lastMessageAtMs: 0,
  });

  const lastSyncMsRef = useRef<number>(0);
  const currentHostRef = useRef<string | null>(null);
  const docCreatedForHostRef = useRef<string | null>(null);
  const isWritingRef = useRef<boolean>(false);
  const pendingFlushRef = useRef<{ hostUid: string; fullPayload: boolean } | null>(null);
  const prevMetaSigRef = useRef<string>('');

  const flushPresenceNow = useCallback(
    async (hostUid: string, fullPayload: boolean) => {
      if (!hostUid || !farmReady || currentHostRef.current !== hostUid) return;

      if (isWritingRef.current) {
        pendingFlushRef.current = {
          hostUid,
          fullPayload: Boolean(pendingFlushRef.current?.fullPayload || fullPayload),
        };
        return;
      }

      isWritingRef.current = true;
      lastSyncMsRef.current = Date.now();

      const pos = lastPosRef.current;
      const bubble = localBubbleRef.current;
      const x = Math.max(0, Math.min(700, Math.round(pos.x)));
      const y = Math.max(0, Math.min(450, Math.round(pos.y)));
      const tx = Math.max(0, Math.min(700, Math.round(pos.tx)));
      const ty = Math.max(0, Math.min(450, Math.round(pos.ty)));
      const vx = Math.max(-300, Math.min(300, Math.round(pos.vx)));
      const vy = Math.max(-300, Math.min(300, Math.round(pos.vy)));

      const docRef = doc(db, 'farm_profiles', hostUid, 'presence', currentUser.uid);

      try {
        if (!fullPayload && docCreatedForHostRef.current === hostUid) {
          // Lightweight delta update (~150 bytes instead of resending avatarUrl)
          await updateDoc(docRef, {
            x,
            y,
            tx,
            ty,
            vx,
            vy,
            scene: pos.scene,
            facing: pos.facing,
            moving: pos.moving,
            updatedAt: serverTimestamp(),
          });
        } else {
          const payload: Omit<FarmPresenceDoc, 'updatedAt'> & {
            updatedAt: ReturnType<typeof serverTimestamp>;
          } = {
            uid: currentUser.uid,
            farmHostUid: hostUid,
            username: currentUser.username,
            displayName: currentUser.displayName,
            avatarUrl: currentUser.avatarUrl,
            x,
            y,
            tx,
            ty,
            vx,
            vy,
            scene: pos.scene,
            facing: pos.facing,
            moving: pos.moving,
            emote: bubble.emote,
            emoteAtMs: Math.max(0, Math.round(bubble.emoteAtMs)),
            lastMessage: bubble.lastMessage.slice(0, 120),
            lastMessageAtMs: Math.max(0, Math.round(bubble.lastMessageAtMs)),
            updatedAt: serverTimestamp(),
          };
          await setDoc(docRef, payload);
          docCreatedForHostRef.current = hostUid;
        }
      } catch (err) {
        // Fallback to full setDoc if doc didn't exist yet when trying updateDoc
        const code = (err as { code?: string })?.code;
        if (!fullPayload && (code === 'not-found' || String(err).includes('No document to update'))) {
          docCreatedForHostRef.current = null;
          pendingFlushRef.current = { hostUid, fullPayload: true };
        } else if (currentHostRef.current === hostUid) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `farm_profiles/${hostUid}/presence/${currentUser.uid}`
          );
        }
      } finally {
        isWritingRef.current = false;
        const queued = pendingFlushRef.current;
        pendingFlushRef.current = null;
        if (queued && queued.hostUid === currentHostRef.current) {
          void flushPresenceNow(queued.hostUid, queued.fullPayload);
        }
      }
    },
    [currentUser, farmReady]
  );

  // Manage presence lifecycle on the currently viewed farm
  useEffect(() => {
    if (!activeFarmUid || !farmReady) return;
    currentHostRef.current = activeFarmUid;
    docCreatedForHostRef.current = null;
    pendingFlushRef.current = null;
    liveRemotePlayersRef.current = [];
    prevMetaSigRef.current = '';

    void flushPresenceNow(activeFarmUid, true);

    const heartbeat = setInterval(() => {
      void flushPresenceNow(activeFarmUid, false);
    }, 10_000);

    const onPageHide = () => {
      void deleteDoc(doc(db, 'farm_profiles', activeFarmUid, 'presence', currentUser.uid)).catch(
        () => {}
      );
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('pagehide', onPageHide);
      if (currentHostRef.current === activeFarmUid) {
        currentHostRef.current = null;
      }
      docCreatedForHostRef.current = null;
      pendingFlushRef.current = null;
      void deleteDoc(doc(db, 'farm_profiles', activeFarmUid, 'presence', currentUser.uid)).catch(
        () => {}
      );
    };
  }, [activeFarmUid, farmReady, currentUser.uid, flushPresenceNow]);

  // Listen to live players on active farm
  useEffect(() => {
    if (!activeFarmUid || !farmReady) {
      liveRemotePlayersRef.current = [];
      setRemotePlayers([]);
      return;
    }

    const q = query(
      collection(db, 'farm_profiles', activeFarmUid, 'presence'),
      where('farmHostUid', '==', activeFarmUid),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const fresh: LiveRemotePlayer[] = [];
        for (const d of snap.docs) {
          const p = d.data() as FarmPresenceDoc;
          if (p.uid === currentUser.uid) continue;
          const updatedMs = p.updatedAt?.toMillis();
          if (updatedMs && now - updatedMs > STALE_MS) continue;
          fresh.push({ ...p, receivedAtMs: now });
        }
        // Always update ref immediately for 60fps canvas without React lag
        liveRemotePlayersRef.current = fresh;

        // Only trigger React state update when player list or bubbles change (not on raw movement ticks)
        const metaSig = fresh
          .map((p) => `${p.uid}|${p.displayName}|${p.emoteAtMs}|${p.lastMessageAtMs}`)
          .join(';');
        if (metaSig !== prevMetaSigRef.current) {
          prevMetaSigRef.current = metaSig;
          setRemotePlayers(fresh);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `farm_profiles/${activeFarmUid}/presence`);
      }
    );
    return () => unsub();
  }, [activeFarmUid, farmReady, currentUser.uid]);

  // Listen to live chat on active farm
  useEffect(() => {
    if (!activeFarmUid || !farmReady) {
      setChatMessages([]);
      return;
    }

    const q = query(
      collection(db, 'farm_profiles', activeFarmUid, 'chat'),
      where('farmHostUid', '==', activeFarmUid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FarmChatMessageDoc, 'id'>),
        }));
        list.sort(
          (a, b) => (a.createdAt?.toMillis() || Date.now()) - (b.createdAt?.toMillis() || Date.now())
        );
        setChatMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `farm_profiles/${activeFarmUid}/chat`);
      }
    );
    return () => unsub();
  }, [activeFarmUid, farmReady]);

  // Sync farmer position + target/velocity + scene updates from 60fps loop
  const syncLocalMovement = useCallback(
    (
      x: number,
      y: number,
      facing: 'left' | 'right',
      moving: boolean,
      tx: number,
      ty: number,
      vx: number,
      vy: number,
      scene: FarmScene = 'exterior'
    ) => {
      const prev = lastPosRef.current;
      const stateChanged =
        scene !== prev.scene ||
        moving !== prev.moving ||
        facing !== prev.facing ||
        Math.hypot(tx - prev.tx, ty - prev.ty) >= 8 ||
        Math.hypot(vx - prev.vx, vy - prev.vy) >= 35;

      const movedEnough = Math.hypot(x - prev.x, y - prev.y) >= 3;
      lastPosRef.current = { x, y, tx, ty, vx, vy, scene, facing, moving };

      if (!activeFarmUid) return;
      if (!stateChanged && !movedEnough) return;

      const now = Date.now();
      if (stateChanged || now - lastSyncMsRef.current >= STEADY_SYNC_MS) {
        void flushPresenceNow(activeFarmUid, false);
      }
    },
    [activeFarmUid, flushPresenceNow]
  );

  const sendFarmChatMessage = useCallback(
    async (rawText: string, kind: 'chat' | 'emote' | 'action' = 'chat') => {
      if (!activeFarmUid || !farmReady) return;
      const text = rawText.trim().slice(0, 240);
      if (!text) return;

      const now = Date.now();
      localBubbleRef.current = {
        ...localBubbleRef.current,
        lastMessage: text.slice(0, 120),
        lastMessageAtMs: now,
      };
      void flushPresenceNow(activeFarmUid, true);
      playFarmSfx('click');

      try {
        await addDoc(collection(db, 'farm_profiles', activeFarmUid, 'chat'), {
          farmHostUid: activeFarmUid,
          senderUid: currentUser.uid,
          senderName: currentUser.displayName,
          senderAvatarUrl: currentUser.avatarUrl,
          text,
          kind,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `farm_profiles/${activeFarmUid}/chat`);
      }
    },
    [activeFarmUid, farmReady, currentUser, flushPresenceNow]
  );

  const sendFarmEmote = useCallback(
    async (emote: FarmEmoteType, chatLabel?: string) => {
      if (!activeFarmUid || !farmReady) return;
      const now = Date.now();
      localBubbleRef.current = {
        ...localBubbleRef.current,
        emote,
        emoteAtMs: now,
      };
      playFarmSfx('sparkle');
      await flushPresenceNow(activeFarmUid, true);

      if (chatLabel) {
        try {
          await addDoc(collection(db, 'farm_profiles', activeFarmUid, 'chat'), {
            farmHostUid: activeFarmUid,
            senderUid: currentUser.uid,
            senderName: currentUser.displayName,
            senderAvatarUrl: currentUser.avatarUrl,
            text: chatLabel.slice(0, 240),
            kind: 'emote',
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `farm_profiles/${activeFarmUid}/chat`);
        }
      }
    },
    [activeFarmUid, farmReady, currentUser, flushPresenceNow]
  );

  const localSpeech = useMemo(() => {
    const b = localBubbleRef.current;
    return {
      emote: b.emote,
      emoteAtMs: b.emoteAtMs,
      lastMessage: b.lastMessage,
      lastMessageAtMs: b.lastMessageAtMs,
    };
  }, [remotePlayers, chatMessages]);

  return {
    remotePlayers,
    liveRemotePlayersRef,
    chatMessages,
    localSpeech,
    syncLocalMovement,
    sendFarmChatMessage,
    sendFarmEmote,
  };
}
