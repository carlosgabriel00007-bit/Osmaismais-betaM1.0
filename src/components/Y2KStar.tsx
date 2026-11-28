import React from 'react';

export function Y2KStar({
  className = 'w-4 h-4',
  filled = true,
}: {
  className?: string;
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.75}
      aria-hidden="true"
    >
      <path d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6L12 1.5Z" />
    </svg>
  );
}

export function MemberAvatar({
  src,
  name,
  sizeClass = 'w-10 h-10',
  className = '',
}: {
  src?: string;
  name: string;
  sizeClass?: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  const initial = (name?.trim()[0] || 'M').toUpperCase();

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-b from-[#2994FF] to-[#0047CC] text-white font-display font-bold flex items-center justify-center shrink-0 border border-white/70 shadow-sm ${className}`}
        aria-label={name}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover shrink-0 border border-white/80 shadow-sm bg-[#DDE6F4] ${className}`}
    />
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Erro inesperado na aplicação.' };
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = 'Ocorreu uma falha inesperada ao comunicar com o servidor.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMsg = 'Permissão insuficiente para esta operação no banco de dados.';
      }
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#EEF3FA]">
          <div className="y2k-chrome-surface max-w-md w-full rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#0066FF]/10 text-[#0066FF] flex items-center justify-center">
              <Y2KStar className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-display font-bold text-[#0B1730]">Ops, algo travou</h2>
            <p className="text-sm text-[#475569]">{friendlyMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="y2k-glossy-btn px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              Recarregar OS MAIS MAIS
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
