import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LogIn,
  Eye,
  EyeOff,
  AlertTriangle,
  AlertCircle,
  UserCheck,
  Wrench,
  Shield,
  FileSearch,
  ArrowRight,
} from 'lucide-react';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';
import { extractApiError } from '../api/httpClient';
import { ApexLogo } from '../components/ApexLogo';

const DEMO_ACCOUNTS = [
  {
    roleLabel: 'Comprador',
    name: 'Daniel Rojas',
    email: 'daniel@apexcr.com',
    password: 'Comprador1234!',
    description: 'Garaje personal, visor 3D OEM, cotizador BCCR y pedidos.',
    icon: UserCheck,
  },
  {
    roleLabel: 'Taller Autorizado',
    name: 'MotoASAP Performance CR',
    email: 'taller@motoasap.cr',
    password: 'Taller1234!',
    description: 'Inventario local, gestión de ofertas y despacho en Curridabat.',
    icon: Wrench,
  },
  {
    roleLabel: 'Administrador',
    name: 'Admin General APEX',
    email: 'admin@apexcr.com',
    password: 'Admin1234!',
    description: 'Moderación de inventario, validación de talleres y catálogo.',
    icon: Shield,
  },
  {
    roleLabel: 'Auditor',
    name: 'Auditor Ley N.° 8968',
    email: 'auditor@apexcr.com',
    password: 'Auditor1234!',
    description: 'Bitácora inmutable, cumplimiento ARCO y trazabilidad IA.',
    icon: FileSearch,
  },
];

export function LoginPage() {
  const { login } = useAuth();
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      const authData = await login(email.trim(), password);
      const loggedUser = authData?.user;
      const fromPath = location.state?.from?.pathname;
      const roleHome = getDashboardPathForRole(loggedUser?.role);
      const targetPath = fromPath && fromPath !== '/login' ? fromPath : roleHome;
      navigate(targetPath, { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'Credenciales inválidas. Verifica tu correo y contraseña.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setSelectedDemoEmail(account.email);
    setErrorMsg('');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Login Card */}
        <div className="lg:col-span-6">
          <div className="ios-card-lg p-7 sm:p-9">
            <div className="flex items-center gap-3">
              <ApexLogo size={38} />
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                  Acceso Seguro JWT
                </span>
                <h1 className="text-2xl font-bold tracking-tight text-[#09090B]">
                  Iniciar sesión en APEX OEM CR
                </h1>
              </div>
            </div>

            <p className="mt-3 text-sm text-[#52525B]">
              Ingresa con tu cuenta de comprador, taller autorizado, administrador o auditor.
            </p>

            {sessionExpired && (
              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Tu sesión ha expirado</p>
                  <p className="mt-0.5">
                    Por seguridad cerramos tu sesión anterior. Inicia sesión nuevamente para continuar.
                  </p>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold">No se pudo iniciar sesión</p>
                  <p className="mt-0.5">{errorMsg}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-[#18181B]"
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
                  className="ios-input"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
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
                    className="ios-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#09090B]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="ios-btn-primary mt-2 w-full">
                <LogIn className="h-4 w-4" />
                {submitting ? 'Verificando credenciales...' : 'Iniciar sesión'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#E5E7EB] pt-5 text-center text-xs text-[#52525B]">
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

        {/* 4 Demo Quick Access Cards */}
        <div className="lg:col-span-6">
          <div className="ios-card-lg p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                  Entorno Académico · Costa Rica
                </span>
                <h2 className="mt-2.5 text-xl font-bold tracking-tight text-[#09090B]">
                  Acceso Rápido Demo (1 clic)
                </h2>
                <p className="mt-1 text-xs text-[#52525B]">
                  Haz clic en cualquier rol para autocompletar sus credenciales semilla y probar la experiencia RBAC en vivo.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => {
                const Icon = account.icon;
                const isSelected = selectedDemoEmail === account.email;
                return (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => handleFillDemo(account)}
                    className={`ios-card flex flex-col justify-between p-4 text-left hover:-translate-y-0.5 ${
                      isSelected
                        ? 'border-[#6D28D9] bg-[#F3E8FF]/35 ring-2 ring-[#9D00FF]/20'
                        : 'hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                          <Icon className="h-3.5 w-3.5" />
                          {account.roleLabel}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
                      </div>
                      <h3 className="mt-3 text-sm font-bold text-[#09090B]">{account.name}</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#52525B]">
                        {account.description}
                      </p>
                    </div>

                    <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-2 font-mono-tech text-[11px] text-[#18181B]">
                      <div className="truncate">{account.email}</div>
                      <div className="text-[#52525B]">{account.password}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
