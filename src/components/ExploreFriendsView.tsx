import React, { useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  Check,
  Clock,
  MessageSquare,
  Search,
  ShieldBan,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Friendship, UserPublic } from '../types';
import { getPairId } from '../utils/image';
import { MemberAvatar, Y2KStar } from './Y2KStar';

interface ExploreFriendsViewProps {
  currentUser: UserPublic;
  members: UserPublic[];
  friendships: Friendship[];
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
}

export const ExploreFriendsView: React.FC<ExploreFriendsViewProps> = ({
  currentUser,
  members,
  friendships,
  onOpenProfile,
  onStartChat,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [subTab, setSubTab] = useState<'search' | 'friends' | 'requests'>('search');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [starredUids, setStarredUids] = useState<Record<string, boolean>>({});

  const otherMembers = members.filter((m) => m.uid !== currentUser.uid && m.status === 'active');

  const getFriendship = (otherUid: string) => {
    const id = getPairId(currentUser.uid, otherUid);
    return friendships.find((f) => f.id === id);
  };

  const pendingIncoming = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === currentUser.uid
  );
  const pendingOutgoing = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === currentUser.uid
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const handleSendRequest = async (target: UserPublic) => {
    if (busyUid) return;
    setBusyUid(target.uid);
    try {
      const pairId = getPairId(currentUser.uid, target.uid);
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.set(doc(db, 'friendships', pairId), {
        users: [currentUser.uid, target.uid].sort(),
        requesterId: currentUser.uid,
        recipientId: target.uid,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(collection(db, 'notifications')), {
        recipientId: target.uid,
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
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'friendships');
    } finally {
      setBusyUid(null);
    }
  };

  const handleAcceptRequest = async (friendship: Friendship) => {
    const otherUid =
      friendship.requesterId === currentUser.uid ? friendship.recipientId : friendship.requesterId;
    if (busyUid) return;
    setBusyUid(otherUid);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      batch.update(doc(db, 'friendships', friendship.id), {
        status: 'accepted',
        updatedAt: now,
      });
      batch.set(doc(collection(db, 'notifications')), {
        recipientId: otherUid,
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
      handleFirestoreError(err, OperationType.UPDATE, `friendships/${friendship.id}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveFriendship = async (friendshipId: string, otherUid: string) => {
    if (busyUid) return;
    setBusyUid(otherUid);
    try {
      await deleteDoc(doc(db, 'friendships', friendshipId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `friendships/${friendshipId}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleSendStar = async (target: UserPublic) => {
    if (starredUids[target.uid] || busyUid === target.uid) return;
    setBusyUid(target.uid);
    try {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, 'notifications')), {
        recipientId: target.uid,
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
      setStarredUids((prev) => ({ ...prev, [target.uid]: true }));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setBusyUid(null);
    }
  };

  const handleBlockUser = async (targetUid: string) => {
    if (busyUid) return;
    setBusyUid(targetUid);
    try {
      const pairId = getPairId(currentUser.uid, targetUid);
      const existing = getFriendship(targetUid);
      const batch = writeBatch(db);
      const now = serverTimestamp();
      if (existing) {
        batch.update(doc(db, 'friendships', pairId), {
          status: 'blocked',
          updatedAt: now,
        });
      } else {
        // Create pending then block isn't allowed in 1 step if rule requires pending on create;
        // so delete or create as blocked is prevented by create rule; create pending first or only block existing friends/requests
        batch.set(doc(db, 'friendships', pairId), {
          users: [currentUser.uid, targetUid].sort(),
          requesterId: currentUser.uid,
          recipientId: targetUid,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        });
      }
      await batch.commit();
      if (!existing) {
        const b2 = writeBatch(db);
        b2.update(doc(db, 'friendships', pairId), {
          status: 'blocked',
          updatedAt: serverTimestamp(),
        });
        await b2.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'friendships');
    } finally {
      setBusyUid(null);
    }
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredMembers = otherMembers.filter((m) => {
    const f = getFriendship(m.uid);
    if (f?.status === 'blocked') return false;
    if (!normalizedSearch) return true;
    return (
      m.displayName.toLowerCase().includes(normalizedSearch) ||
      m.username.toLowerCase().includes(normalizedSearch) ||
      m.bio.toLowerCase().includes(normalizedSearch)
    );
  });

  const renderMemberRow = (member: UserPublic) => {
    const friendship = getFriendship(member.uid);
    const isBusy = busyUid === member.uid;

    return (
      <div
        key={member.uid}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
      >
        <button
          type="button"
          onClick={() => onOpenProfile(member.uid)}
          className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
        >
          <MemberAvatar src={member.avatarUrl} name={member.displayName} sizeClass="w-12 h-12" />
          <div className="min-w-0">
            <div className="text-sm font-display font-bold text-[#0B1730] group-hover:text-[#0066FF] truncate">
              {member.displayName}
            </div>
            <div className="text-xs font-mono text-[#64748B] truncate">
              @{member.username}
              {member.moodText ? ` · ${member.moodText}` : ''}
            </div>
            {member.bio && (
              <div className="text-xs text-[#475569] truncate max-w-xs mt-0.5">{member.bio}</div>
            )}
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            disabled={isBusy || starredUids[member.uid]}
            onClick={() => handleSendStar(member)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px] ${
              starredUids[member.uid]
                ? 'bg-[#0066FF]/12 text-[#0066FF] border border-[#0066FF]/30'
                : 'y2k-silver-btn'
            }`}
            title="Mandar Estrela Y2K"
          >
            <Y2KStar className="w-3.5 h-3.5 text-[#0066FF]" />
            <span>{starredUids[member.uid] ? 'Estrela enviada' : 'Estrela'}</span>
          </button>
          {friendship?.status === 'accepted' ? (
            <>
              <button
                type="button"
                onClick={() => onStartChat(member.uid)}
                className="y2k-glossy-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Mensagem
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleRemoveFriendship(friendship.id, member.uid)}
                className="y2k-silver-btn px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                title="Desfazer amizade"
              >
                <UserMinus className="w-3.5 h-3.5 text-[#475569]" />
                Amigos
              </button>
            </>
          ) : friendship?.status === 'pending' && friendship.recipientId === currentUser.uid ? (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleAcceptRequest(friendship)}
                className="y2k-glossy-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Check className="w-3.5 h-3.5" />
                Aceitar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleRemoveFriendship(friendship.id, member.uid)}
                className="y2k-silver-btn px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <X className="w-3.5 h-3.5" />
                Recusar
              </button>
            </>
          ) : friendship?.status === 'pending' ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleRemoveFriendship(friendship.id, member.uid)}
              className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Clock className="w-3.5 h-3.5 text-[#0066FF]" />
              Solicitado
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSendRequest(member)}
                className="y2k-glossy-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Adicionar
              </button>
              {member.allowMessagesFrom === 'everyone' && (
                <button
                  type="button"
                  onClick={() => onStartChat(member.uid)}
                  className="y2k-silver-btn px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#0066FF]" />
                  DM
                </button>
              )}
            </>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleBlockUser(member.uid)}
            className="w-10 h-10 rounded-xl text-[#64748B] hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
            title="Bloquear membro"
            aria-label="Bloquear membro"
          >
            <ShieldBan className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="y2k-chrome-surface rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-[#0B1730]">
              Membros & Lista de Amigos
            </h2>
            <p className="text-xs text-[#64748B]">
              Pesquise participantes do clube, envie convites de amizade ou inicie conversas privadas.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/80 rounded-xl border border-[#CBD5E1] self-start">
            <button
              type="button"
              onClick={() => setSubTab('search')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[36px] ${
                subTab === 'search'
                  ? 'bg-white text-[#0066FF] shadow-sm'
                  : 'text-[#475569] hover:text-[#0B1730]'
              }`}
            >
              Pesquisar
            </button>
            <button
              type="button"
              onClick={() => setSubTab('friends')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[36px] ${
                subTab === 'friends'
                  ? 'bg-white text-[#0066FF] shadow-sm'
                  : 'text-[#475569] hover:text-[#0B1730]'
              }`}
            >
              Amigos ({acceptedFriends.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('requests')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[36px] ${
                subTab === 'requests'
                  ? 'bg-white text-[#0066FF] shadow-sm'
                  : 'text-[#475569] hover:text-[#0B1730]'
              }`}
            >
              Pedidos ({pendingIncoming.length})
            </button>
          </div>
        </div>

        {subTab === 'search' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nome, @username ou bio..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF] min-h-[44px]"
              />
            </div>

            {filteredMembers.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#64748B]">
                Nenhum membro encontrado com "{searchTerm}".
              </div>
            ) : (
              <div className="space-y-2.5">{filteredMembers.map(renderMemberRow)}</div>
            )}
          </div>
        )}

        {subTab === 'friends' && (
          <div className="space-y-2.5">
            {acceptedFriends.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <UserCheck className="w-8 h-8 text-[#0066FF] mx-auto opacity-70" />
                <p className="text-sm font-semibold text-[#0B1730]">Sua lista de amigos está vazia</p>
                <p className="text-xs text-[#64748B]">
                  Encontre membros na aba Pesquisar para conectar-se.
                </p>
              </div>
            ) : (
              acceptedFriends.map((f) => {
                const otherUid = f.users.find((u) => u !== currentUser.uid) || '';
                const member = members.find((m) => m.uid === otherUid);
                if (!member) return null;
                return renderMemberRow(member);
              })
            )}
          </div>
        )}

        {subTab === 'requests' && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-[#334155]">Recebidos ({pendingIncoming.length})</h3>
              {pendingIncoming.length === 0 ? (
                <p className="text-xs text-[#64748B]">Nenhum pedido pendente no momento.</p>
              ) : (
                pendingIncoming.map((f) => {
                  const member = members.find((m) => m.uid === f.requesterId);
                  if (!member) return null;
                  return renderMemberRow(member);
                })
              )}
            </div>

            {pendingOutgoing.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0]">
                <h3 className="text-xs font-bold text-[#334155]">
                  Enviados ({pendingOutgoing.length})
                </h3>
                {pendingOutgoing.map((f) => {
                  const member = members.find((m) => m.uid === f.recipientId);
                  if (!member) return null;
                  return renderMemberRow(member);
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
