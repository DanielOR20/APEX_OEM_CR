import { Link } from 'react-router-dom';
import { Layers, ShieldCheck, ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_MODULES = {
  comprador: {
    badge: 'Panel Comprador',
    title: 'Garaje Personal, Visor 3D OEM y Cotizador Aduanero',
    description:
      'Sesión autenticada correctamente para tu cuenta de comprador. Accede al garaje de motocicletas, visor 3D interactivo, lista de deseos, asistente técnico y compra con cálculo oficial BCCR.',
    upcoming: [
      'Garaje Personal y Kits de Mantenimiento',
      'Visor 3D Interactivo y Selección por Pieza OEM',
      'Cotizador CIF, Arancel, IVA 13% y BCCR',
      'Asistente Técnico con Referencias Verificables',
    ],
  },
  taller: {
    badge: 'Panel Taller Autorizado',
    title: 'Gestión de Inventario Local, Ofertas OEM y Despacho',
    description:
      'Sesión autenticada correctamente para tu taller autorizado. Gestiona publicación de inventario local, validación editorial y despacho de órdenes de retiro o instalación.',
    upcoming: [
      'Publicación de Repuestos OEM Locales',
      'Control de Revisión y Validación Técnica',
      'Órdenes de Retiro Directo e Instalación',
      'Cumplimiento de Marcas Autorizadas',
    ],
  },
  admin: {
    badge: 'Panel Administrador',
    title: 'Moderación de Inventario, Talleres y Catálogo OEM',
    description:
      'Sesión autenticada correctamente para administración general. Gestiona aprobación de talleres, moderación de inventario y resolución de garantías.',
    upcoming: [
      'Aprobación de Talleres (Cédula Jurídica)',
      'Moderación de Inventario antes de Producción',
      'Gestión de Modelos 3D y Catálogo OEM',
      'Resolución de Reclamos y Garantías',
    ],
  },
  auditor: {
    badge: 'Panel Auditor',
    title: 'Bitácora de Auditoría, Trazabilidad y Derechos ARCO',
    description:
      'Sesión autenticada correctamente para auditoría de cumplimiento. Supervisa la bitácora operativa, reportes Ley N.° 8968 y trazabilidad de consultas.',
    upcoming: [
      'Bitácora Completa de Auditoría',
      'Historial de Consentimientos y Solicitudes ARCO',
      'Trazabilidad de Consultas Normativas',
      'Exportación y Monitoreo de Integraciones CR',
    ],
  },
};

export function RoleDashboardPlaceholder({ role }) {
  const { user } = useAuth();
  const meta = ROLE_MODULES[role] || ROLE_MODULES.comprador;

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex-1 min-h-0 apple-scroll py-4 pr-1">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="ios-card-lg p-8 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
            <Sparkles className="h-3.5 w-3.5" />
            {meta.badge}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Sesión Verificada · Perfil: {user?.role}
          </span>
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
          {meta.title}
        </h1>
        <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-[#52525B]">
          {meta.description}
        </p>

        <div className="mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[#52525B]">Sesión activa: </span>
              <span className="font-semibold text-[#09090B]">{user?.full_name}</span>{' '}
              <span className="font-mono-tech text-[#52525B]">({user?.email})</span>
            </div>
            <Link
              to="/perfil-privacidad"
              className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
            >
              Ver Privacidad y Derechos ARCO
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          {meta.upcoming.map((item) => (
            <div key={item} className="ios-card flex items-center gap-3 p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                <Layers className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-[#18181B]">{item}</span>
            </div>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/perfil-privacidad" className="ios-btn-primary text-xs">
            Mi Perfil y Derechos ARCO
          </Link>
          <Link to="/" className="ios-btn-secondary text-xs">
            Explorar Catálogo Público
          </Link>
        </div>
          </div>
        </div>
      </div>
    </div>
  );
}
