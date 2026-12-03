import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Menu,
  X,
  UserCheck,
  TrendingUp,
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
import { httpClient } from '../api/httpClient.js';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';
import { ApexLogo } from './ApexLogo.jsx';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bccrRate, setBccrRate] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadBccrRate() {
      try {
        const res = await httpClient.get('/integrations/bccr/current');
        if (active && res.data?.data) {
          setBccrRate(res.data.data);
        }
      } catch {
        // Si el backend no está disponible aún, mantiene estado silencioso sin romper UI
      }
    }
    loadBccrRate();
    return () => {
      active = false;
    };
  }, []);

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
        { to: '/comprador', label: 'Panel', icon: LayoutDashboard },
        { to: '/comprador/garaje', label: 'Garaje', icon: Bike },
        { to: '/comprador/catalogo', label: 'Catálogo', icon: Search },
        { to: '/comprador/visor-3d', label: 'Visor 3D', icon: Box },
        { to: '/comprador/wishlist', label: 'Deseos', icon: Heart },
        { to: '/comprador/solicitudes', label: 'Solicitudes', icon: FileQuestion },
        { to: '/comprador/ordenes', label: 'Órdenes', icon: PackageCheck },
        { to: '/ia', label: 'IA', icon: Cpu },
      ];
    }

    if (user.role === 'colaborador') {
      return [
        { to: '/taller', label: 'Panel Taller', icon: Wrench },
        { to: '/taller/inventario', label: 'Inventario', icon: Package },
        { to: '/taller/cotizaciones', label: 'Cotizaciones', icon: FileQuestion },
        { to: '/taller/pedidos', label: 'Pedidos', icon: Truck },
        { to: '/ia', label: 'Centro IA', icon: Cpu },
      ];
    }

    if (user.role === 'admin') {
      return [
        { to: '/admin', label: 'Panel Admin', icon: ShieldCheck },
        { to: '/admin/moderacion', label: 'Moderación', icon: Package },
        { to: '/admin/modelos-3d', label: 'Modelos 3D', icon: Box },
        { to: '/admin/usuarios', label: 'Usuarios', icon: Users },
        { to: '/admin/operaciones', label: 'Operaciones', icon: Truck },
        { to: '/ia', label: 'Centro IA', icon: Cpu },
        { to: '/auditor', label: 'Auditoría', icon: FileSearch },
      ];
    }

    if (user.role === 'auditor') {
      return [
        { to: '/auditor', label: 'Panel Auditor', icon: FileSearch },
        { to: '/ia', label: 'Centro IA', icon: Cpu },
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
    <header className="sticky top-4 z-50 mx-auto w-full max-w-7xl px-4 sm:px-6">
      <nav className="ios-glass rounded-full px-4 py-2.5 sm:px-6">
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
                PRECISION 3D PARTS
              </span>
            </div>
          </Link>

          {/* Indicador BCCR en vivo */}
          <div className="hidden lg:flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#F5F5F7]/80 px-3.5 py-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-[#6D28D9]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              BCCR USD
            </span>
            {bccrRate ? (
              <span className="font-mono-tech text-xs font-semibold text-[#09090B]">
                C: ₡{Number(bccrRate.buy_rate).toFixed(2)} · V: ₡
                {Number(bccrRate.sell_rate).toFixed(2)}
              </span>
            ) : (
              <span className="font-mono-tech text-xs text-[#52525B]">
                Ref. ₡512.80
              </span>
            )}
          </div>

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
          <div className="hidden md:flex items-center gap-2">
            {isAuthenticated && user ? (
              <>
                <Link
                  to="/perfil-privacidad"
                  title="Mi Perfil y Privacidad Ley 8968"
                  className="ios-pill bg-[#F3E8FF] text-[#6D28D9] font-mono-tech uppercase hover:bg-[#6D28D9] hover:text-white"
                >
                  {user.role}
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
        <div className="ios-card mt-3 p-4 md:hidden">
          <div className="mb-3 flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2">
            <span className="text-xs font-medium text-[#52525B]">BCCR USD/CRC</span>
            <span className="font-mono-tech text-xs font-semibold text-[#09090B]">
              {bccrRate
                ? `₡${Number(bccrRate.buy_rate).toFixed(2)} / ₡${Number(bccrRate.sell_rate).toFixed(2)}`
                : 'Ref. ₡512.80'}
            </span>
          </div>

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
                <div>
                  <p className="text-xs font-semibold text-[#09090B]">{user.full_name}</p>
                  <p className="font-mono-tech text-[11px] text-[#6D28D9] uppercase">
                    {user.role}
                  </p>
                </div>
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
