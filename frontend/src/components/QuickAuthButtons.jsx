import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../api/httpClient';
import { IosModal } from './ui/IosUiControls';

function GoogleLogoSvg() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function QuickAuthButtons({ onAuthenticated, compact = false }) {
  const { loginWithGoogle, requestPhoneOtp, verifyPhoneOtp } = useAuth();

  // Modal Google
  const [googleOpen, setGoogleOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('daniel.mora@gmail.com');
  const [googleName, setGoogleName] = useState('Daniel Mora CR');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');

  // Modal Teléfono OTP (+506)
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneDigits, setPhoneDigits] = useState('88452210');
  const [otpStep, setOtpStep] = useState('request'); // 'request' | 'verify'
  const [otpCode, setOtpCode] = useState('');
  const [otpFullName, setOtpFullName] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  const handleGoogleSubmit = async (e) => {
    e.preventDefault();
    setGoogleError('');
    setGoogleLoading(true);
    try {
      const data = await loginWithGoogle({
        email: googleEmail.trim(),
        full_name: googleName.trim() || googleEmail.split('@')[0],
      });
      setGoogleOpen(false);
      if (typeof onAuthenticated === 'function') {
        onAuthenticated(data);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setGoogleError(apiErr.message || 'No se pudo autenticar con Google.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setPhoneError('');
    setPhoneLoading(true);
    try {
      const clean8 = phoneDigits.replace(/\D/g, '').slice(-8);
      const res = await requestPhoneOtp(`+506 ${clean8}`);
      setOtpStep('verify');
      setDevOtpHint(res?.dev_otp_preview || '');
    } catch (err) {
      const apiErr = extractApiError(err);
      setPhoneError(apiErr.message || 'No se pudo enviar el código de verificación.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setPhoneError('');
    setPhoneLoading(true);
    try {
      const clean8 = phoneDigits.replace(/\D/g, '').slice(-8);
      const data = await verifyPhoneOtp({
        phone: `+506 ${clean8}`,
        code: otpCode.trim(),
        ...(otpFullName.trim() ? { full_name: otpFullName.trim() } : {}),
      });
      setPhoneOpen(false);
      if (typeof onAuthenticated === 'function') {
        onAuthenticated(data);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setPhoneError(apiErr.message || 'Código inválido o expirado.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleGoogleClick = () => {
    setGoogleError('');
    // Si Google Identity Services oficial está montado con Client ID real lo dispara; si no, abre selector rápido
    if (window.google?.accounts?.id && import.meta.env.VITE_GOOGLE_CLIENT_ID) {
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: async (response) => {
          if (!response?.credential) return;
          setGoogleLoading(true);
          try {
            const data = await loginWithGoogle({ credential: response.credential });
            if (typeof onAuthenticated === 'function') onAuthenticated(data);
          } catch (err) {
            setGoogleError(extractApiError(err).message || 'Error validando token de Google.');
            setGoogleOpen(true);
          } finally {
            setGoogleLoading(false);
          }
        },
      });
      window.google.accounts.id.prompt();
      return;
    }
    setGoogleOpen(true);
  };

  return (
    <>
      <div className={`grid gap-2 ${compact ? 'sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        <button
          type="button"
          onClick={handleGoogleClick}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#09090B] shadow-2xs transition hover:border-[#6D28D9]/40 hover:bg-[#F5F5F7]"
        >
          <GoogleLogoSvg />
          <span>Continuar con Google</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setPhoneError('');
            setOtpStep('request');
            setOtpCode('');
            setDevOtpHint('');
            setPhoneOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#09090B] shadow-2xs transition hover:border-[#6D28D9]/40 hover:bg-[#F5F5F7]"
        >
          <Smartphone className="h-4 w-4 text-[#6D28D9]" />
          <span>Ingresar con Número de Teléfono</span>
        </button>
      </div>

      {/* Modal Continuar con Google */}
      <IosModal
        open={googleOpen}
        onClose={() => setGoogleOpen(false)}
        title="Continuar con Google"
        subtitle="Acceso rápido verificado · APEX OEM CR"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleGoogleSubmit} className="space-y-3 text-xs">
          {googleError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{googleError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block font-semibold text-[#18181B]">
              Cuenta Google (Correo)
            </label>
            <input
              type="email"
              required
              value={googleEmail}
              onChange={(e) => setGoogleEmail(e.target.value)}
              placeholder="tu.nombre@gmail.com"
              className="ios-input py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#18181B]">
              Nombre público
            </label>
            <input
              type="text"
              required
              value={googleName}
              onChange={(e) => setGoogleName(e.target.value)}
              placeholder="Nombre completo"
              className="ios-input py-2 text-xs"
            />
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
            Al continuar aceptas nuestra Política de Privacidad (Ley N.° 8968).
          </p>

          <button type="submit" disabled={googleLoading} className="ios-btn-primary w-full py-2 text-xs">
            {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleLogoSvg />}
            {googleLoading ? 'Verificando con Google...' : 'Autorizar e Ingresar'}
          </button>
        </form>
      </IosModal>

      {/* Modal Teléfono +506 con Verificación OTP 6 dígitos */}
      <IosModal
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        title="Ingresar con Número de Teléfono"
        subtitle="Verificación segura de 6 dígitos para Costa Rica (+506)"
        maxWidth="max-w-md"
      >
        {phoneError && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{phoneError}</span>
          </div>
        )}

        {otpStep === 'request' ? (
          <form onSubmit={handleRequestOtp} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-[#18181B]">
                Número móvil Costa Rica
              </label>
              <div className="flex items-center gap-2">
                <span className="shrink-0 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2 font-mono-tech text-xs font-bold text-[#09090B]">
                  +506
                </span>
                <input
                  type="tel"
                  required
                  value={phoneDigits}
                  onChange={(e) => setPhoneDigits(e.target.value.replace(/[^\d-]/g, '').slice(0, 9))}
                  placeholder="8845-2210"
                  className="ios-input flex-1 py-2 font-mono-tech text-xs"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#52525B]">
                Enviaremos un código temporal válido por 5 minutos (máximo 3 intentos).
              </p>
            </div>

            <button type="submit" disabled={phoneLoading} className="ios-btn-primary w-full py-2 text-xs">
              {phoneLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Smartphone className="h-4 w-4" />
              )}
              {phoneLoading ? 'Enviando código...' : 'Enviar código de 6 dígitos'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3 text-xs">
            {devOtpHint && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/60 p-2.5 text-[11px] text-[#09090B]">
                <span>
                  Código generado: <strong className="font-mono-tech text-[#6D28D9]">{devOtpHint}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setOtpCode(devOtpHint)}
                  className="rounded-lg bg-[#6D28D9] px-2 py-1 text-[10px] font-bold text-white"
                >
                  Usar código
                </button>
              </div>
            )}

            <div>
              <label className="mb-1 block font-semibold text-[#18181B]">
                Código de verificación (6 dígitos)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="ios-input py-2 text-center font-mono-tech text-base font-bold tracking-[0.35em]"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[#18181B]">
                Tu nombre (opcional si eres nuevo)
              </label>
              <input
                type="text"
                value={otpFullName}
                onChange={(e) => setOtpFullName(e.target.value)}
                placeholder="Ej. Carlos Mora"
                className="ios-input py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOtpStep('request');
                  setPhoneError('');
                }}
                className="ios-btn-secondary py-2 text-xs"
              >
                Cambiar número
              </button>
              <button type="submit" disabled={phoneLoading} className="ios-btn-primary py-2 text-xs">
                {phoneLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {phoneLoading ? 'Verificando...' : 'Verificar e Ingresar'}
              </button>
            </div>
          </form>
        )}
      </IosModal>
    </>
  );
}

export default QuickAuthButtons;
