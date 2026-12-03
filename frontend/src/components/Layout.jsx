import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Navbar } from './Navbar.jsx';
import { BuyerAssistantWidget } from './BuyerAssistantWidget.jsx';

export function Layout({ children }) {
  const { user } = useAuth();

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#F5F5F7] text-[#18181B]">
      <Navbar />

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
