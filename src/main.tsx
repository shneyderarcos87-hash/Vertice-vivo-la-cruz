import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initAutoUpdate } from './lib/autoUpdate';

initAutoUpdate();

// Listen for Google Maps API quota or auth errors
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Error inesperado al cargar la vista.',
    };
  }

  override componentDidCatch(error: unknown) {
    console.error('Vértice Vivo boundary:', error);
  }

  private handleResetAndReload = () => {
    try {
      localStorage.removeItem('vv_local_theme_override');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0c1a12] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#13221a] border border-white/15 p-6 text-center space-y-4 shadow-2xl">
            <h1 className="font-display text-2xl font-extrabold text-[#ffd62e]">
              Vértice Vivo · La Cruz
            </h1>
            <p className="text-sm text-emerald-100/90">
              Ocurrió un fallo temporal al mostrar la pantalla. Puedes recargar ahora para continuar.
            </p>
            {this.state.message && (
              <p className="text-xs text-white/60 break-words bg-black/25 rounded-xl p-2.5">
                {this.state.message}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
              >
                recargar aplicación
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-white/25 text-white font-semibold text-xs cursor-pointer"
              >
                restablecer tema
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
