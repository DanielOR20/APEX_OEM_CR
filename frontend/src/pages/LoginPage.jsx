import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LogIn,
  Eye,
  EyeOff,
  AlertTriangle,
  AlertCircle,
  Loader2,
  UserCheck,
  Wrench,
  Shield,
  FileSearch,
  ArrowRight,
} from 'lucide-react';
import { useAuthController } from '../controllers/authController.js';
import { ApexLogo } from '../components/ApexLogo';
import { QuickAuthButtons } from '../components/QuickAuthButtons';

const IS_DEV_MODE = import.meta.env.DEV;

const DEMO_ACCOUNTS = import.meta.env.DEV
  ? [
      {
        roleLabel: 'Comprador',
        name: 'Daniel Rojas',
        email: 'daniel@apexcr.com',
        password: import.meta.env.VITE_DEMO_BUYER_PASSWORD || '',
        description: 'Garaje personal, visor 3D OEM, cotizador BCCR y pedidos.',
        icon: UserCheck,
      },
      {
        roleLabel: 'Taller Autorizado',
        name: 'MotoASAP Performance CR',
        email: 'taller@motoasap.cr',
        password: import.meta.env.VITE_DEMO_WORKSHOP_PASSWORD || '',
        description: 'Inventario local, gestión de ofertas y despacho en Curridabat.',
        icon: Wrench,
      },
      {
        roleLabel: 'Administrador',
        name: 'Admin General APEX',
        email: 'admin@apexcr.com',
        password: import.meta.env.VITE_DEMO_ADMIN_PASSWORD || '',
        description: 'Moderación de inventario, validación de talleres y catálogo.',
        icon: Shield,
      },
      {
        roleLabel: 'Auditor',
        name: 'Auditor Ley N.° 8968',
        email: 'auditor@apexcr.com',
        password: import.meta.env.VITE_DEMO_AUDITOR_PASSWORD || '',
        description: 'Bitácora inmutable, cumplimiento ARCO y trazabilidad IA.',
        icon: FileSearch,
      },
    ]
  : [];

export function LoginPage() {
  const {
    user,
    isAuthenticated,
    loading,
    executeLogin,
    resolveRoleDashboardPath,
    extractControllerError,
  } = useAuthController();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const sessionExpired = searchParams.get('expired') === '1';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedDemoEmail, setSelectedDemoEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (loading && isAuthenticated && user) {
    return (
      <div className="flex h-full min-h-[50vh] items-center justify-center">
        <div className="ios-card flex items-center gap-3 px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" />
          <span className="text-sm font-medium text-[#52525B]">
            Verificando tu sesión...
          </span>
        </div>
      </div>
    );
  }

  if (!loading && isAuthenticated && user) {
    const fromPath = location.state?.from?.pathname;
    const roleHome = resolveRoleDashboardPath(user?.role);
    const redirectTarget =
      fromPath && fromPath !== '/login' && fromPath !== '/comprador' ? fromPath : roleHome;
    return <Navigate to={redirectTarget} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      const authData = await executeLogin({ email, password });
      const loggedUser = authData?.user;
      const fromPath = location.state?.from?.pathname;
      const roleHome = authData?.dashboardPath || resolveRoleDashboardPath(loggedUser?.role);
      const targetPath =
        fromPath && fromPath !== '/login' && fromPath !== '/comprador' ? fromPath : roleHome;
      navigate(targetPath, { replace: true });
    } catch (err) {
      const apiErr = extractControllerError(err);
      setErrorMsg(apiErr.message || 'Credenciales inválidas. Verifica tu correo y contraseña.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemo = (account) => {
    setEmail(account.email);
    if (account.password) {
      setPassword(account.password);
    }
    setSelectedDemoEmail(account.email);
    setErrorMsg('');
  };

  return (
    <div className="flex flex-1 flex-col py-4">
      <div className="flex-1 py-2">
        <div
          className={`mx-auto flex min-h-full w-full items-center justify-center ${
            IS_DEV_MODE ? 'max-w-6xl' : 'max-w-md'
          }`}
        >
          <div
            className={`grid w-full gap-5 items-stretch ${
              IS_DEV_MODE ? 'lg:grid-cols-12' : 'grid-cols-1'
            }`}
          >
        {/* Login Card */}
        <div className={`${IS_DEV_MODE ? 'lg:col-span-5' : 'w-full'} flex flex-col`}>
          <div className="ios-card-lg flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="flex items-center gap-3">
                <ApexLogo size={36} />
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                    Acceso Verificado
                  </span>
                  <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                    Iniciar sesión en APEX OEM CR
                  </h1>
                </div>
              </div>

              <p className="mt-2 text-xs text-[#52525B]">
                Ingresa con tu cuenta de comprador, taller autorizado, administrador o auditor.
              </p>

              {sessionExpired && (
                <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Tu sesión ha expirado</p>
                    <p className="mt-0.5">Inicia sesión nuevamente para continuar.</p>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div>
                    <p className="font-semibold">No se pudo iniciar sesión</p>
                    <p className="mt-0.5">{errorMsg}</p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1 block text-xs font-semibold text-[#18181B]"
                  >
                    Correo electrónico
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@apexcr.com"
                    className="ios-input py-2 text-xs"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-[#18181B]"
                    >
                      Contraseña
                    </label>
                    <Link
                      to="/recuperar-contrasena"
                      className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                    >
                      ¿Olvidaste tu contraseña?
                    </Link>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="ios-input py-2 pr-10 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#09090B]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="ios-btn-primary w-full py-2 text-xs">
                  <LogIn className="h-4 w-4" />
                  {submitting ? 'Verificando credenciales...' : 'Iniciar sesión'}
                </button>
              </form>

              <div className="my-3 flex items-center gap-2 text-[11px] text-[#52525B]">
                <span className="h-px flex-1 bg-[#E5E7EB]" />
                <span>O ingresa al instante</span>
                <span className="h-px flex-1 bg-[#E5E7EB]" />
              </div>

              <QuickAuthButtons
                compact
                onAuthenticated={(authData) => {
                  const roleHome = getDashboardPathForRole(authData?.user?.role || 'comprador');
                  const fromPath = location.state?.from?.pathname;
                  const targetPath =
                    fromPath && fromPath !== '/login' && fromPath !== '/comprador'
                      ? fromPath
                      : roleHome;
                  navigate(targetPath, { replace: true });
                }}
              />
            </div>

            <div className="mt-4 border-t border-[#E5E7EB] pt-3 text-center text-xs text-[#52525B]">
              ¿Aún no tienes cuenta?{' '}
              <Link
                to="/registro-comprador"
                className="font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
              >
                Regístrate como Comprador
              </Link>{' '}
              o{' '}
              <Link
                to="/registro-taller"
                className="font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
              >
                Afilia tu Taller
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Demo Quick Access Cards (solo en desarrollo local) */}
        {import.meta.env.DEV && (
        <div className="lg:col-span-7 flex flex-col">
          <div className="ios-card-lg flex flex-1 flex-col justify-between p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                  Entorno Académico · Costa Rica
                </span>
                <span className="text-[11px] text-[#52525B]">Autocompletado en 1 clic</span>
              </div>
              <h2 className="mt-2 text-lg font-bold tracking-tight text-[#09090B]">
                Acceso Rápido Demo (4 Roles)
              </h2>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => {
                const Icon = account.icon;
                const isSelected = selectedDemoEmail === account.email;
                return (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => handleFillDemo(account)}
                    className={`ios-card flex flex-col justify-between p-3.5 text-left transition ${
                      isSelected
                        ? 'border-[#6D28D9] bg-[#F3E8FF]/35 ring-2 ring-[#9D00FF]/20'
                        : 'hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="ios-pill bg-[#F3E8FF] text-[11px] text-[#6D28D9]">
                          <Icon className="h-3 w-3" />
                          {account.roleLabel}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-[#09090B]">{account.name}</h3>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#52525B]">
                        {account.description}
                      </p>
                    </div>

                    <div className="mt-2.5 rounded-lg border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1.5 font-mono-tech text-[10px] text-[#18181B]">
                      <div className="truncate">{account.email}</div>
                      {account.password && (
                        <div className="text-[#52525B]">Credencial configurada (.env)</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}
