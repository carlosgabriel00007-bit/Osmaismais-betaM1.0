import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { BOOTSTRAP_ADMIN_EMAIL } from '../types';
import { ASSET_DEFAULT_AVATAR, ASSET_DEFAULT_COVER, ASSET_HERO_CLUB } from '../utils/image';
import { Y2KStar } from './Y2KStar';

interface AuthGateProps {
  authUser: User | null;
  needsOnboarding: boolean;
  onOnboardingComplete: () => void;
  onRefreshUser: () => Promise<void>;
}

interface PendingOnboarding {
  inviteCode: string;
  username: string;
  displayName: string;
}

function getStorageKey(uid: string) {
  return `osmaismais_onboarding_${uid}`;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  authUser,
  needsOnboarding,
  onOnboardingComplete,
}) => {
  const [mode, setMode] = useState<'login' | 'invite'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('Membro fundador do clube OS MAIS MAIS.');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isBootstrapEmail = authUser?.email === BOOTSTRAP_ADMIN_EMAIL;
  const isVerifiedBootstrapAdmin = Boolean(isBootstrapEmail && authUser?.emailVerified);

  useEffect(() => {
    if (authUser) {
      if (authUser.displayName && !displayName) {
        setDisplayName(authUser.displayName);
      }
      try {
        const saved = localStorage.getItem(getStorageKey(authUser.uid));
        if (saved) {
          const parsed = JSON.parse(saved) as PendingOnboarding;
          if (parsed.inviteCode) setInviteCode(parsed.inviteCode);
          if (parsed.username) setUsername(parsed.username);
          if (parsed.displayName) setDisplayName(parsed.displayName);
        }
      } catch {
        // ignore storage parse error
      }
    }
  }, [authUser]);

  const normalizeUsername = (val: string) =>
    val.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/operation-not-allowed') {
      return 'O login por E-mail/Senha ainda não foi ativado no Console do Firebase (Authentication > Sign-in method > E-mail/senha). Ative essa opção no Firebase ou entre com o Google abaixo.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'E-mail ou senha incorretos. Confira seus dados ou use "Esqueci a senha".';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Este e-mail já está cadastrado. Use a aba "Entrar" para acessar com sua senha.';
    }
    if (code === 'auth/weak-password') {
      return 'A senha precisa ter pelo menos 6 caracteres.';
    }
    if (code === 'auth/invalid-email') {
      return 'Informe um endereço de e-mail válido.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'A janela de login com Google foi fechada antes de concluir.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    }
    return msg;
  };

  const commitOnboardingProfile = async (
    user: User,
    cleanCode: string,
    cleanName: string,
    cleanUser: string,
    cleanBio: string
  ) => {
    const verifiedBootstrap =
      user.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified;

    const usernameRef = doc(db, 'usernames', cleanUser);
    const usernameSnap = await getDoc(usernameRef);
    if (usernameSnap.exists() && usernameSnap.data()?.uid !== user.uid) {
      throw new Error(`USERNAME_TAKEN:@${cleanUser}`);
    }

    if (!verifiedBootstrap) {
      const inviteSnap = await getDoc(doc(db, 'invites', cleanCode));
      if (!inviteSnap.exists() || inviteSnap.data()?.status !== 'active') {
        throw new Error('INVALID_INVITE');
      }
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.set(doc(db, 'users_private', user.uid), {
      uid: user.uid,
      email: user.email || '',
      inviteCodeUsed: verifiedBootstrap ? 'BOOTSTRAP-ADMIN' : cleanCode,
      notifyLikes: true,
      notifyComments: true,
      notifyMessages: true,
      notifyFriends: true,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users_public', user.uid), {
      uid: user.uid,
      username: cleanUser,
      displayName: cleanName,
      bio: cleanBio.trim().slice(0, 240),
      avatarUrl: user.photoURL || ASSET_DEFAULT_AVATAR,
      coverUrl: ASSET_DEFAULT_COVER,
      moodText: 'Online no clube',
      isPrivate: false,
      showFriendsList: true,
      allowMessagesFrom: 'everyone',
      role: verifiedBootstrap ? 'admin' : 'member',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(usernameRef, {
      uid: user.uid,
      createdAt: now,
    });

    if (verifiedBootstrap) {
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: user.email || BOOTSTRAP_ADMIN_EMAIL,
        grantedBy: user.uid,
        createdAt: now,
      });
      batch.set(
        doc(db, 'club_config', 'main'),
        {
          clubName: 'OS MAIS MAIS',
          announcement:
            'Bem-vindo ao clube privado OS MAIS MAIS. Respeite os membros e aproveite o espaço.',
          allowMemberPosts: true,
          updatedByUid: user.uid,
          updatedAt: now,
        },
        { merge: true }
      );
    } else {
      batch.update(doc(db, 'invites', cleanCode), {
        status: 'used',
        usedByUid: user.uid,
        usedAt: now,
      });
    }

    await batch.commit();
    localStorage.removeItem(getStorageKey(user.uid));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Digite seu e-mail acima para receber o link de redefinição de senha.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg('E-mail de redefinição enviado! Verifique sua caixa de entrada e spam.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleInviteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanCode = inviteCode.trim().toUpperCase();
    const cleanUser = normalizeUsername(username);
    const cleanName = displayName.trim();

    if (cleanCode.length < 6) {
      setErrorMsg('Informe um código de convite válido.');
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 50) {
      setErrorMsg('Informe seu nome (2 a 50 caracteres).');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      setErrorMsg('O @username deve ter 3 a 24 caracteres (letras minúsculas, números ou _).');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A senha deve ter no mínimo 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const inviteRef = doc(db, 'invites', cleanCode);
      const inviteSnap = await getDoc(inviteRef);
      if (!inviteSnap.exists()) {
        setErrorMsg('Código de convite não encontrado. Solicite um convite ao administrador.');
        setLoading(false);
        return;
      }
      if (inviteSnap.data()?.status !== 'active') {
        setErrorMsg('Este código de convite já foi utilizado ou revogado.');
        setLoading(false);
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanName });

      const pending: PendingOnboarding = {
        inviteCode: cleanCode,
        username: cleanUser,
        displayName: cleanName,
      };
      localStorage.setItem(getStorageKey(cred.user.uid), JSON.stringify(pending));

      // Create the club profile immediately without blocking on email verification
      try {
        await commitOnboardingProfile(
          cred.user,
          cleanCode,
          cleanName,
          cleanUser,
          bio
        );
        // Send verification email quietly in background (non-blocking)
        sendEmailVerification(cred.user).catch(() => {});
        onOnboardingComplete();
      } catch (profileErr) {
        if (profileErr instanceof Error && profileErr.message.startsWith('USERNAME_TAKEN:')) {
          const taken = profileErr.message.replace('USERNAME_TAKEN:', '');
          setErrorMsg(`O ${taken} já está em uso. Escolha outro @username para finalizar.`);
        } else if (profileErr instanceof Error && profileErr.message === 'INVALID_INVITE') {
          setErrorMsg('Convite inválido, já utilizado ou revogado.');
        } else {
          setErrorMsg(mapAuthError(profileErr));
        }
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanUser = normalizeUsername(username);
    const cleanName = displayName.trim();
    const cleanCode = inviteCode.trim().toUpperCase();

    if (cleanName.length < 2 || cleanName.length > 50) {
      setErrorMsg('O nome de exibição precisa ter entre 2 e 50 caracteres.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      setErrorMsg('O @username deve ter entre 3 e 24 caracteres (a-z, 0-9, _).');
      return;
    }
    if (!isVerifiedBootstrapAdmin && cleanCode.length < 6) {
      setErrorMsg('Informe um código de convite ativo para ingressar no clube.');
      return;
    }

    setLoading(true);
    try {
      await commitOnboardingProfile(authUser, cleanCode, cleanName, cleanUser, bio);
      onOnboardingComplete();
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('USERNAME_TAKEN:')) {
        const taken = err.message.replace('USERNAME_TAKEN:', '');
        setErrorMsg(`O ${taken} já está em uso por outro membro. Escolha outro.`);
      } else if (err instanceof Error && err.message === 'INVALID_INVITE') {
        setErrorMsg('Convite inválido, já utilizado ou revogado.');
      } else {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.WRITE, 'users_public');
        }
        setErrorMsg(mapAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  // State 1: Signed-in user needing profile onboarding (no blocking on email verification!)
  if (authUser && needsOnboarding) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-8">
        <div className="y2k-chrome-surface max-w-lg w-full rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-[#0066FF]">
              <Y2KStar className="w-6 h-6" />
              <span className="font-display font-bold text-lg tracking-tight text-[#0B1730]">
                OS MAIS MAIS
              </span>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="text-xs font-medium text-[#475569] hover:text-[#0B1730] flex items-center gap-1.5 min-h-[40px] px-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#0066FF] text-xs font-semibold">
              {isVerifiedBootstrapAdmin ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>
                {isVerifiedBootstrapAdmin
                  ? 'Administrador Principal Reconhecido'
                  : 'Ativação de Membro por Convite'}
              </span>
            </div>
            <h1 className="text-2xl font-display font-bold text-[#0B1730]">
              Finalize seu perfil no clube
            </h1>
            <p className="text-sm text-[#475569]">
              Conectado como <strong className="text-[#0B1730]">{authUser.email}</strong>
            </p>
          </div>

          {isBootstrapEmail && !authUser.emailVerified && (
            <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-[#0047CC] space-y-2.5">
              <p className="leading-relaxed">
                Para ativar seu perfil de <strong>Administrador Principal</strong> imediatamente sem código de convite, clique abaixo para confirmar sua identidade com Google.
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleLogin}
                className="y2k-glossy-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Entrar com Google (Ativar Admin)
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleCompleteOnboarding} className="space-y-4">
            {!isVerifiedBootstrapAdmin && (
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Código de Convite VIP
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="EX: MAIS-2000-VIP"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Nome de exibição
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Seu nome"
                  maxLength={50}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Nome de usuário (@)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                  placeholder="seu_user"
                  maxLength={24}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                Biografia curta
              </label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={2}
                maxLength={240}
                placeholder="Conte um pouco sobre você..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="y2k-glossy-btn w-full py-3 px-5 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              {loading
                ? 'Configurando perfil...'
                : isVerifiedBootstrapAdmin
                ? 'Ativar Painel e Entrar no Clube'
                : 'Validar Convite e Entrar'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // State 2: Unauthenticated Entry Gateway (Desktop 2-column split + Mobile stack)
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Showcase Panel */}
        <div className="lg:col-span-6 y2k-chrome-surface rounded-3xl overflow-hidden flex flex-col justify-between">
          <div className="relative h-56 sm:h-64 lg:h-full min-h-[280px]">
            <img
              src={ASSET_HERO_CLUB}
              alt="OS MAIS MAIS estética prata e azul elétrico"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#061433]/90 via-[#061433]/40 to-transparent flex flex-col justify-end p-6 sm:p-8 text-white">
              <div className="flex items-center gap-2 text-[#60B2FF] mb-2">
                <Y2KStar className="w-5 h-5" />
                <span className="text-xs font-semibold tracking-wide">Comunidade Privada por Convite</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-balance">
                OS MAIS MAIS
              </h1>
              <p className="mt-2 text-sm text-slate-200 max-w-md leading-relaxed">
                Clube exclusivo dos anos 2000 em tempo real: feed com fotos, enquetes, stories, mensagens privadas e conexões selecionadas.
              </p>
            </div>
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="lg:col-span-6 y2k-chrome-surface rounded-3xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#E2E8F0]/80 rounded-2xl border border-[#CBD5E1]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2.5 px-3 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[42px] flex items-center justify-center gap-2 ${
                  mode === 'login'
                    ? 'bg-white text-[#0066FF] shadow-sm border border-[#CBD5E1]'
                    : 'text-[#475569] hover:text-[#0B1730]'
                }`}
              >
                <Lock className="w-4 h-4" />
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('invite');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2.5 px-3 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[42px] flex items-center justify-center gap-2 ${
                  mode === 'invite'
                    ? 'bg-white text-[#0066FF] shadow-sm border border-[#CBD5E1]'
                    : 'text-[#475569] hover:text-[#0B1730]'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Tenho um Convite
              </button>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0047CC] leading-relaxed">
                {infoMsg}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#334155]">Senha</label>
                    <button
                      type="button"
                      onClick={handlePasswordReset}
                      className="text-xs font-medium text-[#0066FF] hover:underline cursor-pointer"
                    >
                      Esqueci a senha
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Sua senha"
                      required
                      className="w-full pl-3.5 pr-11 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-[#64748B] hover:text-[#0B1730] flex items-center justify-center cursor-pointer"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="y2k-glossy-btn w-full py-3 px-5 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  {loading ? 'Entrando...' : 'Entrar no Clube'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleInviteSignup} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Código de Convite VIP
                  </label>
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="MAIS-XXXX-XXXX"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Nome
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Seu nome"
                      maxLength={50}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Username (@)
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="seu_nome"
                      maxLength={24}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Senha (mínimo 6 caracteres)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Crie uma senha forte"
                      minLength={6}
                      required
                      className="w-full pl-3.5 pr-11 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-[#64748B] hover:text-[#0B1730] flex items-center justify-center cursor-pointer"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="y2k-glossy-btn w-full py-3 px-5 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  {loading ? 'Validando convite...' : 'Criar Conta e Entrar Agora'}
                </button>
                <p className="text-[11px] text-[#64748B] text-center">
                  Entrada liberada na hora com seu código de convite — sem precisar esperar código no e-mail.
                </p>
              </form>
            )}
          </div>

          <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="y2k-silver-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer min-h-[44px]"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Entrar com Google
            </button>
            <p className="text-[11px] text-center text-[#64748B]">
              Acesso restrito a membros convidados · Administrador principal: acesso direto
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
