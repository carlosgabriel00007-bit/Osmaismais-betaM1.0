import React from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import {
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  MessageSquare,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { NotificationItem, NotificationType } from '../types';
import { formatRelativeTime } from '../utils/image';
import { MemberAvatar, Y2KStar } from './Y2KStar';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onNavigateFromNotification: (item: NotificationItem) => void;
}

const ICON_MAP: Record<NotificationType, React.ReactNode> = {
  like: <Heart className="w-4 h-4 text-[#0066FF]" />,
  comment: <MessageCircle className="w-4 h-4 text-[#0066FF]" />,
  friend_request: <UserPlus className="w-4 h-4 text-[#0066FF]" />,
  friend_accept: <UserCheck className="w-4 h-4 text-[#0066FF]" />,
  message: <MessageSquare className="w-4 h-4 text-[#0066FF]" />,
  star: <Y2KStar className="w-4 h-4 text-[#0066FF]" />,
  system: <Bell className="w-4 h-4 text-[#0066FF]" />,
};

const LABEL_MAP: Record<NotificationType, string> = {
  like: 'curtiu sua publicação',
  comment: 'comentou na sua publicação',
  friend_request: 'enviou um pedido de amizade',
  friend_accept: 'aceitou seu pedido de amizade',
  message: 'enviou uma mensagem privada',
  star: 'enviou uma estrela Y2K para você',
  system: 'enviou um aviso do clube',
};

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onNavigateFromNotification,
}) => {
  const unread = notifications.filter((n) => !n.read);

  const handleMarkAllRead = async () => {
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.slice(0, 400).forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  const handleMarkOneReadAndGo = async (item: NotificationItem) => {
    try {
      if (!item.read) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'notifications', item.id), { read: true });
        await batch.commit();
      }
      onNavigateFromNotification(item);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${item.id}`);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'notifications', id));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
    }
  };

  return (
    <div className="y2k-chrome-surface rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-display font-bold text-[#0B1730]">Notificações</h2>
          <p className="text-xs text-[#64748B]">
            {unread.length > 0
              ? `${unread.length} não ${unread.length === 1 ? 'lida' : 'lidas'}`
              : 'Tudo em dia'}
          </p>
        </div>

        {unread.length > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <CheckCheck className="w-4 h-4 text-[#0066FF]" />
            Marcar todas como lidas
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <Bell className="w-8 h-8 text-[#0066FF] mx-auto opacity-60" />
          <p className="text-sm font-semibold text-[#0B1730]">Sem notificações ainda</p>
          <p className="text-xs text-[#64748B]">
            Quando alguém curtir, comentar ou enviar mensagem, aparecerá aqui em tempo real.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                item.read
                  ? 'bg-[#F8FAFC] border-[#E2E8F0]'
                  : 'bg-[#EBF3FF] border-[#93C5FD]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleMarkOneReadAndGo(item)}
                className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
              >
                <MemberAvatar
                  src={item.actorAvatarUrl}
                  name={item.actorName}
                  sizeClass="w-10 h-10"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[#0B1730] flex-wrap">
                    {ICON_MAP[item.type]}
                    <strong className="font-semibold">{item.actorName}</strong>
                    <span className="text-[#475569]">{LABEL_MAP[item.type]}</span>
                  </div>
                  {item.previewText && (
                    <p className="text-xs text-[#64748B] truncate mt-0.5">{item.previewText}</p>
                  )}
                  <span className="text-[11px] text-[#64748B]">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleDeleteNotification(item.id)}
                className="w-9 h-9 rounded-xl text-[#64748B] hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Remover notificação"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
