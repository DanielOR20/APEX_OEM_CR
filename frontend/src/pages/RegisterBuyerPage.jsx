import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  useAuthController,
  useCostaRicaRegistryAutoFill,
} from '../controllers/authController.js';
import { QuickAuthButtons } from '../components/QuickAuthButtons';

const PHONE_REGEX = /^\+506[\s-]?\d{4}[\s-]?\d{4}$/;

export function RegisterBuyerPage() {
  const {
    executeRegisterBuyer,
    resolveRoleDashboardPath,
    extractControllerError: extractApiError,
  } = useAuthController();
  const navigate = useNavigate();

  const [nationalId, setNationalId] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+506 ');

  const { searchingRegistry, registryVerified } = useCostaRicaRegistryAutoFill({
    cedula: nationalId,
    onMatch: (res) => {
      if (res?.full_name) {
        setFullName(res.full_name);
      }
    },
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Ley N.° 8968: strictly unchecked by default
  const [acceptedPrivacyPolicy, setAcceptedPrivacyPolicy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState({ message: '', details: [] });

  const passwordChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
  };

  const isPasswordStrong =
    passwordChecks.length && passwordChecks.upper && passwordChecks.lower && passwordChecks.digit;
  const isPhoneValid = PHONE_REGEX.test(phone.trim());
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorState({ message: '', details: [] });

    if (!isPhoneValid) {
      setErrorState({
        message: 'El teléfono debe tener formato válido de Costa Rica (+506 XXXX-XXXX).',
        details: [],
      });
      return;
    }

    if (!isPasswordStrong) {
      setErrorState({
        message:
          'La contraseña debe tener al menos 8 caracteres, incluyendo mayúscula, minúscula y número.',
        details: [],
      });
      return;
    }

    if (!passwordsMatch) {
      setErrorState({
        message: 'Las contraseñas ingresadas no coinciden.',
        details: [],
      });
      return;
    }

    if (!acceptedPrivacyPolicy || !acceptedTerms) {
      setErrorState({
        message:
          'Debes aceptar expresamente la Política de Privacidad (Ley N.° 8968) y los Términos de Uso.',
        details: [],
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await executeRegisterBuyer({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        ...(nationalId.trim() ? { national_id: nationalId.trim() } : {}),
        password,
        accepted_privacy_policy: true,
        accepted_terms: true,
      });

      const targetPath = result?.dashboardPath || resolveRoleDashboardPath(result?.user?.role || 'comprador');
      navigate(targetPath, { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorState({
        message: apiErr.message || 'No fue posible completar el registro de comprador.',
        details: Array.isArray(apiErr.details) ? apiErr.details : [],
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex-1 min-h-0 apple-scroll py-2 pr-1">
        <div className="mx-auto flex min-h-full w-full max-w-3xl items-center justify-center">
          <div className="ios-card-lg w-full p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Registro Protegido · Ley N.° 8968 CR
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
              Crear cuenta de Comprador
            </h1>
          </div>
          <div className="text-xs text-[#52525B]">
            ¿Ya tienes cuenta?{' '}
            <Link to="/login" className="font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
              Inicia sesión
            </Link>
          </div>
        </div>

        <div className="mt-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-2.5">
          <QuickAuthButtons
            compact
            onAuthenticated={(authData) => {
              const targetPath = resolveRoleDashboardPath(authData?.user?.role || 'comprador');
              navigate(targetPath, { replace: true });
            }}
          />
        </div>

        {errorState.message && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">{errorState.message}</p>
                {errorState.details.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {errorState.details.map((d, idx) => (
                      <li key={idx}>
                        {d.field ? `${d.field}: ` : ''}
                        {d.message || JSON.stringify(d)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="buyer-cedula" className="mb-1 block text-xs font-semibold text-[#18181B]">
                Cédula (CR · opcional)
              </label>
              <div className="relative">
                <input
                  id="buyer-cedula"
                  type="text"
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                  placeholder="1-1456-0789"
                  className="ios-input py-2 pr-7 font-mono-tech text-xs"
                />
                {searchingRegistry && (
                  <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6D28D9]" />
                )}
              </div>
              {registryVerified && (
                <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  Verificado en Registro Civil / Hacienda CR
                </p>
              )}
            </div>

            <div>
              <label htmlFor="buyer-name" className="mb-1 block text-xs font-semibold text-[#18181B]">
                Nombre completo
              </label>
              <input
                id="buyer-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Daniel Rojas Quesada"
                className="ios-input py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="buyer-email"
                className="mb-1 block text-xs font-semibold text-[#18181B]"
              >
                Correo electrónico
              </label>
              <input
                id="buyer-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@correo.cr"
                className="ios-input py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="buyer-phone"
                className="mb-1 block text-xs font-semibold text-[#18181B]"
              >
                Teléfono (+506 XXXX-XXXX)
              </label>
              <input
                id="buyer-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+506 8888-8888"
                className="ios-input font-mono-tech py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="buyer-password"
                className="mb-1 block text-xs font-semibold text-[#18181B]"
              >
                Contraseña segura
              </label>
              <div className="relative">
                <input
                  id="buyer-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="ios-input py-2 pr-10 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#52525B] hover:bg-[#F5F5F7]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="buyer-confirm-password"
                className="mb-1 block text-xs font-semibold text-[#18181B]"
              >
                Confirmar contraseña
              </label>
              <input
                id="buyer-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la contraseña"
                className="ios-input py-2 text-xs"
              />
            </div>
          </div>

          {/* Password strength criteria */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2 text-[11px] sm:grid-cols-4">
            {[
              { ok: passwordChecks.length, label: '8+ caracteres' },
              { ok: passwordChecks.upper, label: '1 mayúscula' },
              { ok: passwordChecks.lower, label: '1 minúscula' },
              { ok: passwordChecks.digit, label: '1 número' },
            ].map((item) => (
              <div
                key={item.label}
                className={`flex items-center gap-1.5 font-medium ${
                  item.ok ? 'text-[#6D28D9]' : 'text-[#52525B]'
                }`}
              >
                {item.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-[#52525B]/50" />
                )}
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          {/* Ley 8968 Explicit Unchecked Consent Checkboxes */}
          <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-3">
            <p className="text-xs font-semibold text-[#09090B]">
              Consentimiento Expreso e Informado (Ley N.° 8968)
            </p>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#18181B]">
              <input
                type="checkbox"
                checked={acceptedPrivacyPolicy}
                onChange={(e) => setAcceptedPrivacyPolicy(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9] focus:ring-[#9D00FF]"
              />
              <span>
                He leído y autorizo expresamente el tratamiento de mis datos personales conforme a la{' '}
                <Link to="/legal" className="font-semibold text-[#6D28D9] underline">
                  Política de Privacidad y Ley N.° 8968 de Costa Rica
                </Link>
                .
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#18181B]">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9] focus:ring-[#9D00FF]"
              />
              <span>
                Acepto los{' '}
                <Link to="/legal" className="font-semibold text-[#6D28D9] underline">
                  Términos y Condiciones de Uso
                </Link>{' '}
                de la plataforma APEX OEM CR.
              </span>
            </label>
          </div>

          <button type="submit" disabled={submitting} className="ios-btn-primary w-full py-2.5 text-xs">
            <UserPlus className="h-4 w-4" />
            {submitting ? 'Registrando cuenta...' : 'Crear cuenta de Comprador'}
          </button>
        </form>
        </div>
        </div>
      </div>
    </div>
  );
}
