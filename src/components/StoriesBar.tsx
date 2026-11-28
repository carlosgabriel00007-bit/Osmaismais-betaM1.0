import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  ImagePlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Story, StoryBgTheme, StoryView, UserPublic, VisibilityScope } from '../types';
import { compressImageFile, formatRelativeTime } from '../utils/image';
import { MemberAvatar, Y2KStar } from './Y2KStar';

interface StoriesBarProps {
  currentUser: UserPublic;
  stories: Story[];
  friendUids: string[];
  onOpenProfile: (uid: string) => void;
}

const THEME_CLASSES: Record<StoryBgTheme, string> = {
  electric: 'bg-gradient-to-br from-[#0066FF] via-[#0099FF] to-[#003399]',
  chrome: 'bg-gradient-to-br from-[#E2E8F0] via-[#94A3B8] to-[#334155]',
  midnight: 'bg-gradient-to-br from-[#0B1730] via-[#1E3A8A] to-[#0066FF]',
  prism: 'bg-gradient-to-br from-[#38BDF8] via-[#0066FF] to-[#1E293B]',
};

const THEME_LABELS: Record<StoryBgTheme, string> = {
  electric: 'Azul Elétrico',
  chrome: 'Prata Chrome',
  midnight: 'Meia-Noite',
  prism: 'Prisma 2000',
};

export const StoriesBar: React.FC<StoriesBarProps> = ({
  currentUser,
  stories,
  friendUids,
  onOpenProfile,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [bgTheme, setBgTheme] = useState<StoryBgTheme>('electric');
  const [visibility, setVisibility] = useState<VisibilityScope>(
    currentUser.isPrivate ? 'friends' : 'club'
  );
  const [submitting, setSubmitting] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [viewsList, setViewsList] = useState<StoryView[]>([]);
  const [showViewsDrawer, setShowViewsDrawer] = useState(false);

  const nowMs = Date.now();
  const activeStories = stories.filter((s) => {
    if (!s.expiresAt) return true;
    return s.expiresAt.toMillis() > nowMs;
  });

  const activeStory = activeIndex !== null ? activeStories[activeIndex] ?? null : null;

  // Record view atomically when opening a story
  useEffect(() => {
    if (!activeStory) {
      setViewsList([]);
      setShowViewsDrawer(false);
      return;
    }

    const markViewed = async () => {
      try {
        const viewRef = doc(db, 'stories', activeStory.id, 'views', currentUser.uid);
        const storyRef = doc(db, 'stories', activeStory.id);
        // Optimistically check if already viewed in local viewsList or try batch if not author
        const batch = writeBatch(db);
        batch.set(viewRef, {
          uid: currentUser.uid,
          authorId: activeStory.authorId,
          userName: currentUser.displayName,
          viewedAt: serverTimestamp(),
        });
        batch.update(storyRef, {
          viewsCount: activeStory.viewsCount + 1,
        });
        await batch.commit();
      } catch {
        // Already viewed or permission check; safe to ignore duplicate view
      }
    };

    void markViewed();

    if (activeStory.authorId === currentUser.uid || currentUser.role === 'admin') {
      const viewsQ = query(
        collection(db, 'stories', activeStory.id, 'views'),
        orderBy('viewedAt', 'desc')
      );
      const unsub = onSnapshot(
        viewsQ,
        (snap) => {
          setViewsList(snap.docs.map((d) => d.data() as StoryView));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, `stories/${activeStory.id}/views`);
        }
      );
      return () => unsub();
    }
  }, [activeStory?.id, currentUser.uid]);

  // Auto-advance timer (6 seconds) when viewing a story
  useEffect(() => {
    if (activeIndex === null || showViewsDrawer) return;
    const timer = window.setTimeout(() => {
      if (activeIndex + 1 < activeStories.length) {
        setActiveIndex(activeIndex + 1);
      } else {
        setActiveIndex(null);
      }
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [activeIndex, activeStories.length, showViewsDrawer]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 900, 210000);
      setMediaUrl(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!caption.trim() && !mediaUrl) || processingPhoto) return;
    setSubmitting(true);
    setUploadError(null);
    try {
      const storyRef = doc(collection(db, 'stories'));
      const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
      const batch = writeBatch(db);
      batch.set(storyRef, {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorUsername: currentUser.username,
        authorAvatarUrl: currentUser.avatarUrl,
        caption: caption.trim().slice(0, 220),
        mediaUrl,
        bgTheme,
        visibility,
        friendUids: visibility === 'friends' ? friendUids.slice(0, 200) : [],
        viewsCount: 0,
        createdAt: serverTimestamp(),
        expiresAt,
      });
      await batch.commit();
      setCaption('');
      setMediaUrl('');
      setComposerOpen(false);
    } catch (err) {
      setUploadError('Não foi possível publicar seu story agora. Tente novamente.');
      try {
        handleFirestoreError(err, OperationType.CREATE, 'stories');
      } catch {
        // Error logged and shown inline
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await deleteDoc(doc(db, 'stories', storyId));
      setActiveIndex(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stories/${storyId}`);
    }
  };

  return (
    <>
      <section className="y2k-chrome-surface rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Y2KStar className="w-4 h-4 text-[#0066FF]" />
            <h2 className="text-sm font-display font-bold text-[#0B1730]">Stories e Momentos</h2>
          </div>
          <span className="text-xs text-[#64748B] font-mono">24h · {activeStories.length} ativos</span>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {/* Create Story Trigger */}
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] group cursor-pointer"
          >
            <div className="w-14 h-14 rounded-full bg-gradient-to-b from-[#E8F1FF] to-[#D1E3FF] border-2 border-dashed border-[#0066FF] flex items-center justify-center text-[#0066FF] group-hover:scale-105 transition-transform">
              <Plus className="w-6 h-6" />
            </div>
            <span className="text-xs font-medium text-[#0B1730] truncate w-full text-center">
              Criar Story
            </span>
          </button>

          {activeStories.length === 0 ? (
            <div className="text-xs text-[#64748B] py-3 px-2">
              Nenhum momento publicado nas últimas 24h. Seja o primeiro!
            </div>
          ) : (
            activeStories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] group cursor-pointer"
              >
                <div className="p-[2.5px] rounded-full y2k-story-ring group-hover:scale-105 transition-transform">
                  <div className="p-[2px] bg-white rounded-full">
                    <MemberAvatar
                      src={story.authorAvatarUrl}
                      name={story.authorName}
                      sizeClass="w-12 h-12"
                    />
                  </div>
                </div>
                <span className="text-xs font-medium text-[#334155] truncate w-full text-center">
                  {story.authorId === currentUser.uid ? 'Você' : story.authorName.split(' ')[0]}
                </span>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Create Story Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1730]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="y2k-chrome-surface max-w-md w-full rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-[#0B1730]">Novo Story / Momento</h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-10 h-10 rounded-full hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {uploadError}
              </div>
            )}

            <form onSubmit={handlePublishStory} className="space-y-4">
              {/* Preview Card */}
              <div
                className={`relative h-56 rounded-2xl overflow-hidden flex items-center justify-center p-5 text-center ${THEME_CLASSES[bgTheme]}`}
              >
                {mediaUrl && (
                  <img
                    src={mediaUrl}
                    alt="Prévia do story"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                {mediaUrl && <div className="absolute inset-0 bg-black/35" />}
                <p className="relative z-10 text-white font-display font-semibold text-lg drop-shadow">
                  {caption.trim() || 'Escreva um momento ou adicione uma foto...'}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="y2k-silver-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[40px]">
                  <ImagePlus className="w-4 h-4 text-[#0066FF]" />
                  <span>
                    {processingPhoto
                      ? 'Processando...'
                      : mediaUrl
                      ? 'Trocar Foto'
                      : 'Enviar Foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {mediaUrl && (
                  <button
                    type="button"
                    onClick={() => setMediaUrl('')}
                    className="text-xs font-medium text-red-600 hover:underline px-2 py-2 cursor-pointer"
                  >
                    Remover foto
                  </button>
                )}

                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as VisibilityScope)}
                  className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium text-[#0B1730] min-h-[40px]"
                >
                  <option value="club">Todo o Clube</option>
                  <option value="friends">Somente Amigos</option>
                </select>
              </div>

              {!mediaUrl && (
                <div className="grid grid-cols-4 gap-2">
                  {(Object.keys(THEME_CLASSES) as StoryBgTheme[]).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => setBgTheme(theme)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-semibold text-white cursor-pointer ${THEME_CLASSES[theme]} ${
                        bgTheme === theme ? 'ring-2 ring-offset-2 ring-[#0066FF]' : 'opacity-80'
                      }`}
                    >
                      {THEME_LABELS[theme].split(' ')[0]}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={2}
                maxLength={220}
                placeholder="Legenda do momento (até 220 caracteres)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />

              <button
                type="submit"
                disabled={submitting || (!caption.trim() && !mediaUrl)}
                className="y2k-glossy-btn w-full py-3 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px] disabled:opacity-50"
              >
                {submitting ? 'Publicando Story...' : 'Publicar Momento (24h)'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Story Viewer */}
      {activeStory && activeIndex !== null && (
        <div className="fixed inset-0 z-50 bg-[#040B1A]/95 flex items-center justify-center p-0 sm:p-6">
          <div
            className={`relative w-full h-full sm:max-w-md sm:h-[85vh] sm:rounded-3xl overflow-hidden flex flex-col justify-between ${THEME_CLASSES[activeStory.bgTheme]}`}
          >
            {activeStory.mediaUrl && (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption || activeStory.authorName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75 pointer-events-none" />

            {/* Top Progress + Author Bar */}
            <div className="relative z-20 p-4 space-y-3">
              <div className="flex gap-1">
                {activeStories.map((s, idx) => (
                  <div
                    key={s.id}
                    className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
                  >
                    <div
                      className={`h-full bg-white transition-all ${
                        idx < activeIndex ? 'w-full' : idx === activeIndex ? 'w-full opacity-90' : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-white">
                <button
                  type="button"
                  onClick={() => {
                    const targetUid = activeStory.authorId;
                    setActiveIndex(null);
                    onOpenProfile(targetUid);
                  }}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <MemberAvatar
                    src={activeStory.authorAvatarUrl}
                    name={activeStory.authorName}
                    sizeClass="w-9 h-9"
                  />
                  <div>
                    <div className="text-sm font-semibold leading-tight">
                      {activeStory.authorName}
                    </div>
                    <div className="text-xs text-white/80">
                      @{activeStory.authorUsername} · {formatRelativeTime(activeStory.createdAt)}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1">
                  {(activeStory.authorId === currentUser.uid || currentUser.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStory(activeStory.id)}
                      className="w-10 h-10 rounded-full bg-black/35 hover:bg-red-600/80 flex items-center justify-center cursor-pointer"
                      aria-label="Excluir story"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveIndex(null)}
                    className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 flex items-center justify-center cursor-pointer"
                    aria-label="Fechar story"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Tap Navigation Arrows */}
            <div className="relative z-10 flex-1 flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => setActiveIndex(Math.max(0, activeIndex - 1))}
                disabled={activeIndex === 0}
                className="w-11 h-11 rounded-full bg-black/25 text-white flex items-center justify-center disabled:opacity-20 cursor-pointer"
                aria-label="Story anterior"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeIndex + 1 < activeStories.length) {
                    setActiveIndex(activeIndex + 1);
                  } else {
                    setActiveIndex(null);
                  }
                }}
                className="w-11 h-11 rounded-full bg-black/25 text-white flex items-center justify-center cursor-pointer"
                aria-label="Próximo story"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            {/* Bottom Caption + Views */}
            <div className="relative z-20 p-5 space-y-3 text-white">
              {activeStory.caption && (
                <p className="text-base font-medium leading-snug text-center drop-shadow">
                  {activeStory.caption}
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-white/85 pt-2 border-t border-white/15">
                <span>{activeStory.visibility === 'friends' ? 'Somente Amigos' : 'Clube Todo'}</span>
                {(activeStory.authorId === currentUser.uid || currentUser.role === 'admin') ? (
                  <button
                    type="button"
                    onClick={() => setShowViewsDrawer((v) => !v)}
                    className="flex items-center gap-1.5 font-semibold hover:underline cursor-pointer min-h-[36px]"
                  >
                    <Eye className="w-4 h-4" />
                    <span className="font-mono">{activeStory.viewsCount}</span> visualizações
                  </button>
                ) : (
                  <span className="flex items-center gap-1.5 font-mono">
                    <Eye className="w-4 h-4" />
                    {activeStory.viewsCount}
                  </span>
                )}
              </div>

              {showViewsDrawer && (
                <div className="bg-black/75 backdrop-blur-md rounded-2xl p-3 max-h-36 overflow-y-auto space-y-1.5">
                  <div className="text-xs font-semibold text-white/70 mb-1">Quem visualizou</div>
                  {viewsList.length === 0 ? (
                    <div className="text-xs text-white/60">Nenhuma visualização registrada ainda.</div>
                  ) : (
                    viewsList.map((v) => (
                      <div key={v.uid} className="flex items-center justify-between text-xs">
                        <span>{v.userName}</span>
                        <span className="text-white/60">{formatRelativeTime(v.viewedAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
