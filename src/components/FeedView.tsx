import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  Check,
  ImagePlus,
  Lock,
  Megaphone,
  Plus,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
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

const VIBE_PRESETS = [
  'Online no clube',
  'Ouvindo som',
  'No rolê',
  'Modo foco',
  'Conectado 24h',
];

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

  // Interactive Y2K Mood / Vibe
  const [moodDraft, setMoodDraft] = useState(currentUser.moodText || '');
  const [savingMood, setSavingMood] = useState(false);
  const [moodSaved, setMoodSaved] = useState(false);

  // Interactive Poll Builder
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  useEffect(() => {
    setMoodDraft(currentUser.moodText || '');
  }, [currentUser.moodText]);

  const canPost =
    currentUser.status === 'active' &&
    (clubConfig?.allowMemberPosts !== false || currentUser.role === 'admin');

  const cleanPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
  const isPollActiveAndValid =
    pollOpen && pollQuestion.trim().length > 0 && cleanPollOptions.length >= 2;
  const isPollIncomplete =
    pollOpen && (pollQuestion.trim().length === 0 || cleanPollOptions.length < 2);

  const handleSaveMood = async (nextMood: string) => {
    const clean = nextMood.trim().slice(0, 60);
    if (savingMood) return;
    setSavingMood(true);
    setMoodSaved(false);
    try {
      await updateDoc(doc(db, 'users_public', currentUser.uid), {
        moodText: clean,
        updatedAt: serverTimestamp(),
      });
      setMoodDraft(clean);
      setMoodSaved(true);
      setTimeout(() => setMoodSaved(false), 1800);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${currentUser.uid}`);
    } finally {
      setSavingMood(false);
    }
  };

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
    if (isPollIncomplete) {
      setErrorMsg('Preencha a pergunta e pelo menos 2 opções da enquete (ou feche a enquete).');
      return;
    }
    if ((!text.trim() && !imageUrl && !isPollActiveAndValid) || publishing || processingPhoto || !canPost) {
      return;
    }

    setPublishing(true);
    setErrorMsg(null);
    try {
      const postRef = doc(collection(db, 'posts'));
      const batch = writeBatch(db);
      const now = serverTimestamp();

      const payload: Record<string, unknown> = {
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
      };

      if (isPollActiveAndValid) {
        const truncatedOptions = cleanPollOptions.slice(0, 4).map((o) => o.slice(0, 60));
        payload.pollQuestion = pollQuestion.trim().slice(0, 140);
        payload.pollOptions = truncatedOptions;
        payload.pollCounts = truncatedOptions.map(() => 0);
      }

      batch.set(postRef, payload);
      await batch.commit();
      setText('');
      setImageUrl('');
      setPollOpen(false);
      setPollQuestion('');
      setPollOptions(['', '']);
    } catch (err) {
      setErrorMsg(
        'Não foi possível publicar agora. Tente novamente ou use uma imagem menor.'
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

      {/* Interactive Y2K Vibe / Status Bar */}
      <div className="y2k-chrome-surface rounded-2xl px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#0B1730]">
            <Sparkles className="w-4 h-4 text-[#0066FF]" />
            <span>Seu Vibe do Dia</span>
          </div>
          {moodSaved && (
            <span className="text-[11px] font-semibold text-[#0066FF] flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> Atualizado
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {VIBE_PRESETS.map((preset) => {
            const active = currentUser.moodText === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={savingMood}
                onClick={() => handleSaveMood(preset)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all ${
                  active
                    ? 'bg-[#0066FF] text-white shadow-sm'
                    : 'bg-[#F1F5FA] text-[#475569] border border-[#CBD5E1] hover:border-[#0066FF]/50'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveMood(moodDraft);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={moodDraft}
            onChange={(e) => setMoodDraft(e.target.value)}
            maxLength={60}
            placeholder="Ou escreva seu status rápido..."
            className="flex-1 px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <button
            type="submit"
            disabled={savingMood}
            className="y2k-silver-btn px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
          >
            {savingMood ? '...' : 'Salvar'}
          </button>
        </form>
      </div>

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

          {pollOpen && (
            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0066FF]">
                  <BarChart3 className="w-4 h-4" />
                  <span>Enquete Interativa</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPollOpen(false);
                    setPollQuestion('');
                    setPollOptions(['', '']);
                  }}
                  className="text-xs text-[#64748B] hover:text-red-600 cursor-pointer"
                >
                  Remover
                </button>
              </div>

              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                maxLength={140}
                placeholder="Pergunta da enquete..."
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />

              <div className="space-y-2">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...pollOptions];
                        next[idx] = e.target.value;
                        setPollOptions(next);
                      }}
                      maxLength={60}
                      placeholder={`Opção ${idx + 1}`}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="w-8 h-8 rounded-lg text-[#64748B] hover:text-red-600 flex items-center justify-center cursor-pointer"
                        aria-label="Remover opção"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="text-xs font-semibold text-[#0066FF] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar opção
                </button>
              )}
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
            <div className="flex items-center gap-2 flex-wrap">
              <label className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[42px]">
                <ImagePlus className="w-4 h-4 text-[#0066FF]" />
                <span>
                  {processingPhoto
                    ? 'Processando...'
                    : imageUrl
                    ? 'Trocar Foto'
                    : 'Foto'}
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
                onClick={() => setPollOpen((v) => !v)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[42px] ${
                  pollOpen
                    ? 'bg-[#0066FF]/12 border-[#0066FF]/40 text-[#0066FF]'
                    : 'border-[#CBD5E1] bg-white text-[#334155] hover:text-[#0B1730]'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-[#0066FF]" />
                <span>Enquete</span>
              </button>

              <button
                type="button"
                onClick={() => setVisibility((v) => (v === 'club' ? 'friends' : 'club'))}
                className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:text-[#0B1730] flex items-center gap-1.5 cursor-pointer min-h-[42px]"
              >
                {visibility === 'friends' ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[#0066FF]" />
                    <span>Amigos</span>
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
              disabled={
                publishing ||
                processingPhoto ||
                (!text.trim() && !imageUrl && !isPollActiveAndValid)
              }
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
            Compartilhe uma foto, texto ou enquete acima ou adicione amigos na aba Explorar.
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
