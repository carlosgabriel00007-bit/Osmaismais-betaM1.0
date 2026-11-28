import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bell,
  Compass,
  Gamepad2,
  Home,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ActiveTab,
  BOOTSTRAP_ADMIN_EMAIL,
  ClubConfig,
  Conversation,
  Friendship,
  NotificationItem,
  Post,
  Story,
  UserPrivate,
  UserPublic,
} from './types';
import { ASSET_DEFAULT_COVER } from './utils/image';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthGate } from './components/AuthGate';
import { ExploreFriendsView } from './components/ExploreFriendsView';
import { FeedView } from './components/FeedView';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { AppErrorBoundary, MemberAvatar, Y2KStar } from './components/Y2KStar';
import { GamesHubView } from './games/GamesHubView';
import { MaisMaisFarmGame } from './games/maisMaisFarm/MaisMaisFarmGame';

function MainApp() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [currentUserPrivate, setCurrentUserPrivate] = useState<UserPrivate | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [members, setMembers] = useState<UserPublic[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [clubConfig, setClubConfig] = useState<ClubConfig | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [activeGame, setActiveGame] = useState<'mais-mais-farm' | null>(null);
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [chatTargetUid, setChatTargetUid] = useState<string | null>(null);
  const [quickSearch, setQuickSearch] = useState('');
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  const handleLaunchMaisMaisFarm = () => {
    if (typeof document !== 'undefined' && document.fullscreenEnabled && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    setActiveGame('mais-mais-farm');
  };

  // Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setCurrentUser(null);
        setCurrentUserPrivate(null);
        setProfileLoaded(false);
      }
    });
    return () => unsub();
  }, []);

  const refreshAuthUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setAuthUser({ ...auth.currentUser } as User);
  };

  const [adminBannerMsg, setAdminBannerMsg] = useState<string | null>(null);
  const [adminActionBusy, setAdminActionBusy] = useState(false);

  // Current user profile & private doc listeners
  useEffect(() => {
    if (!authReady || !authUser) {
      setProfileLoaded(true);
      return;
    }

    setProfileLoaded(false);
    const unsubPub = onSnapshot(
      doc(db, 'users_public', authUser.uid),
      (snap) => {
        setCurrentUser(snap.exists() ? (snap.data() as UserPublic) : null);
        setProfileLoaded(true);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users_public/${authUser.uid}`);
      }
    );

    const unsubPriv = onSnapshot(
      doc(db, 'users_private', authUser.uid),
      (snap) => {
        setCurrentUserPrivate(snap.exists() ? (snap.data() as UserPrivate) : null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users_private/${authUser.uid}`);
      }
    );

    return () => {
      unsubPub();
      unsubPriv();
    };
  }, [authReady, authUser?.uid]);

  // Derived friend & block sets
  const friendUids = useMemo(() => {
    if (!currentUser) return [];
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => f.users.find((u) => u !== currentUser.uid) || '')
      .filter(Boolean);
  }, [friendships, currentUser?.uid]);

  const blockedUids = useMemo(() => {
    if (!currentUser) return [];
    return friendships
      .filter((f) => f.status === 'blocked')
      .map((f) => f.users.find((u) => u !== currentUser.uid) || '')
      .filter(Boolean);
  }, [friendships, currentUser?.uid]);

  // Real-time club data listeners (index-free queries sorted in memory)
  useEffect(() => {
    if (!authReady || !authUser || !currentUser || currentUser.status !== 'active') {
      return;
    }

    const uid = currentUser.uid;
    const isBootstrap = authUser.email === BOOTSTRAP_ADMIN_EMAIL && authUser.emailVerified;

    // Members
    const membersQ = isBootstrap
      ? query(collection(db, 'users_public'), limit(200))
      : query(collection(db, 'users_public'), where('status', '==', 'active'), limit(200));

    const unsubMembers = onSnapshot(
      membersQ,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as UserPublic));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users_public')
    );

    // Club Config
    const unsubConfig = onSnapshot(
      doc(db, 'club_config', 'main'),
      (snap) => {
        setClubConfig(snap.exists() ? (snap.data() as ClubConfig) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'club_config/main')
    );

    // Friendships (scoped strictly to current user)
    const friendsQ = query(
      collection(db, 'friendships'),
      where('users', 'array-contains', uid)
    );
    const unsubFriends = onSnapshot(
      friendsQ,
      (snap) => {
        setFriendships(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Friendship, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
    );

    // Conversations (scoped strictly to current user, sorted in memory)
    const convQ = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', uid),
      limit(80)
    );
    const unsubConv = onSnapshot(
      convQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Conversation, 'id'>),
        }));
        list.sort((a, b) => (b.lastMessageAt?.toMillis() || 0) - (a.lastMessageAt?.toMillis() || 0));
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    // Notifications (scoped strictly to recipientId == uid, sorted in memory)
    const notifQ = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      limit(80)
    );
    const unsubNotif = onSnapshot(
      notifQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    // Posts (merged across club, author, and friendUids without composite indexes)
    const postBuckets = new Map<string, Map<string, Post>>();
    const syncPosts = () => {
      const merged = new Map<string, Post>();
      postBuckets.forEach((bucket) => {
        bucket.forEach((p, id) => merged.set(id, p));
      });
      const list = Array.from(merged.values());
      list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      setPosts(list);
    };

    const postUnsubs: Array<() => void> = [];
    if (isBootstrap) {
      const allPostsQ = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(100));
      postUnsubs.push(
        onSnapshot(
          allPostsQ,
          (snap) => {
            const bucket = new Map<string, Post>();
            snap.docs.forEach((d) =>
              bucket.set(d.id, { id: d.id, ...(d.data() as Omit<Post, 'id'>) })
            );
            postBuckets.set('all', bucket);
            syncPosts();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
        )
      );
    } else {
      const queries = [
        { key: 'club', q: query(collection(db, 'posts'), where('visibility', '==', 'club'), limit(70)) },
        { key: 'mine', q: query(collection(db, 'posts'), where('authorId', '==', uid), limit(50)) },
        { key: 'friends', q: query(collection(db, 'posts'), where('friendUids', 'array-contains', uid), limit(50)) },
      ];
      queries.forEach(({ key, q }) => {
        postUnsubs.push(
          onSnapshot(
            q,
            (snap) => {
              const bucket = new Map<string, Post>();
              snap.docs.forEach((d) =>
                bucket.set(d.id, { id: d.id, ...(d.data() as Omit<Post, 'id'>) })
              );
              postBuckets.set(key, bucket);
              syncPosts();
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
          )
        );
      });
    }

    // Stories (merged across club, author, and friendUids without composite indexes)
    const storyBuckets = new Map<string, Map<string, Story>>();
    const syncStories = () => {
      const merged = new Map<string, Story>();
      storyBuckets.forEach((bucket) => {
        bucket.forEach((s, id) => merged.set(id, s));
      });
      const list = Array.from(merged.values());
      list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      setStories(list);
    };

    const storyUnsubs: Array<() => void> = [];
    if (isBootstrap) {
      const allStoriesQ = query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(60));
      storyUnsubs.push(
        onSnapshot(
          allStoriesQ,
          (snap) => {
            const bucket = new Map<string, Story>();
            snap.docs.forEach((d) =>
              bucket.set(d.id, { id: d.id, ...(d.data() as Omit<Story, 'id'>) })
            );
            storyBuckets.set('all', bucket);
            syncStories();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
        )
      );
    } else {
      const sQueries = [
        { key: 'club', q: query(collection(db, 'stories'), where('visibility', '==', 'club'), limit(40)) },
        { key: 'mine', q: query(collection(db, 'stories'), where('authorId', '==', uid), limit(25)) },
        { key: 'friends', q: query(collection(db, 'stories'), where('friendUids', 'array-contains', uid), limit(30)) },
      ];
      sQueries.forEach(({ key, q }) => {
        storyUnsubs.push(
          onSnapshot(
            q,
            (snap) => {
              const bucket = new Map<string, Story>();
              snap.docs.forEach((d) =>
                bucket.set(d.id, { id: d.id, ...(d.data() as Omit<Story, 'id'>) })
              );
              storyBuckets.set(key, bucket);
              syncStories();
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
          )
        );
      });
    }

    return () => {
      unsubMembers();
      unsubConfig();
      unsubFriends();
      unsubConv();
      unsubNotif();
      postUnsubs.forEach((u) => u());
      storyUnsubs.forEach((u) => u());
    };
  }, [authReady, authUser?.uid, authUser?.emailVerified, authUser?.email, currentUser?.uid, currentUser?.status]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const unreadMessagesCount = conversations.filter((c) =>
    currentUser ? c.unreadBy.includes(currentUser.uid) : false
  ).length;
  const pendingFriendRequests = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === currentUser?.uid
  );

  const openProfile = (uid: string) => {
    setViewedProfileUid(uid);
    setActiveTab('profile');
  };

  const startChat = (uid: string) => {
    setChatTargetUid(uid);
    setActiveTab('messages');
  };

  const handleNavigateFromNotification = (item: NotificationItem) => {
    if (item.type === 'message') {
      startChat(item.actorId);
    } else if (item.type === 'friend_request' || item.type === 'friend_accept' || item.type === 'star') {
      openProfile(item.actorId);
    } else {
      setActiveTab('feed');
    }
  };

  // Loading Splash
  if (!authReady || (authUser && !profileLoaded)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="y2k-chrome-surface rounded-3xl px-8 py-6 flex items-center gap-3">
          <Y2KStar className="w-6 h-6 text-[#0066FF] animate-spin" />
          <span className="font-display font-bold text-[#0B1730]">Conectando ao clube...</span>
        </div>
      </div>
    );
  }

  // Auth / Onboarding Gate (no blocking on email verification)
  if (!authUser || !currentUser) {
    return (
      <AuthGate
        authUser={authUser}
        needsOnboarding={Boolean(authUser && !currentUser)}
        onOnboardingComplete={() => setActiveTab('feed')}
        onRefreshUser={refreshAuthUser}
      />
    );
  }

  // Suspended Member Screen
  if (currentUser.status === 'suspended') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="y2k-chrome-surface max-w-md w-full rounded-3xl p-6 text-center space-y-4">
          <h2 className="text-xl font-display font-bold text-[#0B1730]">Conta Suspensa</h2>
          <p className="text-sm text-[#475569]">
            Sua conta foi suspensa temporariamente pelo administrador do clube OS MAIS MAIS.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="y2k-silver-btn px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
          >
            Sair da conta
          </button>
        </div>
      </div>
    );
  }

  const quickFilteredMembers = members
    .filter((m) => m.uid !== currentUser.uid && m.status === 'active' && !blockedUids.includes(m.uid))
    .filter((m) => {
      const q = quickSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q)
      );
    })
    .slice(0, 6);

  const acceptQuickRequest = async (f: Friendship) => {
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      batch.update(doc(db, 'friendships', f.id), {
        status: 'accepted',
        updatedAt: now,
      });
      batch.set(doc(collection(db, 'notifications')), {
        recipientId: f.requesterId,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorAvatarUrl: currentUser.avatarUrl,
        type: 'friend_accept',
        targetId: currentUser.uid,
        previewText: `${currentUser.displayName} aceitou seu pedido de amizade`,
        read: false,
        createdAt: now,
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `friendships/${f.id}`);
    }
  };

  const handleActivateBootstrapAdmin = async () => {
    if (!authUser || adminActionBusy) return;
    setAdminActionBusy(true);
    setAdminBannerMsg(null);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      batch.set(
        doc(db, 'admins', authUser.uid),
        {
          uid: authUser.uid,
          email: authUser.email || BOOTSTRAP_ADMIN_EMAIL,
          grantedBy: authUser.uid,
          createdAt: now,
        },
        { merge: true }
      );
      batch.update(doc(db, 'users_public', authUser.uid), {
        role: 'admin',
        updatedAt: now,
      });
      batch.set(
        doc(db, 'club_config', 'main'),
        {
          clubName: clubConfig?.clubName || 'OS MAIS MAIS',
          announcement:
            clubConfig?.announcement ||
            'Bem-vindo ao clube privado OS MAIS MAIS. Respeite os membros e aproveite o espaço.',
          allowMemberPosts: clubConfig?.allowMemberPosts ?? true,
          updatedByUid: authUser.uid,
          updatedAt: now,
        },
        { merge: true }
      );
      await batch.commit();
      setActiveTab('admin');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${authUser.uid}`);
    } finally {
      setAdminActionBusy(false);
    }
  };

  const canUseAdminPanel = currentUser.role === 'admin' && authUser.emailVerified;
  const isBootstrapUnverified =
    authUser.email === BOOTSTRAP_ADMIN_EMAIL && !authUser.emailVerified;
  const isBootstrapNeedsActivation =
    authUser.email === BOOTSTRAP_ADMIN_EMAIL &&
    authUser.emailVerified &&
    currentUser.role !== 'admin';

  return (
    <div className="min-h-screen flex flex-col pb-20 lg:pb-8">
      {/* Top Bar — 3-Zone Contract on Desktop + Compact Mobile Header */}
      <header className="sticky top-0 z-40 y2k-silver-bar border-b">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="flex items-center gap-2 text-[#0B1730] font-display font-bold text-lg tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Y2KStar className="w-5 h-5 text-[#0066FF]" />
            <span>{clubConfig?.clubName || 'OS MAIS MAIS'}</span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={() => setActiveTab('feed')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B1730] ${
                activeTab === 'feed' ? 'text-[#0066FF] font-semibold' : ''
              }`}
            >
              Feed
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B1730] ${
                activeTab === 'explore' ? 'text-[#0066FF] font-semibold' : ''
              }`}
            >
              Explorar{pendingFriendRequests.length > 0 ? ` (${pendingFriendRequests.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('games')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B1730] flex items-center gap-1.5 ${
                activeTab === 'games' ? 'text-[#0066FF] font-semibold' : ''
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <span>Jogos</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B1730] ${
                activeTab === 'messages' ? 'text-[#0066FF] font-semibold' : ''
              }`}
            >
              Mensagens{unreadMessagesCount > 0 ? ` (${unreadMessagesCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B1730] ${
                activeTab === 'notifications' ? 'text-[#0066FF] font-semibold' : ''
              }`}
            >
              Notificações{unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}
            </button>
            {canUseAdminPanel && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0B1730] ${
                  activeTab === 'admin' ? 'text-[#0066FF] font-semibold' : ''
                }`}
              >
                Painel Admin
              </button>
            )}
          </nav>

          {/* Zone 3: Single Primary CTA on Desktop + Mobile Notifications/Admin */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="lg:hidden relative w-10 h-10 rounded-xl hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
              aria-label="Notificações"
            >
              <Bell className="w-5 h-5 text-[#0B1730]" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#0066FF]" />
              )}
            </button>

            {canUseAdminPanel && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="lg:hidden w-10 h-10 rounded-xl hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
                aria-label="Painel Admin"
              >
                <ShieldCheck className="w-5 h-5 text-[#0066FF]" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab('feed');
                setTimeout(() => composerInputRef.current?.focus(), 60);
              }}
              className="y2k-glossy-btn px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer min-h-[38px]"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Post</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-20">
          <div className="y2k-chrome-surface rounded-2xl overflow-hidden">
            <div className="h-20 bg-[#CBD5E1] relative">
              <img
                src={currentUser.coverUrl || ASSET_DEFAULT_COVER}
                alt="Sua capa"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 -mt-9 relative z-10 space-y-3">
              <button
                type="button"
                onClick={() => openProfile(currentUser.uid)}
                className="flex items-end gap-3 text-left cursor-pointer group"
              >
                <div className="p-0.5 bg-white rounded-full shadow">
                  <MemberAvatar
                    src={currentUser.avatarUrl}
                    name={currentUser.displayName}
                    sizeClass="w-14 h-14"
                  />
                </div>
                <div className="pb-0.5 min-w-0">
                  <div className="text-sm font-display font-bold text-[#0B1730] group-hover:text-[#0066FF] truncate">
                    {currentUser.displayName}
                  </div>
                  <div className="text-xs font-mono text-[#64748B] truncate">
                    @{currentUser.username}
                  </div>
                </div>
              </button>

              {currentUser.moodText && (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0066FF]/8 border border-[#0066FF]/20 text-xs text-[#0047CC] font-medium">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#0066FF]" />
                  <span className="truncate">{currentUser.moodText}</span>
                </div>
              )}

              {currentUser.bio && (
                <p className="text-xs text-[#475569] leading-relaxed line-clamp-3">
                  {currentUser.bio}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] text-center">
                <button
                  type="button"
                  onClick={() => setActiveTab('explore')}
                  className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  <div className="text-base font-display font-bold font-mono text-[#0B1730]">
                    {friendUids.length}
                  </div>
                  <div className="text-[11px] text-[#64748B]">Amigos</div>
                </button>
                <button
                  type="button"
                  onClick={() => openProfile(currentUser.uid)}
                  className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  <div className="text-base font-display font-bold font-mono text-[#0B1730]">
                    {posts.filter((p) => p.authorId === currentUser.uid).length}
                  </div>
                  <div className="text-[11px] text-[#64748B]">Posts</div>
                </button>
              </div>

              <div className="flex flex-col gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => openProfile(currentUser.uid)}
                  className="y2k-silver-btn w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#0066FF]" />
                  Meu Perfil & Privacidade
                </button>
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="w-full py-2 px-3 rounded-xl text-xs font-medium text-[#64748B] hover:text-red-600 hover:bg-red-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair da conta
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Center Main Stage */}
        <section className="lg:col-span-6 min-w-0 space-y-4">
          {isBootstrapUnverified && (
            <div className="y2k-chrome-surface rounded-2xl p-4 border border-[#0066FF]/30 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0066FF]">
                <ShieldCheck className="w-4 h-4" />
                <span>Desbloquear Painel Administrativo</span>
              </div>
              <p className="text-xs text-[#334155] leading-relaxed">
                Você entrou com e-mail e senha sem verificação. Para abrir o Painel Admin com segurança, entre usando o botão Google ou confirme o link de verificação no e-mail.
              </p>
              {adminBannerMsg && (
                <p className="text-xs font-medium text-[#0047CC]">{adminBannerMsg}</p>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={adminActionBusy}
                  onClick={async () => {
                    setAdminActionBusy(true);
                    try {
                      await signInWithPopup(auth, googleProvider);
                    } catch {
                      setAdminBannerMsg('Feche e tente novamente ou use o link de verificação.');
                    } finally {
                      setAdminActionBusy(false);
                    }
                  }}
                  className="y2k-glossy-btn px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Entrar com Google
                </button>
                <button
                  type="button"
                  disabled={adminActionBusy}
                  onClick={async () => {
                    setAdminActionBusy(true);
                    try {
                      await sendEmailVerification(authUser);
                      setAdminBannerMsg('Link de verificação enviado (confira o spam também).');
                    } catch {
                      setAdminBannerMsg('Aguarde alguns instantes antes de reenviar.');
                    } finally {
                      setAdminActionBusy(false);
                    }
                  }}
                  className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Enviar link no e-mail
                </button>
                <button
                  type="button"
                  disabled={adminActionBusy}
                  onClick={async () => {
                    setAdminActionBusy(true);
                    await refreshAuthUser();
                    setAdminActionBusy(false);
                  }}
                  className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Já confirmei
                </button>
              </div>
            </div>
          )}

          {isBootstrapNeedsActivation && (
            <div className="y2k-chrome-surface rounded-2xl p-4 border border-[#0066FF]/30 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs text-[#0B1730]">
                <strong>Administrador verificado!</strong> Ative agora seu Painel Admin para gerar códigos de convite.
              </div>
              <button
                type="button"
                disabled={adminActionBusy}
                onClick={handleActivateBootstrapAdmin}
                className="y2k-glossy-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {adminActionBusy ? 'Ativando...' : 'Ativar Painel Admin'}
              </button>
            </div>
          )}

          {activeTab === 'feed' && (
            <FeedView
              currentUser={currentUser}
              clubConfig={clubConfig}
              posts={posts}
              stories={stories}
              friendUids={friendUids}
              blockedUids={blockedUids}
              onOpenProfile={openProfile}
              composerInputRef={composerInputRef}
            />
          )}

          {activeTab === 'explore' && (
            <ExploreFriendsView
              currentUser={currentUser}
              members={members}
              friendships={friendships}
              onOpenProfile={openProfile}
              onStartChat={startChat}
            />
          )}

          {activeTab === 'games' && (
            <GamesHubView
              currentUser={currentUser}
              onLaunchMaisMaisFarm={handleLaunchMaisMaisFarm}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesView
              currentUser={currentUser}
              members={members}
              conversations={conversations}
              friendUids={friendUids}
              blockedUids={blockedUids}
              initialTargetUid={chatTargetUid}
              onClearInitialTarget={() => setChatTargetUid(null)}
              onOpenProfile={openProfile}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onNavigateFromNotification={handleNavigateFromNotification}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              currentUserPrivate={currentUserPrivate}
              profileUid={viewedProfileUid || currentUser.uid}
              members={members}
              posts={posts}
              friendships={friendships}
              onBackToMe={() => setViewedProfileUid(currentUser.uid)}
              onOpenProfile={openProfile}
              onStartChat={startChat}
            />
          )}

          {activeTab === 'admin' && canUseAdminPanel && (
            <AdminPanelView
              currentUser={currentUser}
              members={members}
              posts={posts}
              clubConfig={clubConfig}
              onOpenProfile={openProfile}
            />
          )}
        </section>

        {/* Right Discovery & Friend Requests Rail (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-20">
          {/* Quick Member Search */}
          <div className="y2k-chrome-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-[#0B1730]">Membros do Clube</h3>
              <span className="text-xs font-mono text-[#64748B]">{members.length}</span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Buscar membro..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>

            <div className="space-y-2">
              {quickFilteredMembers.length === 0 ? (
                <p className="text-xs text-[#64748B]">Nenhum outro membro encontrado.</p>
              ) : (
                quickFilteredMembers.map((member) => (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() => openProfile(member.uid)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 text-left cursor-pointer"
                  >
                    <MemberAvatar
                      src={member.avatarUrl}
                      name={member.displayName}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#0B1730] truncate">
                        {member.displayName}
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B] truncate">
                        @{member.username}
                        {member.moodText ? ` · ${member.moodText}` : ''}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className="w-full py-2 text-xs font-semibold text-[#0066FF] hover:underline cursor-pointer"
            >
              Ver todos os membros
            </button>
          </div>

          {/* Pending Friend Requests Widget */}
          {pendingFriendRequests.length > 0 && (
            <div className="y2k-chrome-surface rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0066FF]" />
                <h3 className="text-sm font-display font-bold text-[#0B1730]">
                  Pedidos ({pendingFriendRequests.length})
                </h3>
              </div>
              <div className="space-y-2">
                {pendingFriendRequests.map((req) => {
                  const sender = members.find((m) => m.uid === req.requesterId);
                  if (!sender) return null;
                  return (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <button
                        type="button"
                        onClick={() => openProfile(sender.uid)}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <MemberAvatar
                          src={sender.avatarUrl}
                          name={sender.displayName}
                          sizeClass="w-8 h-8"
                        />
                        <span className="text-xs font-semibold text-[#0B1730] truncate">
                          {sender.displayName}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => acceptQuickRequest(req)}
                        className="y2k-glossy-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Aceitar
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation Bar (Android / Smartphone) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 y2k-silver-bar border-t pb-safe">
        <div className="grid grid-cols-5 h-15 items-center">
          {[
            { key: 'feed', label: 'Feed', icon: Home, count: 0 },
            {
              key: 'explore',
              label: 'Explorar',
              icon: Compass,
              count: pendingFriendRequests.length,
            },
            { key: 'games', label: 'Jogos', icon: Gamepad2, count: 0 },
            {
              key: 'messages',
              label: 'Chat',
              icon: MessageSquare,
              count: unreadMessagesCount,
            },
            {
              key: 'profile',
              label: 'Perfil',
              icon: UserIcon,
              count: 0,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  if (tab.key === 'profile') setViewedProfileUid(currentUser.uid);
                  setActiveTab(tab.key as ActiveTab);
                }}
                className={`relative flex flex-col items-center justify-center h-full min-h-[48px] cursor-pointer ${
                  active ? 'text-[#0066FF]' : 'text-[#475569]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {tab.count > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#0066FF] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {tab.count}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold mt-0.5">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Independent Fullscreen Game Module Overlay */}
      {activeGame === 'mais-mais-farm' && (
        <MaisMaisFarmGame
          currentUser={currentUser}
          onExitGame={() => setActiveGame(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppErrorBoundary>
        <MainApp />
      </AppErrorBoundary>
    </MotionConfig>
  );
}
