import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Mail, CheckCircle2, AlertCircle, ArrowLeft, ShieldCheck } from 'lucide-react';
import { httpClient, extractApiError } from '../api/httpClient';

export function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      const { data } = await httpClient.post('/auth/forgot-password', {
        email: email.trim(),
      });
      setInfoMessage(
        data?.data?.message ||
          'Si el correo existe en nuestra base de datos, se generó un código temporal de 6 dígitos.'
      );
      setStep(2);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMessage(apiErr.message || 'No fue posible procesar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!/^\d{6}$/.test(code.trim())) {
      setErrorMessage('El código de verificación debe ser exactamente de 6 dígitos numéricos.');
      return;
    }

    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      setErrorMessage(
        'La nueva contraseña debe incluir 8+ caracteres, mayúscula, minúscula y dígito.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await httpClient.post('/auth/reset-password', {
        email: email.trim(),
        code: code.trim(),
        new_password: newPassword,
      });
      setInfoMessage(data?.data?.message || 'Contraseña actualizada correctamente.');
      setStep(3);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMessage(apiErr.message || 'El código es inválido, expiró o ya fue utilizado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex-1 min-h-0 apple-scroll py-2 pr-1">
        <div className="mx-auto flex min-h-full w-full max-w-lg items-center justify-center">
          <div className="ios-card-lg w-full p-6 sm:p-7">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a Iniciar Sesión
        </Link>

        <div className="mt-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
              Recuperación Segura · Paso {step} de 3
            </span>
            <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
              Restablecer contraseña
            </h1>
          </div>
        </div>

        {infoMessage && step !== 3 && (
          <div className="mt-5 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/60 p-3.5 text-xs text-[#18181B]">
            <p className="font-semibold text-[#6D28D9]">Código solicitado</p>
            <p className="mt-0.5">{infoMessage}</p>
          </div>
        )}

        {errorMessage && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleRequestCode} className="mt-6 space-y-4">
            <p className="text-sm text-[#52525B]">
              Ingresa el correo asociado a tu cuenta para recibir un código temporal de verificación de 6 dígitos.
            </p>

            <div>
              <label htmlFor="reset-email" className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                Correo electrónico registrado
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@apexcr.com"
                  className="ios-input pl-11"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="ios-btn-primary w-full">
              {submitting ? 'Generando código...' : 'Solicitar código de recuperación'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                Código de 6 dígitos
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="ios-input font-mono-tech tracking-[0.35em] text-center text-base font-bold"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                Nueva contraseña
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="8+ caracteres, mayús, minús y número"
                className="ios-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                Confirmar nueva contraseña
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la contraseña"
                className="ios-input"
              />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="ios-btn-secondary sm:w-1/3"
              >
                Cambiar correo
              </button>
              <button type="submit" disabled={submitting} className="ios-btn-primary sm:w-2/3">
                <ShieldCheck className="h-4 w-4" />
                {submitting ? 'Actualizando...' : 'Confirmar cambio'}
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="mt-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#09090B]">
              ¡Contraseña restablecida con éxito!
            </h2>
            <p className="mt-2 text-sm text-[#52525B]">{infoMessage}</p>
            <Link to="/login" className="ios-btn-primary mt-6 w-full">
              Iniciar sesión con nueva contraseña
            </Link>
          </div>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}
