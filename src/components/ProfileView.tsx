import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { sendEmailVerification, signOut } from 'firebase/auth';
import {
  Camera,
  Check,
  Edit3,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Shield,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AllowMessagesFrom,
  Friendship,
  Post,
  UserPrivate,
  UserPublic,
} from '../types';
import {
  ASSET_DEFAULT_COVER,
  compressImageFile,
  getPairId,
  PRESET_COVERS,
} from '../utils/image';
import { PostCard } from './PostCard';
import { MemberAvatar, Y2KStar } from './Y2KStar';

interface ProfileViewProps {
  currentUser: UserPublic;
  currentUserPrivate: UserPrivate | null;
  profileUid: string;
  members: UserPublic[];
  posts: Post[];
  friendships: Friendship[];
  onBackToMe: () => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  currentUserPrivate,
  profileUid,
  members,
  posts,
  friendships,
  onBackToMe,
  onOpenProfile,
  onStartChat,
}) => {
  const isMe = profileUid === currentUser.uid;
  const profileUser = members.find((m) => m.uid === profileUid) || (isMe ? currentUser : null);

  const [tab, setTab] = useState<'posts' | 'friends' | 'privacy'>('posts');
  const [editOpen, setEditOpen] = useState(false);

  // Edit Profile form
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl);
  const [coverUrl, setCoverUrl] = useState(currentUser.coverUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Privacy & Notification settings (for own profile)
  const [isPrivate, setIsPrivate] = useState(currentUser.isPrivate);
  const [showFriendsList, setShowFriendsList] = useState(currentUser.showFriendsList);
  const [allowMessagesFrom, setAllowMessagesFrom] = useState<AllowMessagesFrom>(
    currentUser.allowMessagesFrom
  );
  const [notifyLikes, setNotifyLikes] = useState(currentUserPrivate?.notifyLikes ?? true);
  const [notifyComments, setNotifyComments] = useState(currentUserPrivate?.notifyComments ?? true);
  const [notifyMessages, setNotifyMessages] = useState(currentUserPrivate?.notifyMessages ?? true);
  const [notifyFriends, setNotifyFriends] = useState(currentUserPrivate?.notifyFriends ?? true);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [privacySavedMsg, setPrivacySavedMsg] = useState<string | null>(null);
  const [starSent, setStarSent] = useState(false);
  const [sendingStar, setSendingStar] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  // Viewed profile's friend count/list (only fetched if viewing another profile and allowed)
  const [viewedFriendsUids, setViewedFriendsUids] = useState<string[]>([]);

  useEffect(() => {
    setTab('posts');
    setStarSent(false);
  }, [profileUid]);

  useEffect(() => {
    setDisplayName(currentUser.displayName);
    setBio(currentUser.bio);
    setAvatarUrl(currentUser.avatarUrl);
    setCoverUrl(currentUser.coverUrl);
    setIsPrivate(currentUser.isPrivate);
    setShowFriendsList(currentUser.showFriendsList);
    setAllowMessagesFrom(currentUser.allowMessagesFrom);
  }, [currentUser]);

  useEffect(() => {
    if (currentUserPrivate) {
      setNotifyLikes(currentUserPrivate.notifyLikes);
      setNotifyComments(currentUserPrivate.notifyComments);
      setNotifyMessages(currentUserPrivate.notifyMessages);
      setNotifyFriends(currentUserPrivate.notifyFriends);
    }
  }, [currentUserPrivate]);

  useEffect(() => {
    if (isMe) {
      setViewedFriendsUids(
        friendships
          .filter((f) => f.status === 'accepted')
          .map((f) => f.users.find((u) => u !== currentUser.uid) || '')
          .filter(Boolean)
      );
      return;
    }

    // For another profile, derive friend status from our friendships;
    // Note: Firestore rules restrict reading someone else's friendships list for privacy,
    // so we check mutual friendships / our own friendship with them cleanly.
    const pair = friendships.find((f) => f.id === getPairId(currentUser.uid, profileUid));
    if (pair?.status === 'accepted') {
      setViewedFriendsUids([currentUser.uid]);
    } else {
      setViewedFriendsUids([]);
    }
  }, [isMe, profileUid, friendships, currentUser.uid]);

  if (!profileUser) {
    return (
      <div className="y2k-chrome-surface rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-[#0B1730]">Perfil não encontrado</p>
        <button
          type="button"
          onClick={onBackToMe}
          className="y2k-silver-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
        >
          Voltar ao meu perfil
        </button>
      </div>
    );
  }

  const pairId = getPairId(currentUser.uid, profileUser.uid);
  const myFriendship = !isMe ? friendships.find((f) => f.id === pairId) : undefined;
  const isFriend = myFriendship?.status === 'accepted';
  const canViewPosts =
    isMe || !profileUser.isPrivate || isFriend || currentUser.role === 'admin';
  const canViewFriends =
    isMe || profileUser.showFriendsList || isFriend || currentUser.role === 'admin';

  const profilePosts = posts.filter((p) => p.authorId === profileUser.uid);

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 420, 120000);
      setAvatarUrl(compressed);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao carregar foto de perfil.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 1080, 200000);
      setCoverUrl(compressed);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao carregar capa.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processingPhoto) return;
    if (!displayName.trim()) {
      setEditError('O nome não pode ficar em branco.');
      return;
    }
    setSavingProfile(true);
    setEditError(null);
    try {
      await updateDoc(doc(db, 'users_public', currentUser.uid), {
        displayName: displayName.trim().slice(0, 50),
        bio: bio.trim().slice(0, 240),
        avatarUrl,
        coverUrl,
        updatedAt: serverTimestamp(),
      });
      setEditOpen(false);
    } catch (err) {
      setEditError(
        'Não foi possível salvar as fotos do perfil. Tente imagens menores ou tente novamente.'
      );
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users_public/${currentUser.uid}`);
      } catch {
        // Error logged and shown inline
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrivacy(true);
    setPrivacySavedMsg(null);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'users_public', currentUser.uid), {
        isPrivate,
        showFriendsList,
        allowMessagesFrom,
        updatedAt: now,
      });

      batch.update(doc(db, 'users_private', currentUser.uid), {
        notifyLikes,
        notifyComments,
        notifyMessages,
        notifyFriends,
        updatedAt: now,
      });

      await batch.commit();
      setPrivacySavedMsg('Configurações de privacidade salvas com sucesso.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${currentUser.uid}`);
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleFriendAction = async () => {
    if (isMe) return;
    try {
      const now = serverTimestamp();
      if (!myFriendship) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'friendships', pairId), {
          users: [currentUser.uid, profileUser.uid].sort(),
          requesterId: currentUser.uid,
          recipientId: profileUser.uid,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: profileUser.uid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'friend_request',
          targetId: currentUser.uid,
          previewText: `${currentUser.displayName} enviou um pedido de amizade`,
          read: false,
          createdAt: now,
        });
        await batch.commit();
      } else if (
        myFriendship.status === 'pending' &&
        myFriendship.recipientId === currentUser.uid
      ) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'friendships', pairId), {
          status: 'accepted',
          updatedAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: profileUser.uid,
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
      } else {
        await deleteDoc(doc(db, 'friendships', pairId));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `friendships/${pairId}`);
    }
  };

  const handleSendStar = async () => {
    if (isMe || starSent || sendingStar) return;
    setSendingStar(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, 'notifications')), {
        recipientId: profileUser.uid,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorAvatarUrl: currentUser.avatarUrl,
        type: 'star',
        targetId: currentUser.uid,
        previewText: `${currentUser.displayName} enviou uma Estrela Y2K para você!`,
        read: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setStarSent(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setSendingStar(false);
    }
  };

  const myFriendsList = members.filter((m) => viewedFriendsUids.includes(m.uid));

  return (
    <div className="space-y-4">
      {/* Cover + Profile Header Card */}
      <div className="y2k-chrome-surface rounded-3xl overflow-hidden">
        <div className="relative h-44 sm:h-56 bg-[#CBD5E1]">
          <img
            src={profileUser.coverUrl || ASSET_DEFAULT_COVER}
            alt={`Capa de ${profileUser.displayName}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1730]/55 via-transparent to-transparent" />
          {!isMe && (
            <button
              type="button"
              onClick={onBackToMe}
              className="absolute top-3 left-3 px-3.5 py-2 rounded-xl bg-white/90 text-xs font-semibold text-[#0B1730] shadow cursor-pointer min-h-[38px]"
            >
              Meu Perfil
            </button>
          )}
        </div>

        <div className="px-5 sm:px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="flex items-end gap-4">
              <div className="p-1 bg-white rounded-full shadow-md">
                <MemberAvatar
                  src={profileUser.avatarUrl}
                  name={profileUser.displayName}
                  sizeClass="w-24 h-24 sm:w-28 sm:h-28 text-2xl"
                />
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-display font-bold text-[#0B1730]">
                    {profileUser.displayName}
                  </h1>
                  {profileUser.role === 'admin' && (
                    <ShieldCheck
                      className="w-5 h-5 text-[#0066FF]"
                      aria-label="Administrador do clube"
                    />
                  )}
                </div>
                <p className="text-xs sm:text-sm font-mono text-[#475569]">
                  @{profileUser.username}
                  {profileUser.isPrivate ? ' · Perfil Privado' : ' · Perfil do Clube'}
                </p>
                {profileUser.moodText && (
                  <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0066FF]/10 text-[#0047CC] text-xs font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-[#0066FF]" />
                    <span>{profileUser.moodText}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isMe ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="y2k-glossy-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px]"
                  >
                    <Edit3 className="w-4 h-4" />
                    Editar Perfil
                  </button>
                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    className="y2k-silver-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[42px]"
                  >
                    <LogOut className="w-4 h-4 text-[#475569]" />
                    Sair
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleFriendAction}
                    className={`${
                      isFriend || myFriendship?.status === 'pending'
                        ? 'y2k-silver-btn'
                        : 'y2k-glossy-btn'
                    } px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px]`}
                  >
                    {isFriend ? (
                      <>
                        <UserMinus className="w-4 h-4" />
                        Desfazer Amizade
                      </>
                    ) : myFriendship?.status === 'pending' &&
                      myFriendship.recipientId === currentUser.uid ? (
                      <>
                        <Check className="w-4 h-4 text-[#0066FF]" />
                        Aceitar Pedido
                      </>
                    ) : myFriendship?.status === 'pending' ? (
                      <>
                        <UserCheck className="w-4 h-4 text-[#0066FF]" />
                        Pedido Enviado
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        Adicionar Amigo
                      </>
                    )}
                  </button>
                  {(profileUser.allowMessagesFrom === 'everyone' || isFriend) && (
                    <button
                      type="button"
                      onClick={() => onStartChat(profileUser.uid)}
                      className="y2k-silver-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px]"
                    >
                      <MessageSquare className="w-4 h-4 text-[#0066FF]" />
                      Mensagem
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={starSent || sendingStar}
                    onClick={handleSendStar}
                    className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px] ${
                      starSent
                        ? 'bg-[#0066FF]/12 text-[#0066FF] border border-[#0066FF]/30'
                        : 'y2k-silver-btn'
                    }`}
                  >
                    <Y2KStar className="w-4 h-4 text-[#0066FF]" />
                    <span>{starSent ? 'Estrela Enviada!' : 'Mandar Estrela'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {profileUser.bio && (
            <p className="mt-4 text-sm text-[#1E293B] leading-relaxed max-w-2xl">
              {profileUser.bio}
            </p>
          )}

          {/* Profile Sub-tabs */}
          <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setTab('posts')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer min-h-[40px] ${
                tab === 'posts'
                  ? 'bg-[#0066FF] text-white'
                  : 'bg-[#F1F5FA] text-[#475569] hover:text-[#0B1730]'
              }`}
            >
              Publicações ({profilePosts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('friends')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer min-h-[40px] ${
                tab === 'friends'
                  ? 'bg-[#0066FF] text-white'
                  : 'bg-[#F1F5FA] text-[#475569] hover:text-[#0B1730]'
              }`}
            >
              Amigos {isMe ? `(${myFriendsList.length})` : ''}
            </button>
            {isMe && (
              <button
                type="button"
                onClick={() => setTab('privacy')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px] ${
                  tab === 'privacy'
                    ? 'bg-[#0066FF] text-white'
                    : 'bg-[#F1F5FA] text-[#475569] hover:text-[#0B1730]'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Privacidade e Notificações
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {tab === 'posts' && (
        <>
          {!canViewPosts ? (
            <div className="y2k-chrome-surface rounded-2xl p-8 text-center space-y-2">
              <Lock className="w-7 h-7 text-[#0066FF] mx-auto" />
              <p className="text-sm font-semibold text-[#0B1730]">Este perfil é privado</p>
              <p className="text-xs text-[#64748B]">
                Adicione {profileUser.displayName} como amigo para ver suas publicações privadas.
              </p>
            </div>
          ) : profilePosts.length === 0 ? (
            <div className="y2k-chrome-surface rounded-2xl p-8 text-center text-xs text-[#64748B]">
              Nenhuma publicação registrada por aqui ainda.
            </div>
          ) : (
            <div className="space-y-4">
              {profilePosts.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  currentUser={currentUser}
                  onOpenProfile={onOpenProfile}
                />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'friends' && (
        <div className="y2k-chrome-surface rounded-2xl p-5 space-y-3">
          {!canViewFriends ? (
            <div className="text-center py-6 space-y-1.5">
              <Lock className="w-6 h-6 text-[#0066FF] mx-auto" />
              <p className="text-sm font-semibold text-[#0B1730]">Lista de amigos oculta</p>
              <p className="text-xs text-[#64748B]">
                Este membro configurou sua lista de amigos como privada.
              </p>
            </div>
          ) : myFriendsList.length === 0 ? (
            <div className="text-center py-6 text-xs text-[#64748B]">
              {isMe
                ? 'Você ainda não adicionou amigos. Visite a aba Explorar.'
                : isFriend
                ? 'Vocês são amigos conectados no clube.'
                : 'Conecte-se com este membro para ver amizades em comum.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {myFriendsList.map((friend) => (
                <button
                  key={friend.uid}
                  type="button"
                  onClick={() => onOpenProfile(friend.uid)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0066FF]/40 text-left cursor-pointer"
                >
                  <MemberAvatar
                    src={friend.avatarUrl}
                    name={friend.displayName}
                    sizeClass="w-11 h-11"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0B1730] truncate">
                      {friend.displayName}
                    </div>
                    <div className="text-xs font-mono text-[#64748B] truncate">
                      @{friend.username}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'privacy' && isMe && (
        <form
          onSubmit={handleSavePrivacy}
          className="y2k-chrome-surface rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1730]">
              Configurações de Privacidade
            </h2>
            <p className="text-xs text-[#64748B]">
              Controle quem pode visualizar suas publicações, lista de amigos e enviar mensagens.
            </p>
          </div>

          {privacySavedMsg && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0047CC] font-medium">
              {privacySavedMsg}
            </div>
          )}

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#0B1730]">Perfil Privado</div>
                <div className="text-xs text-[#64748B]">
                  Padrão de novas publicações passa a ser visível apenas para amigos aceitos.
                </div>
              </div>
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="w-5 h-5 accent-[#0066FF]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#0B1730]">Exibir lista de amigos</div>
                <div className="text-xs text-[#64748B]">
                  Permite que outros membros vejam sua lista de amigos no perfil.
                </div>
              </div>
              <input
                type="checkbox"
                checked={showFriendsList}
                onChange={(e) => setShowFriendsList(e.target.checked)}
                className="w-5 h-5 accent-[#0066FF]"
              />
            </label>

            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#0B1730]">
                  Quem pode enviar mensagens privadas
                </div>
                <div className="text-xs text-[#64748B]">
                  Restrinja novas conversas diretas para apenas amigos.
                </div>
              </div>
              <select
                value={allowMessagesFrom}
                onChange={(e) => setAllowMessagesFrom(e.target.value as AllowMessagesFrom)}
                className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0B1730] min-h-[40px]"
              >
                <option value="everyone">Membros do Clube</option>
                <option value="friends">Somente Amigos</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
            <h3 className="text-sm font-display font-bold text-[#0B1730]">
              Preferências de Notificações
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { label: 'Curtidas em posts', val: notifyLikes, set: setNotifyLikes },
                { label: 'Novos comentários', val: notifyComments, set: setNotifyComments },
                { label: 'Mensagens privadas', val: notifyMessages, set: setNotifyMessages },
                { label: 'Pedidos de amizade', val: notifyFriends, set: setNotifyFriends },
              ].map((item) => (
                <label
                  key={item.label}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[#334155]">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={item.val}
                    onChange={(e) => item.set(e.target.checked)}
                    className="w-4 h-4 accent-[#0066FF]"
                  />
                </label>
              ))}
            </div>
          </div>

          {auth.currentUser && !auth.currentUser.emailVerified && (
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1730]">
                <Mail className="w-4 h-4 text-[#0066FF]" />
                <span>Verificação de E-mail (Opcional)</span>
              </div>
              <p className="text-xs text-[#64748B]">
                Seu acesso ao clube já está liberado. Se quiser, você pode enviar um link de confirmação para {auth.currentUser.email}.
              </p>
              {verifyMsg && <p className="text-xs font-medium text-[#0047CC]">{verifyMsg}</p>}
              <button
                type="button"
                onClick={async () => {
                  if (!auth.currentUser) return;
                  try {
                    await sendEmailVerification(auth.currentUser);
                    setVerifyMsg('Link de verificação enviado (confira também a pasta de spam).');
                  } catch {
                    setVerifyMsg('Aguarde alguns minutos antes de tentar enviar novamente.');
                  }
                }}
                className="y2k-silver-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Enviar link de verificação
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={savingPrivacy}
            className="y2k-glossy-btn px-5 py-3 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px]"
          >
            {savingPrivacy ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </form>
      )}

      {/* Edit Profile Modal */}
      {editOpen && isMe && (
        <div className="fixed inset-0 z-50 bg-[#0B1730]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="y2k-chrome-surface max-w-lg w-full rounded-3xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Y2KStar className="w-5 h-5 text-[#0066FF]" />
                <h3 className="text-lg font-display font-bold text-[#0B1730]">Editar Perfil</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="w-10 h-10 rounded-full hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Cover preview & upload */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#334155]">Foto de Capa</label>
                <div className="relative h-28 rounded-2xl overflow-hidden border border-[#CBD5E1]">
                  <img
                    src={coverUrl || ASSET_DEFAULT_COVER}
                    alt="Prévia da capa"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute bottom-2 right-2 y2k-silver-btn px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#0066FF]" />
                    {processingPhoto ? 'Processando...' : 'Alterar Capa'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadCover}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {PRESET_COVERS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setCoverUrl(preset.url)}
                      className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-[11px] font-medium text-[#334155] hover:border-[#0066FF] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Avatar upload */}
              <div className="flex items-center gap-4">
                <MemberAvatar src={avatarUrl} name={displayName || currentUser.displayName} sizeClass="w-16 h-16" />
                <label className="y2k-silver-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px]">
                  <Camera className="w-4 h-4 text-[#0066FF]" />
                  {processingPhoto ? 'Processando foto...' : 'Escolher Foto de Perfil'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadAvatar}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Nome de exibição
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Biografia
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  maxLength={240}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="y2k-silver-btn px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer min-h-[42px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="y2k-glossy-btn px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer min-h-[42px]"
                >
                  {savingProfile ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
