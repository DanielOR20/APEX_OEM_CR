import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { integrationService } from '../services/integrationService.js';

export function Footer() {
  return (
    <footer className="mt-auto w-full shrink-0 border-t border-[#E5E7EB]/90 bg-white/88 px-4 py-3 text-xs text-[#6E6E73] backdrop-blur-md sm:px-6 z-20">
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
          <span className="truncate">
            © 2026 <strong className="font-semibold text-[#09090B]">APEX OEM CR</strong> · Trazabilidad 3D, Ley N.° 8968, Ley N.° 8454 y BCCR
          </span>
        </div>

        <nav aria-label="Enlaces legales y soporte" className="flex shrink-0 flex-wrap items-center gap-3.5 sm:gap-4">
          <Link
            to="/legal"
            className="whitespace-nowrap transition-colors hover:text-[#6D28D9]"
          >
            Privacidad y Términos
          </Link>
          <Link
            to="/registro-taller"
            className="whitespace-nowrap transition-colors hover:text-[#6D28D9]"
          >
            Afiliar Taller
          </Link>
          <a
            href={integrationService.buildWhatsAppDirectUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap transition-colors hover:text-[#6D28D9]"
          >
            WhatsApp Soporte
          </a>
          <span className="whitespace-nowrap font-mono-tech text-[#52525B]">Costa Rica 🇨🇷</span>
        </nav>
      </div>
    </footer>
  );
}

export default Footer;
