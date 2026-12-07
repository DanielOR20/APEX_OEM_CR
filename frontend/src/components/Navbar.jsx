import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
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
} from 'lucide-react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';
import { getUserInitials } from '../models/userModel.js';
import { resolveBackendAssetUrl } from '../services/apiClient.js';
import { ApexLogo } from './ApexLogo.jsx';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  const resolvedAvatarUrl = resolveBackendAssetUrl(user?.avatar_url);
  const userInitials = getUserInitials(user?.full_name);
  const profilePath = user?.role === 'comprador' ? '/comprador/perfil' : '/perfil-privacidad';

  useEffect(() => {
    setAvatarImgError(false);
  }, [user?.avatar_url]);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const roleNavLinks = () => {
    if (!isAuthenticated || !user) {
      return [
        { to: '/', label: 'Explorar OEM' },
        { to: '/legal', label: 'Políticas Ley 8968' },
        { to: '/registro-taller', label: 'Soy Taller' },
      ];
    }

    if (user.role === 'comprador') {
      return [
        { to: '/comprador/garaje', label: 'Garaje', icon: Bike },
        { to: '/comprador/catalogo', label: 'Catálogo', icon: Search },
        { to: '/comprador/visor-3d', label: 'Visor 3D', icon: Box },
        { to: '/comprador/wishlist', label: 'Deseos', icon: Heart },
        { to: '/comprador/solicitudes', label: 'Solicitudes', icon: FileQuestion },
        { to: '/comprador/ordenes', label: 'Órdenes', icon: PackageCheck },
      ];
    }

    if (user.role === 'colaborador') {
      return [
        { to: '/taller', label: 'Panel Taller', icon: Wrench },
        { to: '/taller/inventario', label: 'Inventario', icon: Package },
        { to: '/taller/cotizaciones', label: 'Cotizaciones', icon: FileQuestion },
        { to: '/taller/pedidos', label: 'Pedidos', icon: Truck },
      ];
    }

    if (user.role === 'admin') {
      return [
        { to: '/admin', label: 'Panel Admin', icon: ShieldCheck },
        { to: '/admin/moderacion', label: 'Moderación', icon: Package },
        { to: '/admin/modelos-3d', label: 'Modelos 3D', icon: Box },
        { to: '/admin/usuarios', label: 'Usuarios', icon: Users },
        { to: '/admin/operaciones', label: 'Operaciones', icon: Truck },
        { to: '/ia', label: 'Automatización', icon: Cpu },
        { to: '/auditor', label: 'Auditoría', icon: FileSearch },
      ];
    }

    if (user.role === 'auditor') {
      return [
        { to: '/auditor', label: 'Panel Auditor', icon: FileSearch },
        { to: '/ia', label: 'Auditoría IA', icon: Cpu },
        { to: '/perfil-privacidad', label: 'Privacidad', icon: UserCheck },
        { to: '/legal', label: 'Políticas', icon: Scale },
      ];
    }

    return [
      {
        to: getDashboardPathForRole(user.role),
        label: 'Mi Panel',
        icon: LayoutDashboard,
      },
      { to: '/perfil-privacidad', label: 'Perfil y Privacidad', icon: UserCheck },
      { to: '/legal', label: 'Políticas', icon: Scale },
    ];
  };

  const links = roleNavLinks();

  return (
    <header className="relative shrink-0 z-40 mx-auto w-full max-w-7xl px-4 pt-3 pb-2">
      <nav className="ios-glass rounded-full px-4 py-2 sm:px-5">
        <div className="flex items-center justify-between gap-4">
          {/* Marca */}
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-full pr-2 transition-opacity hover:opacity-85"
          >
            <ApexLogo size={32} />
            <div className="flex flex-col leading-none">
              <span className="text-sm font-bold tracking-tight text-[#09090B]">
                APEX <span className="text-[#6D28D9]">OEM CR</span>
              </span>
              <span className="text-[10px] font-medium tracking-wide text-[#52525B]">
                REPUESTOS ORIGINALES DE FÁBRICA
              </span>
            </div>
          </Link>

          {/* Navegación Desktop */}
          <div className="hidden md:flex items-center gap-1.5">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={
                  item.to === '/' ||
                  item.to === '/comprador' ||
                  item.to === '/taller' ||
                  item.to === '/admin' ||
                  item.to === '/auditor'
                }
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-[#F3E8FF] text-[#6D28D9]'
                      : 'text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#09090B]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>

          {/* Acciones de sesión */}
          <div className="hidden md:flex items-center gap-2.5">
            {isAuthenticated && user ? (
              <>
                <Link
                  to={profilePath}
                  title="Mi Perfil y Panel"
                  aria-label="Mi Perfil y Panel"
                  className="group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#6D28D9]/35 bg-[#6D28D9] text-xs font-bold text-white shadow-sm ring-2 ring-[#F3E8FF] transition hover:border-[#9D00FF] hover:scale-105"
                >
                  {resolvedAvatarUrl && !avatarImgError ? (
                    <img
                      src={resolvedAvatarUrl}
                      alt={user.full_name}
                      onError={() => setAvatarImgError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{userInitials}</span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#F5F5F7] transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#52525B]" />
                  Salir
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full px-4 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#F5F5F7] transition-colors"
                >
                  Iniciar sesión
                </Link>
                <Link
                  to="/registro"
                  className="rounded-full bg-[#6D28D9] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#9D00FF] transition-colors"
                >
                  Crear cuenta
                </Link>
              </>
            )}
          </div>

          {/* Botón móvil */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-full p-2 text-[#18181B] hover:bg-[#F5F5F7] md:hidden"
            aria-label="Abrir menú"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Menú móvil desplegable */}
      {mobileOpen && (
        <div className="ios-card absolute left-4 right-4 top-16 z-50 p-4 md:hidden">
          <div className="flex flex-col gap-1">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={
                  item.to === '/' ||
                  item.to === '/comprador' ||
                  item.to === '/taller' ||
                  item.to === '/admin' ||
                  item.to === '/auditor'
                }
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-2xl px-4 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#F3E8FF] text-[#6D28D9]'
                      : 'text-[#18181B] hover:bg-[#F5F5F7]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>

          <div className="mt-3 border-t border-[#E5E7EB] pt-3">
            {isAuthenticated && user ? (
              <div className="flex items-center justify-between gap-3">
                <Link
                  to={profilePath}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-w-0 items-center gap-2.5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#6D28D9]/30 bg-[#6D28D9] text-xs font-bold text-white">
                    {resolvedAvatarUrl && !avatarImgError ? (
                      <img
                        src={resolvedAvatarUrl}
                        alt={user.full_name}
                        onError={() => setAvatarImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{userInitials}</span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#09090B]">
                      {user.full_name}
                    </p>
                    <p className="font-mono-tech text-[11px] font-semibold text-[#6D28D9]">
                      Mi Perfil y Panel
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="ios-btn-secondary py-2 px-4 text-xs"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Salir
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="ios-btn-secondary py-2.5 text-xs"
                >
                  Iniciar sesión
                </Link>
                <Link
                  to="/registro"
                  onClick={() => setMobileOpen(false)}
                  className="ios-btn-primary py-2.5 text-xs"
                >
                  Crear cuenta
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
