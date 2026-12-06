import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Compass, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Navbar } from './Navbar.jsx';
import { BuyerAssistantWidget } from './BuyerAssistantWidget.jsx';

export function Layout({ children }) {
  const { user } = useAuth();
  const [httpBanner, setHttpBanner] = useState(null);

  useEffect(() => {
    const handleHttpStatus = (event) => {
      const detail = event?.detail;
      if (!detail) return;
      const code = Number(detail.status || 0);
      // Notifica respuestas 3xx, conflictos 403/409/429 y fallos 5xx de servidor/pasarela
      if (
        (code >= 300 && code < 400) ||
        code === 403 ||
        code === 409 ||
        code === 422 ||
        code === 429 ||
        code >= 500 ||
        code === 0
      ) {
        setHttpBanner(detail);
      }
    };

    window.addEventListener('apex:http-status', handleHttpStatus);
    return () => window.removeEventListener('apex:http-status', handleHttpStatus);
  }, []);

  useEffect(() => {
    if (!httpBanner) return undefined;
    const timer = setTimeout(() => setHttpBanner(null), 9000);
    return () => clearTimeout(timer);
  }, [httpBanner]);

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#F5F5F7] text-[#18181B]">
      <Navbar />

      {httpBanner && (
        <div className="mx-auto w-full max-w-7xl px-4 pb-2 shrink-0">
          <div
            role="alert"
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs shadow-sm ${
              httpBanner.category === '5xx' || httpBanner.status === 0
                ? 'border-red-200 bg-red-50 text-red-900'
                : httpBanner.category === '3xx'
                  ? 'border-blue-200 bg-blue-50 text-blue-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {httpBanner.category === '3xx' ? (
                <Compass className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-bold">
                  <span className="font-mono-tech">
                    HTTP {httpBanner.status || 503} ({httpBanner.category || 'error'})
                  </span>
                  <span>· {httpBanner.title}</span>
                </div>
                <p className="mt-0.5 truncate">{httpBanner.detail}</p>
                {httpBanner.suggestion && (
                  <p className="mt-0.5 text-[11px] opacity-90">
                    Sugerencia: {httpBanner.suggestion}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {httpBanner.status >= 300 && (
                <Link
                  to={`/estado/${httpBanner.status}`}
                  onClick={() => setHttpBanner(null)}
                  className="rounded-full border border-current/25 bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold hover:bg-white"
                >
                  Ver detalle
                </Link>
              )}
              <button
                type="button"
                onClick={() => setHttpBanner(null)}
                aria-label="Cerrar notificación HTTP"
                className="rounded-full p-1 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-7xl flex-1 min-h-0 flex-col overflow-hidden px-4 pb-4">
        {children}
      </main>

      <footer className="shrink-0 border-t border-[#E5E7EB] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 text-[11px] text-[#52525B]">
          <div className="flex items-center gap-1.5 truncate">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
            <span className="truncate">
              <strong className="font-semibold text-[#09090B]">APEX OEM CR</strong> · Trazabilidad 3D, Ley N.° 8968 y BCCR
            </span>
          </div>
          <div className="hidden sm:flex shrink-0 items-center gap-3">
            <Link to="/legal" className="hover:text-[#6D28D9] transition-colors">
              Privacidad y Términos
            </Link>
            <Link to="/registro-taller" className="hover:text-[#6D28D9] transition-colors">
              Afiliar Taller
            </Link>
            <span className="font-mono-tech">Costa Rica</span>
          </div>
        </div>
      </footer>

      {user?.role === 'comprador' && <BuyerAssistantWidget />}
    </div>
  );
}

export default Layout;
