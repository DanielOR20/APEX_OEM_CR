import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Menu,
  X,
  UserCheck,
  ShieldCheck,
  Wrench,
  LayoutDashboard,
  Scale,
  Bike,
  Search,
  Box,
  Heart,
  FileQuestion,
  PackageCheck,
  Package,
  Truck,
  Cpu,
  Users,
  FileSearch,
  Store,
  LogIn,
  UserPlus,
  Activity,
  MessageCircle,
} from 'lucide-react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';
import { getUserInitials } from '../models/userModel.js';
import { resolveBackendAssetUrl } from '../services/apiClient.js';
import { DEFAULT_WHATSAPP_NUMBER, integrationService } from '../services/integrationService.js';
import { ApexLogo } from './ApexLogo.jsx';
import { YezzeniaAvatar } from './YezzeniaAvatar.jsx';
import { getRoleAssistantMeta } from './RoleAssistantWidget.jsx';

const EXACT_END_PATHS = new Set(['/', '/comprador', '/taller', '/admin', '/auditor']);

const ROLE_DISPLAY_LABELS = {
  comprador: 'Comprador',
  colaborador: 'Taller Colaborador',
  admin: 'Administrador',
  auditor: 'Auditor',
};

function buildRoleNavGroups({ isAuthenticated, user }) {
  if (!isAuthenticated || !user) {
    return [
      {
        title: 'Catálogo Público',
        items: [
          { to: '/', label: 'Explorar OEM', icon: Search },
          { to: '/legal', label: 'Políticas Ley 8968', icon: Scale },
        ],
      },
      {
        title: 'Red de Talleres',
        items: [{ to: '/registro-taller', label: 'Soy Taller', icon: Wrench }],
      },
    ];
  }

  if (user.role === 'comprador') {
    return [
      {
        title: 'Catálogo y Garaje',
        items: [
          { to: '/comprador/garaje', label: 'Garaje', icon: Bike },
          { to: '/comprador/catalogo', label: 'Catálogo', icon: Search },
          { to: '/comprador/visor-3d', label: 'Visor 3D', icon: Box },
        ],
      },
      {
        title: 'Gestión y Pedidos',
        items: [
          { to: '/comprador/wishlist', label: 'Deseos', icon: Heart },
          { to: '/comprador/solicitudes', label: 'Solicitudes', icon: FileQuestion },
          { to: '/comprador/ordenes', label: 'Órdenes', icon: PackageCheck },
        ],
      },
      {
        title: 'Cuenta e Información',
        items: [
          { to: '/', label: 'Explorar OEM', icon: Store },
          { to: '/comprador/perfil', label: 'Mi Perfil y Panel', icon: UserCheck },
          { to: '/legal', label: 'Políticas Ley 8968', icon: Scale },
        ],
      },
    ];
  }

  if (user.role === 'colaborador' || user.role === 'taller') {
    return [
      {
        title: 'Operación del Taller',
        items: [
          { to: '/taller', label: 'Panel Taller', icon: Wrench },
          { to: '/taller/inventario', label: 'Inventario', icon: Package },
          { to: '/taller/cotizaciones', label: 'Cotizaciones', icon: FileQuestion },
          { to: '/taller/pedidos', label: 'Pedidos', icon: Truck },
        ],
      },
      {
        title: 'Cuenta y Normativa',
        items: [
          { to: '/perfil-privacidad', label: 'Privacidad y Perfil', icon: UserCheck },
          { to: '/legal', label: 'Políticas Ley 8968', icon: Scale },
        ],
      },
    ];
  }

  if (user.role === 'admin') {
    return [
      {
        title: 'Administración OEM',
        items: [
          { to: '/admin', label: 'Panel Admin', icon: ShieldCheck },
          { to: '/admin/moderacion', label: 'Moderación', icon: Package },
          { to: '/admin/modelos-3d', label: 'Modelos 3D', icon: Box },
          { to: '/admin/operaciones', label: 'Operaciones', icon: Truck },
        ],
      },
      {
        title: 'Gobernanza e IA',
        items: [
          { to: '/admin/usuarios', label: 'Usuarios', icon: Users },
          { to: '/ia', label: 'Automatización', icon: Cpu },
          {
            to: '/admin/ai-metrics',
            label: 'Métricas de IA',
            icon: Activity,
          },
          { to: '/auditor', label: 'Auditoría', icon: FileSearch },
        ],
      },
      {
        title: 'Cuenta y Normativa',
        items: [
          { to: '/perfil-privacidad', label: 'Privacidad y Perfil', icon: UserCheck },
          { to: '/legal', label: 'Políticas Ley 8968', icon: Scale },
        ],
      },
    ];
  }

  if (user.role === 'auditor') {
    return [
      {
        title: 'Auditoría y Control',
        items: [
          { to: '/auditor', label: 'Panel Auditor', icon: FileSearch },
          { to: '/ia', label: 'Auditoría IA', icon: Cpu },
          {
            to: '/admin/ai-metrics',
            label: 'Métricas de IA',
            icon: Activity,
          },
        ],
      },
      {
        title: 'Privacidad y Ley 8968',
        items: [
          { to: '/perfil-privacidad', label: 'Privacidad', icon: UserCheck },
          { to: '/legal', label: 'Políticas Ley 8968', icon: Scale },
        ],
      },
    ];
  }

  return [
    {
      title: 'Mi Espacio',
      items: [
        { to: getDashboardPathForRole(user.role), label: 'Mi Panel', icon: LayoutDashboard },
        { to: '/perfil-privacidad', label: 'Perfil y Privacidad', icon: UserCheck },
        { to: '/legal', label: 'Políticas', icon: Scale },
      ],
    },
  ];
}

function SidebarAvatar({ avatarUrl, avatarImgError, onImgError, fullName, initials }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#6D28D9]/30 bg-[#6D28D9] text-xs font-bold text-white shadow-xs">
      {avatarUrl && !avatarImgError ? (
        <img
          src={avatarUrl}
          alt={fullName}
          onError={onImgError}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );
}

export function Navbar({ assistantOpen = false, onToggleAssistant } = {}) {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  const resolvedAvatarUrl = resolveBackendAssetUrl(user?.avatar_url);
  const hasActiveSession = Boolean(isAuthenticated && user);
  const activeUser = hasActiveSession ? user : null;
  const userInitials = getUserInitials(activeUser?.full_name);
  const profilePath = activeUser?.role === 'comprador' ? '/comprador/perfil' : '/perfil-privacidad';
  const roleLabel = ROLE_DISPLAY_LABELS[activeUser?.role] || activeUser?.role || 'Visitante';
  const assistantMeta = getRoleAssistantMeta(activeUser?.role);
  const navGroups = buildRoleNavGroups({ isAuthenticated: hasActiveSession, user: activeUser });
  const whatsappUrl = integrationService.buildWhatsAppDirectUrl({
    phone: DEFAULT_WHATSAPP_NUMBER,
    message: hasActiveSession
      ? `Hola Soporte APEX OEM CR (${roleLabel}), necesito asistencia desde la plataforma.`
      : 'Hola Soporte APEX OEM CR, deseo consultar sobre repuestos OEM.',
  });

  const handleAssistantClick = (isDrawer) => {
    if (isDrawer) setMobileOpen(false);
    if (typeof onToggleAssistant === 'function') {
      onToggleAssistant();
    } else {
      window.dispatchEvent(new CustomEvent('apex:assistant-toggle'));
    }
  };

  useEffect(() => {
    setAvatarImgError(false);
  }, [user?.avatar_url]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const handleLogout = () => {
    setMobileOpen(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('apex:assistant-close'));
    }
    logout();
    navigate('/login', { replace: true });
  };

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {/* Cabecera superior con Logo y Subtítulo */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E5E7EB]/90 px-4 py-4">
        <Link
          to="/"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-85"
        >
          <ApexLogo size={34} />
          <div className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-sm font-bold tracking-tight text-[#09090B]">
              APEX <span className="text-[#6D28D9]">OEM CR</span>
            </span>
            <span className="mt-1 truncate text-[10px] font-medium tracking-wide text-[#52525B]">
              REPUESTOS ORIGINALES DE FÁBRICA
            </span>
          </div>
        </Link>

        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú lateral"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Centro desplazable con grupos por rol */}
      <nav
        aria-label="Navegación principal"
        className="flex-1 min-h-0 overflow-y-auto apple-scroll px-3 py-4 space-y-5"
      >
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={EXACT_END_PATHS.has(item.to)}
                    onClick={() => isDrawer && setMobileOpen(false)}
                    className={({ isActive }) =>
                      `group flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs transition-all duration-150 ${
                        isActive
                          ? 'border-[#DDD6FE] bg-[#F3E8FF] font-semibold text-[#6D28D9] shadow-xs'
                          : 'border-transparent text-[#52525B] font-medium hover:bg-[#F5F5F7] hover:text-[#09090B]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {Icon && (
                          <Icon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              isActive
                                ? 'text-[#6D28D9]'
                                : 'text-[#71717A] group-hover:text-[#09090B]'
                            }`}
                          />
                        )}
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bloque compacto de Asistente IA por Rol y WhatsApp Soporte */}
      <div className="shrink-0 border-t border-zinc-200/80 bg-[#FAFAFC] px-3 py-2.5 space-y-1.5">
        {hasActiveSession && activeUser && (
          <button
            type="button"
            onClick={() => handleAssistantClick(isDrawer)}
            aria-expanded={assistantOpen}
            className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold transition ${
              assistantOpen
                ? 'border-[#6D28D9] bg-[#6D28D9] text-white shadow-sm'
                : 'border-[#DDD6FE] bg-white text-[#09090B] hover:border-[#6D28D9] hover:bg-[#FAF5FF]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <YezzeniaAvatar
                size={26}
                animated={!assistantOpen}
                className={assistantOpen ? 'ring-2 ring-white/50 rounded-full' : ''}
              />
              <span className="truncate">{assistantMeta.sidebarLabel}</span>
            </span>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold ${
                assistantOpen
                  ? 'bg-white/20 text-white'
                  : activeUser.role === 'admin'
                    ? 'bg-[#EDE9FE] text-[#5B21B6]'
                    : activeUser.role === 'colaborador'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#EFF6FF] text-[#2563EB]'
              }`}
            >
              {activeUser.role === 'auditor'
                ? 'Lectura'
                : activeUser.role === 'admin'
                  ? 'Admin'
                  : activeUser.role === 'colaborador'
                    ? 'Taller'
                    : 'Rider'}
            </span>
          </button>
        )}

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
        >
          <span className="flex items-center gap-2">
            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            <span>WhatsApp Soporte</span>
          </span>
          <span className="font-mono-tech text-[9.5px] uppercase text-emerald-600">En vivo</span>
        </a>
      </div>

      {/* Pie fijo de sesión */}
      <div className="shrink-0 border-t border-zinc-200 bg-white p-3">
        {hasActiveSession && activeUser ? (
          <div className="space-y-2.5">
            <Link
              to={profilePath}
              title="Mi Perfil y Panel"
              onClick={() => isDrawer && setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-2 transition hover:border-[#6D28D9]/40 hover:bg-[#FAF5FF]"
            >
              <SidebarAvatar
                avatarUrl={resolvedAvatarUrl}
                avatarImgError={avatarImgError}
                onImgError={() => setAvatarImgError(true)}
                fullName={activeUser.full_name}
                initials={userInitials}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#09090B]">
                  {activeUser.full_name || 'Usuario APEX'}
                </p>
                <span className="inline-block rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                  {roleLabel}
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="ios-btn-secondary w-full py-2 text-xs"
            >
              <LogOut className="h-3.5 w-3.5 text-[#52525B]" />
              Cerrar sesión
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <Link
              to="/login"
              onClick={() => isDrawer && setMobileOpen(false)}
              className="ios-btn-secondary w-full py-2 text-xs"
            >
              <LogIn className="h-3.5 w-3.5 text-[#52525B]" />
              Iniciar sesión
            </Link>
            <Link
              to="/registro"
              onClick={() => isDrawer && setMobileOpen(false)}
              className="ios-btn-primary w-full py-2 text-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Crear cuenta
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  const desktopSidebar = (
    <aside className="hidden md:flex md:flex-col md:fixed md:top-0 md:left-0 md:bottom-0 md:w-64 md:h-screen md:z-40 bg-white border-r border-zinc-200 shadow-ios-card">
      {renderSidebarContent(false)}
    </aside>
  );

  const mobileDrawer = mobileOpen ? (
    <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-[#09090B]/35 backdrop-blur-xs transition-opacity"
        onClick={() => setMobileOpen(false)}
      />
      <aside className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-zinc-200 bg-white shadow-2xl">
        {renderSidebarContent(true)}
      </aside>
    </div>
  ) : null;

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(desktopSidebar, document.body) : desktopSidebar}

      {/* Barra superior compacta en móvil */}
      <header className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b border-zinc-200 bg-white/95 px-4 backdrop-blur-xl md:hidden">
        <Link to="/" className="flex min-w-0 items-center gap-2">
          <ApexLogo size={28} />
          <div className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-sm font-bold tracking-tight text-[#09090B]">
              APEX <span className="text-[#6D28D9]">OEM CR</span>
            </span>
            <span className="truncate text-[9px] font-medium text-[#52525B]">
              REPUESTOS ORIGINALES DE FÁBRICA
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          {hasActiveSession && activeUser && (
            <Link
              to={profilePath}
              aria-label="Mi Perfil y Panel"
              className="shrink-0"
            >
              <SidebarAvatar
                avatarUrl={resolvedAvatarUrl}
                avatarImgError={avatarImgError}
                onImgError={() => setAvatarImgError(true)}
                fullName={activeUser.full_name}
                initials={userInitials}
              />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menú"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#18181B] shadow-xs hover:bg-[#F5F5F7]"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {mobileDrawer &&
        (typeof document !== 'undefined' ? createPortal(mobileDrawer, document.body) : mobileDrawer)}
    </>
  );
}

export default Navbar;
