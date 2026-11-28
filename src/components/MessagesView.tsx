import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { ArrowLeft, ImagePlus, Lock, MessageSquare, Send, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Conversation, DirectMessage, UserPublic } from '../types';
import { compressImageFile, formatRelativeTime, getPairId } from '../utils/image';
import { MemberAvatar } from './Y2KStar';

interface MessagesViewProps {
  currentUser: UserPublic;
  members: UserPublic[];
  conversations: Conversation[];
  friendUids: string[];
  blockedUids: string[];
  initialTargetUid: string | null;
  onClearInitialTarget: () => void;
  onOpenProfile: (uid: string) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUser,
  members,
  conversations,
  friendUids,
  blockedUids,
  initialTargetUid,
  onClearInitialTarget,
  onOpenProfile,
}) => {
  const [selectedUid, setSelectedUid] = useState<string | null>(initialTargetUid);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialTargetUid) {
      setSelectedUid(initialTargetUid);
      onClearInitialTarget();
    }
  }, [initialTargetUid, onClearInitialTarget]);

  const activeConversationId = selectedUid ? getPairId(currentUser.uid, selectedUid) : null;
  const activeConversation = activeConversationId
    ? conversations.find((c) => c.id === activeConversationId) || null
    : null;
  const partner = selectedUid ? members.find((m) => m.uid === selectedUid) || null : null;

  // Listen to messages in active conversation
  useEffect(() => {
    if (!activeConversationId || !activeConversation) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'conversations', activeConversationId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DirectMessage, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `conversations/${activeConversationId}/messages`);
      }
    );
    return () => unsub();
  }, [activeConversationId, Boolean(activeConversation)]);

  // Mark conversation as read when opened
  useEffect(() => {
    if (!activeConversation) return;
    if (!activeConversation.unreadBy.includes(currentUser.uid)) return;
    const markRead = async () => {
      try {
        await updateDoc(doc(db, 'conversations', activeConversation.id), {
          unreadBy: activeConversation.unreadBy.filter((u) => u !== currentUser.uid),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore benign read race
      }
    };
    void markRead();
  }, [activeConversation?.id, activeConversation?.unreadBy.length, currentUser.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const canMessagePartner = partner
    ? !blockedUids.includes(partner.uid) &&
      (partner.allowMessagesFrom === 'everyone' || friendUids.includes(partner.uid))
    : false;

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageFile(file, 900, 210000);
      setImageUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar foto.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partner || !activeConversationId || (!text.trim() && !imageUrl) || sending) return;
    if (!canMessagePartner) {
      setErrorMsg('Este membro aceita mensagens apenas de amigos.');
      return;
    }

    setSending(true);
    setErrorMsg(null);
    try {
      const participants: [string, string] = [currentUser.uid, partner.uid].sort() as [string, string];
      const convRef = doc(db, 'conversations', activeConversationId);
      const msgRef = doc(collection(db, 'conversations', activeConversationId, 'messages'));
      const batch = writeBatch(db);
      const now = serverTimestamp();
      const preview = text.trim() ? text.trim().slice(0, 280) : 'Foto enviada';

      if (!activeConversation) {
        batch.set(convRef, {
          participants,
          lastMessageText: preview,
          lastMessageSenderId: currentUser.uid,
          unreadBy: [partner.uid],
          lastMessageAt: now,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        batch.update(convRef, {
          lastMessageText: preview,
          lastMessageSenderId: currentUser.uid,
          unreadBy: [partner.uid],
          lastMessageAt: now,
          updatedAt: now,
        });
      }

      batch.set(msgRef, {
        conversationId: activeConversationId,
        senderId: currentUser.uid,
        participants,
        text: text.trim().slice(0, 1500),
        imageUrl,
        createdAt: now,
      });

      batch.set(doc(collection(db, 'notifications')), {
        recipientId: partner.uid,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorAvatarUrl: currentUser.avatarUrl,
        type: 'message',
        targetId: currentUser.uid,
        previewText: preview.slice(0, 100),
        read: false,
        createdAt: now,
      });

      await batch.commit();
      setText('');
      setImageUrl('');
    } catch (err) {
      setErrorMsg('Não foi possível enviar a mensagem com foto. Tente novamente.');
      try {
        handleFirestoreError(err, OperationType.WRITE, `conversations/${activeConversationId}`);
      } catch {
        // Error logged and shown inline
      }
    } finally {
      setSending(false);
    }
  };

  // Build contact list: existing conversations + friends without conversations yet
  const convMap = new Map<string, Conversation>();
  conversations.forEach((c) => {
    const other = c.participants.find((p) => p !== currentUser.uid);
    if (other && !blockedUids.includes(other)) convMap.set(other, c);
  });

  const availableContacts = members
    .filter((m) => m.uid !== currentUser.uid && m.status === 'active' && !blockedUids.includes(m.uid))
    .filter((m) => convMap.has(m.uid) || friendUids.includes(m.uid) || m.uid === selectedUid)
    .sort((a, b) => {
      const ca = convMap.get(a.uid)?.lastMessageAt?.toMillis() || 0;
      const cb = convMap.get(b.uid)?.lastMessageAt?.toMillis() || 0;
      return cb - ca;
    });

  return (
    <div className="y2k-chrome-surface rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[540px] max-h-[78vh]">
      {/* Left Thread List */}
      <div
        className={`md:col-span-4 border-b md:border-b-0 md:border-r border-[#CBD5E1] flex flex-col bg-[#F8FAFC] ${
          selectedUid ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[#E2E8F0]">
          <h2 className="text-base font-display font-bold text-[#0B1730]">Mensagens Privadas</h2>
          <p className="text-xs text-[#64748B]">Conversas diretas do clube</p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {availableContacts.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#64748B]">
              Adicione amigos em Explorar para começar uma conversa privada.
            </div>
          ) : (
            availableContacts.map((member) => {
              const conv = convMap.get(member.uid);
              const unread = conv?.unreadBy.includes(currentUser.uid);
              const isSelected = selectedUid === member.uid;
              return (
                <button
                  key={member.uid}
                  type="button"
                  onClick={() => setSelectedUid(member.uid)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer min-h-[64px] ${
                    isSelected ? 'bg-[#0066FF]/10' : 'hover:bg-slate-100'
                  }`}
                >
                  <MemberAvatar src={member.avatarUrl} name={member.displayName} sizeClass="w-11 h-11" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0B1730] truncate">
                        {member.displayName}
                      </span>
                      {conv && (
                        <span className="text-[11px] text-[#64748B] shrink-0">
                          {formatRelativeTime(conv.lastMessageAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span
                        className={`text-xs truncate ${
                          unread ? 'font-bold text-[#0066FF]' : 'text-[#64748B]'
                        }`}
                      >
                        {conv ? conv.lastMessageText : `@${member.username} · Iniciar conversa`}
                      </span>
                      {unread && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0066FF] shrink-0" aria-label="Não lida" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Chat Panel */}
      <div
        className={`md:col-span-8 flex flex-col bg-white ${
          selectedUid ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!partner ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#0066FF]/10 text-[#0066FF] flex items-center justify-center">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-base font-display font-bold text-[#0B1730]">
              Selecione uma conversa
            </h3>
            <p className="text-xs text-[#64748B] max-w-xs">
              Suas mensagens são privadas e acessíveis apenas para você e o destinatário.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="p-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  className="md:hidden w-10 h-10 rounded-xl hover:bg-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Voltar às conversas"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(partner.uid)}
                  className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                >
                  <MemberAvatar src={partner.avatarUrl} name={partner.displayName} sizeClass="w-9 h-9" />
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold text-[#0B1730] truncate">
                      {partner.displayName}
                    </div>
                    <div className="text-xs font-mono text-[#64748B] truncate">
                      @{partner.username}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Message Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F3F6FB]">
              {messages.length === 0 ? (
                <div className="text-center text-xs text-[#64748B] py-10">
                  Diga olá para {partner.displayName}!
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderId === currentUser.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm space-y-2 ${
                          mine
                            ? 'bg-gradient-to-b from-[#1E88FF] to-[#005CE6] text-white'
                            : 'bg-white text-[#0B1730] border border-[#CBD5E1]'
                        }`}
                      >
                        {msg.imageUrl && (
                          <img
                            src={msg.imageUrl}
                            alt="Imagem enviada na conversa"
                            referrerPolicy="no-referrer"
                            className="rounded-xl max-h-60 object-cover"
                          />
                        )}
                        {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                      </div>
                      <span className="text-[10px] text-[#64748B] mt-1 px-1">
                        {formatRelativeTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            {!canMessagePartner ? (
              <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#475569] flex items-center justify-center gap-2">
                <Lock className="w-4 h-4 text-[#0066FF]" />
                <span>{partner.displayName} permite mensagens apenas de amigos aceitos.</span>
              </div>
            ) : (
              <form onSubmit={handleSendMessage} className="p-3 border-t border-[#E2E8F0] bg-white space-y-2">
                {errorMsg && <div className="text-xs text-red-600">{errorMsg}</div>}
                {imageUrl && (
                  <div className="relative inline-block">
                    <img
                      src={imageUrl}
                      alt="Anexo"
                      referrerPolicy="no-referrer"
                      className="h-20 rounded-xl border border-[#CBD5E1] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#0B1730] text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <label className="w-11 h-11 rounded-xl y2k-silver-btn flex items-center justify-center cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4 text-[#0066FF]" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImagePick}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Escreva uma mensagem privada..."
                    maxLength={1500}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF] min-h-[44px]"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!text.trim() && !imageUrl)}
                    className="y2k-glossy-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[44px] disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Enviar</span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};
