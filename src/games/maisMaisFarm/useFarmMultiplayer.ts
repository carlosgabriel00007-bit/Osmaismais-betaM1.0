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
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { UserPublic } from '../../types';
import { playFarmSfx } from './sound';
import {
  FarmChatMessageDoc,
  FarmEmoteType,
  FarmPresenceDoc,
} from './types';

const STALE_MS = 45_000;

export function useFarmMultiplayer(
  currentUser: UserPublic,
  activeFarmUid: string | null,
  farmReady: boolean
) {
  const [rawPresence, setRawPresence] = useState<FarmPresenceDoc[]>([]);
  const [chatMessages, setChatMessages] = useState<FarmChatMessageDoc[]>([]);

  const lastPosRef = useRef<{ x: number; y: number; facing: 'left' | 'right'; moving: boolean }>({
    x: 205,
    y: 152,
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

  const pushPresence = useCallback(
    async (hostUid: string, force = false) => {
      if (!hostUid || !farmReady) return;
      const now = Date.now();
      if (!force && now - lastSyncMsRef.current < 280) return;
      lastSyncMsRef.current = now;

      const pos = lastPosRef.current;
      const bubble = localBubbleRef.current;
      const payload: Omit<FarmPresenceDoc, 'updatedAt'> & { updatedAt: ReturnType<typeof serverTimestamp> } = {
        uid: currentUser.uid,
        farmHostUid: hostUid,
        username: currentUser.username,
        displayName: currentUser.displayName,
        avatarUrl: currentUser.avatarUrl,
        x: Math.max(0, Math.min(700, Math.round(pos.x))),
        y: Math.max(0, Math.min(450, Math.round(pos.y))),
        facing: pos.facing,
        moving: pos.moving,
        emote: bubble.emote,
        emoteAtMs: Math.max(0, Math.round(bubble.emoteAtMs)),
        lastMessage: bubble.lastMessage.slice(0, 120),
        lastMessageAtMs: Math.max(0, Math.round(bubble.lastMessageAtMs)),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'farm_profiles', hostUid, 'presence', currentUser.uid), payload);
      } catch (err) {
        // Ignore transient write errors when switching rooms quickly
        if (currentHostRef.current === hostUid) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `farm_profiles/${hostUid}/presence/${currentUser.uid}`
          );
        }
      }
    },
    [currentUser, farmReady]
  );

  // Manage presence lifecycle on the currently viewed farm
  useEffect(() => {
    if (!activeFarmUid || !farmReady) return;
    currentHostRef.current = activeFarmUid;

    void pushPresence(activeFarmUid, true);

    const heartbeat = setInterval(() => {
      void pushPresence(activeFarmUid, true);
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
      void deleteDoc(doc(db, 'farm_profiles', activeFarmUid, 'presence', currentUser.uid)).catch(
        () => {}
      );
    };
  }, [activeFarmUid, farmReady, currentUser.uid, pushPresence]);

  // Listen to live players on active farm
  useEffect(() => {
    if (!activeFarmUid || !farmReady) {
      setRawPresence([]);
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
        setRawPresence(snap.docs.map((d) => d.data() as FarmPresenceDoc));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `farm_profiles/${activeFarmUid}/presence`);
      }
    );
    return () => unsub();
  }, [activeFarmUid, farmReady]);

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
        list.sort((a, b) => (a.createdAt?.toMillis() || Date.now()) - (b.createdAt?.toMillis() || Date.now()));
        setChatMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `farm_profiles/${activeFarmUid}/chat`);
      }
    );
    return () => unsub();
  }, [activeFarmUid, farmReady]);

  // Sync farmer position updates from 60fps loop (throttled)
  const syncLocalMovement = useCallback(
    (x: number, y: number, facing: 'left' | 'right', moving: boolean) => {
      const prev = lastPosRef.current;
      const movedEnough = Math.hypot(x - prev.x, y - prev.y) >= 3 || moving !== prev.moving || facing !== prev.facing;
      lastPosRef.current = { x, y, facing, moving };
      if (!activeFarmUid || !movedEnough) return;
      // Push immediate stop when arriving/halting or throttled while walking
      void pushPresence(activeFarmUid, !moving && prev.moving);
    },
    [activeFarmUid, pushPresence]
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
      void pushPresence(activeFarmUid, true);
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
    [activeFarmUid, farmReady, currentUser, pushPresence]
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
      await pushPresence(activeFarmUid, true);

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
    [activeFarmUid, farmReady, currentUser, pushPresence]
  );

  const remotePlayers = useMemo(() => {
    const now = Date.now();
    return rawPresence.filter((p) => {
      if (p.uid === currentUser.uid) return false;
      const updatedMs = p.updatedAt?.toMillis();
      if (updatedMs && now - updatedMs > STALE_MS) return false;
      return true;
    });
  }, [rawPresence, currentUser.uid]);

  const localSpeech = useMemo(() => {
    const b = localBubbleRef.current;
    return {
      emote: b.emote,
      emoteAtMs: b.emoteAtMs,
      lastMessage: b.lastMessage,
      lastMessageAtMs: b.lastMessageAtMs,
    };
  }, [rawPresence, chatMessages]);

  return {
    remotePlayers,
    chatMessages,
    localSpeech,
    syncLocalMovement,
    sendFarmChatMessage,
    sendFarmEmote,
  };
}
