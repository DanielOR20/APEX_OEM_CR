import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  ShieldCheck,
  FileCheck2,
  Trash2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';
import { httpClient, extractApiError } from '../api/httpClient';

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('es-CR', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProfilePrivacyPage() {
  const { user, refreshProfile, clearSession } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(user);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState('');

  // ARCO deletion request state
  const [reason, setReason] = useState('');
  const [confirmDeletion, setConfirmDeletion] = useState(false);
  const [submittingDeletion, setSubmittingDeletion] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionResult, setDeletionResult] = useState(null);

  const loadMe = async () => {
    setLoadingProfile(true);
    setProfileError('');
    try {
      const fresh = await refreshProfile();
      if (fresh) {
        setProfile(fresh);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setProfileError(apiErr.message || 'No fue posible actualizar los datos del perfil.');
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeletionSubmit = async (e) => {
    e.preventDefault();
    setDeletionError('');

    if (reason.trim().length < 5) {
      setDeletionError('Indica un motivo claro (mínimo 5 caracteres) para auditar tu solicitud.');
      return;
    }

    if (!confirmDeletion) {
      setDeletionError('Debes marcar la casilla de confirmación antes de enviar la solicitud ARCO.');
      return;
    }

    setSubmittingDeletion(true);
    try {
      const { data } = await httpClient.post('/privacy/deletion-request', {
        reason: reason.trim(),
      });
      setDeletionResult(data?.data || { message: 'Solicitud procesada.' });
    } catch (err) {
      const apiErr = extractApiError(err);
      setDeletionError(apiErr.message || 'No fue posible procesar la solicitud de baja.');
    } finally {
      setSubmittingDeletion(false);
    }
  };

  const handleExitAnonymized = () => {
    clearSession();
    navigate('/login', { replace: true });
  };

  const consents = Array.isArray(profile?.consents) ? profile.consents : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header Card */}
      <div className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Mi Perfil y Privacidad · Ley N.° 8968 CR
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Control de Datos Personales y Derechos ARCO
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Visualiza tus datos registrados, la bitácora inmutable de consentimientos firmados y ejerce tu derecho de cancelación o baja.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={getDashboardPathForRole(profile?.role)}
              className="ios-btn-secondary px-4 py-2 text-xs"
            >
              Ir a mi Panel
            </Link>
            <button
              type="button"
              onClick={loadMe}
              disabled={loadingProfile}
              className="ios-btn-secondary px-3.5 py-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingProfile ? 'animate-spin' : ''}`} />
              Sincronizar
            </button>
          </div>
        </div>

        {profileError && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{profileError}</span>
          </div>
        )}

        {/* User Identity Grid */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <div className="flex items-center gap-2 text-xs text-[#52525B]">
              <User className="h-3.5 w-3.5 text-[#6D28D9]" />
              Titular de la cuenta
            </div>
            <p className="mt-1 text-sm font-bold text-[#09090B]">{profile?.full_name || '—'}</p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <span className="text-xs text-[#52525B]">Correo registrado</span>
            <p className="mt-1 truncate font-mono-tech text-xs font-semibold text-[#09090B]">
              {profile?.email || '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <span className="text-xs text-[#52525B]">Teléfono</span>
            <p className="mt-1 font-mono-tech text-xs font-semibold text-[#09090B]">
              {profile?.phone || '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <span className="text-xs text-[#52525B]">Rol RBAC</span>
            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[#6D28D9]">
              {profile?.role || '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <span className="text-xs text-[#52525B]">Estado de cuenta</span>
            <p className="mt-1 font-mono-tech text-xs font-semibold text-[#09090B]">
              {profile?.status || '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <span className="text-xs text-[#52525B]">Miembro desde</span>
            <p className="mt-1 font-mono-tech text-xs font-semibold text-[#09090B]">
              {formatDateTime(profile?.created_at)}
            </p>
          </div>
        </div>
      </div>

      {/* Consents Ledger */}
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#09090B]">
                Historial de Consentimientos Firmados
              </h2>
              <p className="text-xs text-[#52525B]">
                Evidencia auditable de aceptación informada vinculada a tu cuenta.
              </p>
            </div>
          </div>

          <Link to="/legal" className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
            Leer políticas completas →
          </Link>
        </div>

        {consents.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 text-xs text-[#52525B]">
            No hay registros de consentimiento asociados todavía.
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {consents.map((consent) => (
              <div
                key={consent.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#09090B]">
                      {consent.policy?.title || consent.purpose || 'Consentimiento registrado'}
                    </span>
                    {consent.policy?.version && (
                      <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                        v{consent.policy.version}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#52525B]">
                    Finalidad: <span className="font-medium text-[#18181B]">{consent.purpose}</span>
                  </p>
                </div>

                <div className="text-left sm:text-right font-mono-tech text-[11px] text-[#52525B]">
                  <div className="font-semibold text-[#18181B]">
                    {formatDateTime(consent.accepted_at)}
                  </div>
                  <div>IP: {consent.ip_address || 'no registrada'}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ARCO Deletion / Anonymization Request */}
      <section className="ios-card-lg border-red-200/80 p-7 sm:p-9">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-red-600">
              Derecho de Cancelación y Supresión · Art. 7 Ley N.° 8968
            </span>
            <h2 className="mt-1 text-lg font-bold text-[#09090B]">
              Solicitar Baja o Anonimización de Cuenta
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Si no posees órdenes activas en tránsito ni reclamos de garantía abiertos, el sistema anonimizará tus datos identificables conservando únicamente las evidencias tributarias mínimas exigidas por ley. Si existen operaciones en curso, la solicitud quedará en retención controlada hasta su cierre.
            </p>
          </div>
        </div>

        {deletionError && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{deletionError}</span>
          </div>
        )}

        {deletionResult ? (
          <div className="mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 space-y-4">
            <div className="flex items-start gap-3">
              {deletionResult.anonymized ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div>
                <h3 className="text-sm font-bold text-[#09090B]">
                  {deletionResult.anonymized
                    ? 'Datos Personales Anonimizados Correctamente'
                    : 'Solicitud Registrada con Retención Legal Controlada'}
                </h3>
                <p className="mt-1 text-xs text-[#18181B]">{deletionResult.message}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-3">
                <span className="text-[#52525B]">Estado de solicitud:</span>
                <div className="mt-0.5 font-mono-tech font-bold text-[#09090B]">
                  {deletionResult.deletionRequest?.status || 'procesada'}
                </div>
                {deletionResult.deletionRequest?.resolution_notes && (
                  <p className="mt-1 text-[11px] text-[#52525B]">
                    {deletionResult.deletionRequest.resolution_notes}
                  </p>
                )}
              </div>

              {deletionResult.retentionSummary && (
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 font-mono-tech space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#52525B]">Órdenes en tránsito:</span>
                    <span className="font-bold">
                      {deletionResult.retentionSummary.activeTransitOrdersCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#52525B]">Reclamos abiertos:</span>
                    <span className="font-bold">
                      {deletionResult.retentionSummary.openWarrantyClaimsCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#52525B]">Historial total órdenes:</span>
                    <span className="font-bold">
                      {deletionResult.retentionSummary.totalOrdersCount}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {deletionResult.anonymized && (
              <button type="button" onClick={handleExitAnonymized} className="ios-btn-primary text-xs">
                <LogOut className="h-4 w-4" />
                Cerrar sesión y finalizar
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleDeletionSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="deletion-reason"
                className="mb-1.5 block text-xs font-semibold text-[#18181B]"
              >
                Motivo de la solicitud ARCO
              </label>
              <textarea
                id="deletion-reason"
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ej. Ya no utilizo la plataforma y deseo ejercer mi derecho de cancelación de datos personales."
                className="ios-input resize-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 text-xs text-[#18181B]">
              <input
                type="checkbox"
                checked={confirmDeletion}
                onChange={(e) => setConfirmDeletion(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-red-600 focus:ring-red-500"
              />
              <span>
                Confirmo mi voluntad expresa de solicitar la baja y anonimización de mis datos personales bajo la Ley N.° 8968.
              </span>
            </label>

            <button
              type="submit"
              disabled={submittingDeletion}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50 transition"
            >
              <Trash2 className="h-4 w-4" />
              {submittingDeletion
                ? 'Procesando solicitud...'
                : 'Enviar solicitud de baja (Ley N.° 8968)'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
