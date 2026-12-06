import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="fixed bottom-0 left-0 right-0 h-11 px-6 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] flex items-center justify-between gap-4 text-xs text-[#6E6E73] z-30">
      <div className="flex min-w-0 items-center gap-1.5 truncate">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
        <span className="truncate">
          © 2026 <strong className="font-semibold text-[#09090B]">APEX OEM CR</strong> · Trazabilidad 3D, Ley N.° 8968, Ley N.° 8454 y BCCR
        </span>
      </div>

      <nav aria-label="Enlaces legales y soporte" className="flex shrink-0 items-center gap-3.5 sm:gap-4">
        <Link
          to="/legal"
          className="hidden sm:inline-block whitespace-nowrap transition-colors hover:text-[#6D28D9]"
        >
          Privacidad y Términos
        </Link>
        <Link
          to="/registro-taller"
          className="hidden md:inline-block whitespace-nowrap transition-colors hover:text-[#6D28D9]"
        >
          Afiliar Taller
        </Link>
        <a
          href="https://wa.me/50680002739"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden md:inline-block whitespace-nowrap transition-colors hover:text-[#6D28D9]"
        >
          WhatsApp Soporte
        </a>
        <span className="whitespace-nowrap font-mono-tech text-[#52525B]">Costa Rica 🇨🇷</span>
      </nav>
    </footer>
  );
}

export default Footer;
