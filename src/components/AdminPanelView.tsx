import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Ban,
  Check,
  Copy,
  KeyRound,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  ClubConfig,
  InviteCode,
  Post,
  ReportItem,
  UserPublic,
} from '../types';
import { formatRelativeTime } from '../utils/image';
import { MemberAvatar, Y2KStar } from './Y2KStar';

interface AdminPanelViewProps {
  currentUser: UserPublic;
  members: UserPublic[];
  posts: Post[];
  clubConfig: ClubConfig | null;
  onOpenProfile: (uid: string) => void;
}

function generateInviteCodeString(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += chars[Math.floor(Math.random() * chars.length)];
    part2 += chars[Math.floor(Math.random() * chars.length)];
  }
  return `MAIS-${part1}-${part2}`;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  currentUser,
  members,
  posts,
  clubConfig,
  onOpenProfile,
}) => {
  const [invites, setInvites] = useState<InviteCode[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [section, setSection] = useState<'invites' | 'members' | 'reports' | 'settings'>('invites');

  // Invite creation
  const [customCode, setCustomCode] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Club config form
  const [clubName, setClubName] = useState(clubConfig?.clubName || 'OS MAIS MAIS');
  const [announcement, setAnnouncement] = useState(clubConfig?.announcement || '');
  const [allowMemberPosts, setAllowMemberPosts] = useState(
    clubConfig?.allowMemberPosts !== false
  );
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);

  const isBootstrapAdmin = auth.currentUser?.email === BOOTSTRAP_ADMIN_EMAIL;

  useEffect(() => {
    if (clubConfig) {
      setClubName(clubConfig.clubName);
      setAnnouncement(clubConfig.announcement);
      setAllowMemberPosts(clubConfig.allowMemberPosts);
    }
  }, [clubConfig]);

  useEffect(() => {
    const invQ = query(collection(db, 'invites'), orderBy('createdAt', 'desc'));
    const unsubInv = onSnapshot(
      invQ,
      (snap) => {
        setInvites(snap.docs.map((d) => d.data() as InviteCode));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
    );

    const repQ = query(collection(db, 'reports'), orderBy('createdAt', 'desc'));
    const unsubRep = onSnapshot(
      repQ,
      (snap) => {
        setReports(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReportItem, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    return () => {
      unsubInv();
      unsubRep();
    };
  }, []);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingInvite) return;
    setCreatingInvite(true);
    try {
      const code = (customCode.trim() || generateInviteCodeString())
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      if (code.length < 6 || code.length > 32) {
        setCreatingInvite(false);
        return;
      }

      await setDoc(doc(db, 'invites', code), {
        code,
        note: inviteNote.trim().slice(0, 120),
        createdByUid: currentUser.uid,
        createdByName: currentUser.displayName,
        status: 'active',
        usedByUid: '',
        createdAt: serverTimestamp(),
      });
      setCustomCode('');
      setInviteNote('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invites');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (code: string) => {
    try {
      await updateDoc(doc(db, 'invites', code), { status: 'revoked' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invites/${code}`);
    }
  };

  const handleDeleteInvite = async (code: string) => {
    try {
      await deleteDoc(doc(db, 'invites', code));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invites/${code}`);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleToggleMemberStatus = async (member: UserPublic) => {
    if (member.uid === currentUser.uid) return;
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'users_public', member.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_public/${member.uid}`);
    }
  };

  const handleToggleSubAdmin = async (member: UserPublic) => {
    if (!isBootstrapAdmin || member.uid === currentUser.uid) return;
    try {
      const batch = writeBatch(db);
      const nextRole = member.role === 'admin' ? 'member' : 'admin';
      batch.update(doc(db, 'users_public', member.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      if (nextRole === 'admin') {
        batch.set(doc(db, 'admins', member.uid), {
          uid: member.uid,
          email: `${member.username}@club.local`,
          grantedBy: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      } else {
        batch.delete(doc(db, 'admins', member.uid));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${member.uid}`);
    }
  };

  const handleResolveReport = async (
    report: ReportItem,
    status: 'resolved' | 'dismissed',
    deleteTargetPost = false
  ) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'reports', report.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (deleteTargetPost && report.targetType === 'post') {
        batch.delete(doc(db, 'posts', report.targetId));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reports/${report.id}`);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSaved(false);
    try {
      await setDoc(doc(db, 'club_config', 'main'), {
        clubName: clubName.trim().slice(0, 60) || 'OS MAIS MAIS',
        announcement: announcement.trim().slice(0, 300),
        allowMemberPosts,
        updatedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      setConfigSaved(true);
      setTimeout(() => setConfigSaved(false), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'club_config/main');
    } finally {
      setSavingConfig(false);
    }
  };

  const activeInvitesCount = invites.filter((i) => i.status === 'active').length;
  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-4">
      {/* Admin Header & KPI Strip */}
      <div className="y2k-chrome-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0066FF] text-white flex items-center justify-center shadow">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-display font-bold text-[#0B1730]">
                Painel do Administrador Principal
              </h1>
              <p className="text-xs text-[#64748B]">
                Gestão de convites privados, membros, moderação e diretrizes do clube.
              </p>
            </div>
          </div>
          <Y2KStar className="w-5 h-5 text-[#0066FF]" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Membros', value: members.length },
            { label: 'Convites Ativos', value: activeInvitesCount },
            { label: 'Publicações', value: posts.length },
            { label: 'Denúncias Abertas', value: openReportsCount },
          ].map((stat) => (
            <div
              key={stat.label}
              className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
            >
              <div className="text-xs text-[#64748B] font-medium">{stat.label}</div>
              <div className="text-2xl font-display font-bold font-mono text-[#0B1730] mt-0.5">
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Admin Navigation Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          {[
            { key: 'invites', label: 'Convites VIP', icon: KeyRound },
            { key: 'members', label: 'Membros', icon: Users },
            { key: 'reports', label: `Denúncias (${openReportsCount})`, icon: ShieldAlert },
            { key: 'settings', label: 'Configurações do Clube', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key as typeof section)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[40px] ${
                  section === item.key
                    ? 'y2k-glossy-btn'
                    : 'y2k-silver-btn'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section: Invites */}
      {section === 'invites' && (
        <div className="y2k-chrome-surface rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-display font-bold text-[#0B1730]">
            Gerar Novo Convite Privado
          </h2>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
              placeholder="Código opcional (ex: MAIS-VIP-01)"
              maxLength={32}
              className="sm:col-span-4 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
            />
            <input
              type="text"
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              placeholder="Anotação (ex: Convite para Julia)"
              maxLength={120}
              className="sm:col-span-5 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
            />
            <button
              type="submit"
              disabled={creatingInvite}
              className="sm:col-span-3 y2k-glossy-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
            >
              <Plus className="w-4 h-4" />
              Gerar Convite
            </button>
          </form>

          <div className="space-y-2 pt-2">
            {invites.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                Nenhum convite criado ainda. Gere o primeiro código acima para convidar amigos!
              </p>
            ) : (
              invites.map((inv) => (
                <div
                  key={inv.code}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
                >
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-sm font-bold text-[#0B1730]">
                        {inv.code}
                      </span>
                      <span className="text-xs text-[#475569]">
                        · {inv.status === 'active' ? 'Ativo' : inv.status === 'used' ? 'Utilizado' : 'Revogado'}
                      </span>
                      {inv.note && (
                        <span className="text-xs text-[#64748B]">· {inv.note}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      Criado {formatRelativeTime(inv.createdAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {inv.status === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(inv.code)}
                          className="y2k-silver-btn px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[38px]"
                        >
                          {copiedCode === inv.code ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#0066FF]" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copiar
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.code)}
                          className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer min-h-[38px]"
                        >
                          Revogar
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteInvite(inv.code)}
                      className="w-9 h-9 rounded-xl text-[#64748B] hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      aria-label="Excluir convite"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Section: Members */}
      {section === 'members' && (
        <div className="y2k-chrome-surface rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-display font-bold text-[#0B1730]">
            Diretório & Moderação de Membros
          </h2>

          <div className="space-y-2.5">
            {members.map((m) => (
              <div
                key={m.uid}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(m.uid)}
                  className="flex items-center gap-3 text-left cursor-pointer"
                >
                  <MemberAvatar src={m.avatarUrl} name={m.displayName} sizeClass="w-10 h-10" />
                  <div>
                    <div className="text-sm font-semibold text-[#0B1730]">{m.displayName}</div>
                    <div className="text-xs font-mono text-[#64748B]">
                      @{m.username} · {m.role === 'admin' ? 'Admin' : 'Membro'} ·{' '}
                      {m.status === 'active' ? 'Ativo' : 'Suspenso'}
                    </div>
                  </div>
                </button>

                {m.uid !== currentUser.uid && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {isBootstrapAdmin && (
                      <button
                        type="button"
                        onClick={() => handleToggleSubAdmin(m)}
                        className="y2k-silver-btn px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[38px]"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0066FF]" />
                        {m.role === 'admin' ? 'Remover Admin' : 'Tornar Admin'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleMemberStatus(m)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer min-h-[38px] border ${
                        m.status === 'active'
                          ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          : 'border-blue-200 bg-blue-50 text-[#0066FF] hover:bg-blue-100'
                      }`}
                    >
                      {m.status === 'active' ? (
                        <>
                          <Ban className="w-3.5 h-3.5" />
                          Suspender
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          Reativar
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section: Reports */}
      {section === 'reports' && (
        <div className="y2k-chrome-surface rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-display font-bold text-[#0B1730]">
            Fila de Denúncias
          </h2>

          {reports.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4">Nenhuma denúncia enviada até o momento.</p>
          ) : (
            <div className="space-y-2.5">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0B1730]">
                      Alvo: {rep.targetType === 'post' ? 'Publicação' : 'Usuário'} ({rep.targetId.slice(0, 10)})
                    </span>
                    <span className="font-mono text-[#64748B]">
                      {rep.status === 'open' ? 'Aberta' : rep.status === 'resolved' ? 'Resolvida' : 'Arquivada'} ·{' '}
                      {formatRelativeTime(rep.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[#334155]">{rep.reason}</p>
                  {rep.status === 'open' && (
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {rep.targetType === 'post' && (
                        <button
                          type="button"
                          onClick={() => handleResolveReport(rep, 'resolved', true)}
                          className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer min-h-[36px]"
                        >
                          Remover Post e Resolver
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rep, 'dismissed', false)}
                        className="y2k-silver-btn px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer min-h-[36px]"
                      >
                        Arquivar Denúncia
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Section: Club Settings */}
      {section === 'settings' && (
        <form
          onSubmit={handleSaveConfig}
          className="y2k-chrome-surface rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-display font-bold text-[#0B1730]">
            Diretrizes Globais do Clube
          </h2>

          {configSaved && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0047CC] font-medium">
              Configurações atualizadas para todos os membros.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Nome do Clube
            </label>
            <input
              type="text"
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              maxLength={60}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Comunicado em destaque no Feed
            </label>
            <textarea
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="Deixe vazio para ocultar o banner no feed..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
            />
          </div>

          <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-[#0B1730]">
                Permitir novas publicações de membros
              </div>
              <div className="text-xs text-[#64748B]">
                Desative temporariamente para colocar o feed em modo somente leitura.
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowMemberPosts}
              onChange={(e) => setAllowMemberPosts(e.target.checked)}
              className="w-5 h-5 accent-[#0066FF]"
            />
          </label>

          <button
            type="submit"
            disabled={savingConfig}
            className="y2k-glossy-btn px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px]"
          >
            {savingConfig ? 'Salvando...' : 'Salvar Diretrizes'}
          </button>
        </form>
      )}
    </div>
  );
};
