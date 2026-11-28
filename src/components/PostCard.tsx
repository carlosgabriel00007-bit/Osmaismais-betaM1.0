import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  CheckCircle2,
  Flag,
  Heart,
  Lock,
  MessageCircle,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Post, PostComment, UserPublic } from '../types';
import { formatRelativeTime } from '../utils/image';
import { MemberAvatar } from './Y2KStar';

interface PostCardProps {
  post: Post;
  currentUser: UserPublic;
  onOpenProfile: (uid: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUser,
  onOpenProfile,
}) => {
  const [likedByMe, setLikedByMe] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const [myPollVote, setMyPollVote] = useState<number | null>(null);
  const [votingPoll, setVotingPoll] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const hasPoll = Boolean(
    post.pollQuestion && post.pollOptions && post.pollOptions.length >= 2 && post.pollCounts
  );

  // Listen if current user liked this post
  useEffect(() => {
    const likeRef = doc(db, 'posts', post.id, 'likes', currentUser.uid);
    const unsub = onSnapshot(
      likeRef,
      (snap) => {
        setLikedByMe(snap.exists());
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `posts/${post.id}/likes/${currentUser.uid}`);
      }
    );
    return () => unsub();
  }, [post.id, currentUser.uid]);

  // Listen if current user voted in poll
  useEffect(() => {
    if (!hasPoll) return;
    const voteRef = doc(db, 'posts', post.id, 'poll_votes', currentUser.uid);
    const unsub = onSnapshot(
      voteRef,
      (snap) => {
        if (snap.exists()) {
          const idx = snap.data()?.optionIndex;
          setMyPollVote(typeof idx === 'number' ? idx : null);
        } else {
          setMyPollVote(null);
        }
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.GET,
          `posts/${post.id}/poll_votes/${currentUser.uid}`
        );
      }
    );
    return () => unsub();
  }, [hasPoll, post.id, currentUser.uid]);

  // Listen to comments only when comments drawer is expanded
  useEffect(() => {
    if (!commentsOpen) return;
    const q = query(
      collection(db, 'posts', post.id, 'comments'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PostComment, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `posts/${post.id}/comments`);
      }
    );
    return () => unsub();
  }, [commentsOpen, post.id]);

  const handleToggleLike = async () => {
    if (likePending) return;
    setLikePending(true);
    try {
      const batch = writeBatch(db);
      const likeRef = doc(db, 'posts', post.id, 'likes', currentUser.uid);
      const postRef = doc(db, 'posts', post.id);

      if (likedByMe) {
        batch.delete(likeRef);
        batch.update(postRef, {
          likesCount: Math.max(0, post.likesCount - 1),
        });
      } else {
        batch.set(likeRef, {
          uid: currentUser.uid,
          userName: currentUser.displayName,
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, {
          likesCount: post.likesCount + 1,
        });

        if (post.authorId !== currentUser.uid) {
          const notifRef = doc(collection(db, 'notifications'));
          batch.set(notifRef, {
            recipientId: post.authorId,
            actorId: currentUser.uid,
            actorName: currentUser.displayName,
            actorAvatarUrl: currentUser.avatarUrl,
            type: 'like',
            targetId: post.id,
            previewText: (post.text || post.pollQuestion || 'Publicação com foto').slice(0, 90),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes`);
    } finally {
      setLikePending(false);
    }
  };

  const handleVotePoll = async (optionIndex: number) => {
    if (myPollVote !== null || votingPoll || !post.pollCounts) return;
    setVotingPoll(true);
    try {
      const nextCounts = post.pollCounts.map((count, idx) =>
        idx === optionIndex ? count + 1 : count
      );
      const batch = writeBatch(db);
      batch.set(doc(db, 'posts', post.id, 'poll_votes', currentUser.uid), {
        uid: currentUser.uid,
        optionIndex,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'posts', post.id), {
        pollCounts: nextCounts,
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/poll_votes`);
    } finally {
      setVotingPoll(false);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text || sendingComment) return;
    setSendingComment(true);
    try {
      const batch = writeBatch(db);
      const commentRef = doc(collection(db, 'posts', post.id, 'comments'));
      const postRef = doc(db, 'posts', post.id);

      batch.set(commentRef, {
        postId: post.id,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorUsername: currentUser.username,
        authorAvatarUrl: currentUser.avatarUrl,
        text: text.slice(0, 600),
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        commentsCount: post.commentsCount + 1,
      });

      if (post.authorId !== currentUser.uid) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          recipientId: post.authorId,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'comment',
          targetId: post.id,
          previewText: text.slice(0, 100),
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${post.id}/comments`);
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'posts', post.id, 'comments', commentId));
      batch.update(doc(db, 'posts', post.id), {
        commentsCount: Math.max(0, post.commentsCount - 1),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}/comments/${commentId}`);
    }
  };

  const handleDeletePost = async () => {
    try {
      await deleteDoc(doc(db, 'posts', post.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}`);
    }
  };

  const handleReportPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportReason.trim().length < 3) return;
    try {
      const batch = writeBatch(db);
      const reportRef = doc(collection(db, 'reports'));
      batch.set(reportRef, {
        reporterId: currentUser.uid,
        targetType: 'post',
        targetId: post.id,
        reason: reportReason.trim().slice(0, 300),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setReportSent(true);
      setReportReason('');
      setTimeout(() => {
        setReportOpen(false);
        setReportSent(false);
      }, 1500);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reports');
    }
  };

  const canDeletePost = post.authorId === currentUser.uid || currentUser.role === 'admin';
  const totalPollVotes = (post.pollCounts || []).reduce((acc, n) => acc + n, 0);

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="y2k-chrome-surface rounded-2xl p-4 sm:p-5 space-y-3.5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            className="flex items-center gap-3 text-left group cursor-pointer min-w-0"
          >
            <MemberAvatar
              src={post.authorAvatarUrl}
              name={post.authorName}
              sizeClass="w-11 h-11"
            />
            <div className="min-w-0">
              <div className="text-sm font-display font-bold text-[#0B1730] group-hover:text-[#0066FF] truncate transition-colors">
                {post.authorName}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#64748B] flex-wrap">
                <span className="font-mono">@{post.authorUsername}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeTime(post.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {post.visibility === 'friends' ? (
                    <>
                      <Lock className="w-3 h-3" /> Amigos
                    </>
                  ) : (
                    <>
                      <Users className="w-3 h-3" /> Clube
                    </>
                  )}
                </span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {post.authorId !== currentUser.uid && (
              <button
                type="button"
                onClick={() => setReportOpen((v) => !v)}
                className="w-10 h-10 rounded-xl text-[#64748B] hover:text-[#0B1730] hover:bg-slate-200/60 flex items-center justify-center cursor-pointer"
                title="Denunciar publicação"
                aria-label="Denunciar publicação"
              >
                <Flag className="w-4 h-4" />
              </button>
            )}
            {canDeletePost && (
              <button
                type="button"
                onClick={handleDeletePost}
                className="w-10 h-10 rounded-xl text-[#64748B] hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                title="Excluir publicação"
                aria-label="Excluir publicação"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Report Drawer */}
        {reportOpen && (
          <form
            onSubmit={handleReportPost}
            className="p-3 rounded-xl bg-slate-100 border border-[#CBD5E1] space-y-2"
          >
            <div className="text-xs font-semibold text-[#0B1730]">
              Enviar denúncia para o administrador
            </div>
            {reportSent ? (
              <div className="text-xs font-medium text-[#0066FF]">
                Denúncia registrada com sucesso.
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Descreva o motivo..."
                  maxLength={300}
                  required
                  className="flex-1 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
                <button
                  type="submit"
                  className="y2k-glossy-btn px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Enviar
                </button>
              </div>
            )}
          </form>
        )}

        {/* Post Body Text */}
        {post.text && (
          <p className="text-[15px] text-[#0B1730] leading-relaxed whitespace-pre-wrap break-words">
            {post.text}
          </p>
        )}

        {/* Interactive Poll */}
        {hasPoll && post.pollOptions && post.pollCounts && (
          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#0B1730]">
                <BarChart3 className="w-4 h-4 text-[#0066FF] shrink-0" />
                <span>{post.pollQuestion}</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#64748B] shrink-0">
                {totalPollVotes} {totalPollVotes === 1 ? 'voto' : 'votos'}
              </span>
            </div>

            <div className="space-y-2">
              {post.pollOptions.map((option, idx) => {
                const count = post.pollCounts?.[idx] ?? 0;
                const pct = totalPollVotes > 0 ? Math.round((count / totalPollVotes) * 100) : 0;
                const isSelected = myPollVote === idx;
                const showResults = myPollVote !== null;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={showResults || votingPoll}
                    onClick={() => handleVotePoll(idx)}
                    className={`relative w-full text-left px-3.5 py-2.5 rounded-xl border overflow-hidden transition-all min-h-[42px] ${
                      showResults
                        ? isSelected
                          ? 'border-[#0066FF] bg-white'
                          : 'border-[#E2E8F0] bg-white'
                        : 'border-[#CBD5E1] bg-white hover:border-[#0066FF] hover:bg-[#F0F7FF] cursor-pointer'
                    }`}
                  >
                    {showResults && (
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.4, ease: 'easeOut' }}
                        className={`absolute inset-y-0 left-0 ${
                          isSelected ? 'bg-[#0066FF]/15' : 'bg-slate-200/70'
                        }`}
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#0B1730] flex items-center gap-1.5">
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-[#0066FF] shrink-0" />}
                        {option}
                      </span>
                      {showResults && (
                        <span className="text-xs font-mono tabular-nums font-bold text-[#0047CC]">
                          {pct}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Post Photo (clickable lightbox) */}
        {post.imageUrl && !imgFailed && (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="block w-full rounded-2xl overflow-hidden border border-[#CBD5E1] bg-[#E2E8F0] cursor-zoom-in"
          >
            <img
              src={post.imageUrl}
              alt={`Foto publicada por ${post.authorName}`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full max-h-[520px] object-cover"
            />
          </button>
        )}

        {/* Action Bar */}
        <div className="flex items-center gap-3 pt-2 border-t border-[#E2E8F0]">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={handleToggleLike}
            disabled={likePending}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer min-h-[42px] ${
              likedByMe
                ? 'bg-[#0066FF]/12 text-[#0066FF] border border-[#0066FF]/30'
                : 'text-[#475569] hover:bg-slate-200/60 border border-transparent'
            }`}
          >
            <motion.span
              animate={likedByMe ? { scale: [1, 1.35, 1] } : { scale: 1 }}
              transition={{ duration: 0.25 }}
              className="inline-flex"
            >
              <Heart className={`w-4 h-4 ${likedByMe ? 'fill-[#0066FF]' : ''}`} />
            </motion.span>
            <span className="font-mono tabular-nums">{post.likesCount}</span>
            <span>{post.likesCount === 1 ? 'Curtida' : 'Curtidas'}</span>
          </motion.button>

          <button
            type="button"
            onClick={() => setCommentsOpen((v) => !v)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer min-h-[42px] ${
              commentsOpen
                ? 'bg-slate-200/80 text-[#0B1730]'
                : 'text-[#475569] hover:bg-slate-200/60'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono tabular-nums">{post.commentsCount}</span>
            <span>{post.commentsCount === 1 ? 'Comentário' : 'Comentários'}</span>
          </button>
        </div>

        {/* Expandable Comments */}
        {commentsOpen && (
          <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
            {comments.length === 0 ? (
              <p className="text-xs text-[#64748B]">Nenhum comentário ainda. Diga algo!</p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {comments.map((comment) => {
                  const canDeleteComment =
                    comment.authorId === currentUser.uid ||
                    post.authorId === currentUser.uid ||
                    currentUser.role === 'admin';
                  return (
                    <div
                      key={comment.id}
                      className="flex items-start gap-2.5 bg-[#F1F5FA] rounded-xl p-2.5 border border-[#E2E8F0]"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(comment.authorId)}
                        className="cursor-pointer shrink-0"
                      >
                        <MemberAvatar
                          src={comment.authorAvatarUrl}
                          name={comment.authorName}
                          sizeClass="w-8 h-8"
                        />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(comment.authorId)}
                            className="text-xs font-bold text-[#0B1730] hover:text-[#0066FF] truncate cursor-pointer"
                          >
                            {comment.authorName}{' '}
                            <span className="font-mono font-normal text-[#64748B]">
                              @{comment.authorUsername}
                            </span>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-[#64748B]">
                              {formatRelativeTime(comment.createdAt)}
                            </span>
                            {canDeleteComment && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(comment.id)}
                                className="text-[#64748B] hover:text-red-600 p-1 cursor-pointer"
                                aria-label="Excluir comentário"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[#1E293B] mt-0.5 break-words">{comment.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleSendComment} className="flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Escreva um comentário..."
                maxLength={600}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0066FF] min-h-[42px]"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || sendingComment}
                className="y2k-glossy-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[42px] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Enviar
              </button>
            </form>
          </div>
        )}
      </motion.article>

      {/* Fullscreen Photo Lightbox */}
      {lightboxOpen && post.imageUrl && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-[#061433]/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            aria-label="Fechar visualização"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={post.imageUrl}
            alt={`Foto de ${post.authorName}`}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </>
  );
};
