import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Navbar } from './Navbar.jsx';

export function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] text-[#18181B]">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-8 pb-16 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-[#E5E7EB] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[#52525B] sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
            <span>
              <strong className="font-semibold text-[#09090B]">APEX OEM CR</strong> ·
              Trazabilidad OEM 3D, Cumplimiento Ley N.° 8968 (PRODHAB) y Tipo de Cambio BCCR.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/legal" className="hover:text-[#6D28D9] transition-colors">
              Privacidad y Términos
            </Link>
            <Link to="/registro-taller" className="hover:text-[#6D28D9] transition-colors">
              Afiliar Taller Colaborador
            </Link>
            <span className="font-mono-tech text-[#52525B]">Costa Rica · v1.0</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Layout;
