import React, { useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { ImagePlus, Lock, Megaphone, Send, Users, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ClubConfig, Post, Story, UserPublic, VisibilityScope } from '../types';
import { compressImageFile } from '../utils/image';
import { PostCard } from './PostCard';
import { StoriesBar } from './StoriesBar';
import { MemberAvatar } from './Y2KStar';

interface FeedViewProps {
  currentUser: UserPublic;
  clubConfig: ClubConfig | null;
  posts: Post[];
  stories: Story[];
  friendUids: string[];
  blockedUids: string[];
  onOpenProfile: (uid: string) => void;
  composerInputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export const FeedView: React.FC<FeedViewProps> = ({
  currentUser,
  clubConfig,
  posts,
  stories,
  friendUids,
  blockedUids,
  onOpenProfile,
  composerInputRef,
}) => {
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [visibility, setVisibility] = useState<VisibilityScope>(
    currentUser.isPrivate ? 'friends' : 'club'
  );
  const [filter, setFilter] = useState<'all' | 'friends' | 'photos'>('all');
  const [publishing, setPublishing] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canPost =
    currentUser.status === 'active' &&
    (clubConfig?.allowMemberPosts !== false || currentUser.role === 'admin');

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 960, 210000);
      setImageUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar foto.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!text.trim() && !imageUrl) || publishing || processingPhoto || !canPost) return;
    setPublishing(true);
    setErrorMsg(null);
    try {
      const postRef = doc(collection(db, 'posts'));
      const batch = writeBatch(db);
      const now = serverTimestamp();
      batch.set(postRef, {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorUsername: currentUser.username,
        authorAvatarUrl: currentUser.avatarUrl,
        text: text.trim().slice(0, 2000),
        imageUrl,
        visibility,
        friendUids: visibility === 'friends' ? friendUids.slice(0, 200) : [],
        likesCount: 0,
        commentsCount: 0,
        createdAt: now,
        updatedAt: now,
      });
      await batch.commit();
      setText('');
      setImageUrl('');
    } catch (err) {
      setErrorMsg(
        'Não foi possível publicar sua foto agora. Tente novamente ou use uma imagem menor.'
      );
      try {
        handleFirestoreError(err, OperationType.CREATE, 'posts');
      } catch {
        // Error already logged cleanly and displayed inline
      }
    } finally {
      setPublishing(false);
    }
  };

  const visiblePosts = posts
    .filter((p) => !blockedUids.includes(p.authorId))
    .filter((p) => {
      if (filter === 'friends') {
        return p.authorId === currentUser.uid || friendUids.includes(p.authorId);
      }
      if (filter === 'photos') {
        return Boolean(p.imageUrl);
      }
      return true;
    });

  const visibleStories = stories.filter((s) => !blockedUids.includes(s.authorId));

  return (
    <div className="space-y-4">
      {/* Club Announcement Banner */}
      {clubConfig?.announcement && (
        <div className="y2k-chrome-surface rounded-2xl px-4 py-3 flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#0066FF]/10 text-[#0066FF] flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="text-xs sm:text-sm text-[#1E293B] leading-relaxed">
            <span className="font-semibold text-[#0B1730]">Comunicado do Clube: </span>
            {clubConfig.announcement}
          </div>
        </div>
      )}

      {/* Stories & Moments */}
      <StoriesBar
        currentUser={currentUser}
        stories={visibleStories}
        friendUids={friendUids}
        onOpenProfile={onOpenProfile}
      />

      {/* Post Composer */}
      {canPost ? (
        <form onSubmit={handlePublish} className="y2k-chrome-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <MemberAvatar
              src={currentUser.avatarUrl}
              name={currentUser.displayName}
              sizeClass="w-10 h-10"
            />
            <textarea
              ref={composerInputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder={`O que está rolando hoje, ${currentUser.displayName.split(' ')[0]}?`}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#0B1730] focus:outline-none focus:ring-2 focus:ring-[#0066FF] resize-none"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {imageUrl && (
            <div className="relative rounded-2xl overflow-hidden border border-[#CBD5E1] bg-[#E2E8F0]">
              <img
                src={imageUrl}
                alt="Prévia da foto"
                referrerPolicy="no-referrer"
                className="w-full max-h-80 object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-[#0B1730]/75 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                aria-label="Remover foto"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px]">
                <ImagePlus className="w-4 h-4 text-[#0066FF]" />
                <span>
                  {processingPhoto
                    ? 'Processando...'
                    : imageUrl
                    ? 'Trocar Foto'
                    : 'Adicionar Foto'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setVisibility((v) => (v === 'club' ? 'friends' : 'club'))}
                className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:text-[#0B1730] flex items-center gap-1.5 cursor-pointer min-h-[42px]"
              >
                {visibility === 'friends' ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[#0066FF]" />
                    <span>Somente Amigos</span>
                  </>
                ) : (
                  <>
                    <Users className="w-3.5 h-3.5 text-[#0066FF]" />
                    <span>Clube Todo</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={publishing || (!text.trim() && !imageUrl)}
              className="y2k-glossy-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer min-h-[42px] disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{publishing ? 'Publicando...' : 'Publicar'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="y2k-chrome-surface rounded-2xl p-4 text-xs text-[#475569] text-center">
          Novas publicações de membros estão temporariamente pausadas pelo administrador.
        </div>
      )}

      {/* Feed Filter Tabs */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/80 rounded-xl border border-[#CBD5E1]">
          {[
            { key: 'all', label: 'Tudo' },
            { key: 'friends', label: 'Amigos' },
            { key: 'photos', label: 'Com Fotos' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key as 'all' | 'friends' | 'photos')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[38px] ${
                filter === tab.key
                  ? 'bg-white text-[#0066FF] shadow-sm border border-[#CBD5E1]'
                  : 'text-[#475569] hover:text-[#0B1730]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[#64748B] font-mono">
          {visiblePosts.length} {visiblePosts.length === 1 ? 'post' : 'posts'}
        </span>
      </div>

      {/* Posts Stream */}
      {visiblePosts.length === 0 ? (
        <div className="y2k-chrome-surface rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-display font-bold text-[#0B1730]">
            Nenhuma publicação encontrada neste filtro
          </p>
          <p className="text-xs text-[#64748B]">
            Compartilhe uma foto ou texto acima ou adicione amigos na aba Explorar.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              onOpenProfile={onOpenProfile}
            />
          ))}
        </div>
      )}
    </div>
  );
};
