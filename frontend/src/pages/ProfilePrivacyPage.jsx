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
  MapPin,
} from 'lucide-react';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';
import { httpClient, extractApiError } from '../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../components/ui/IosUiControls';
import {
  DeliveryProfileForm,
  isDeliveryProfileComplete,
} from '../components/DeliveryProfileForm';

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
  const [activeTab, setActiveTab] = useState('perfil');
  const [consentsPage, setConsentsPage] = useState(1);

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
  const {
    pageItems: consentItems,
    currentPage: safeConsentPage,
    totalPages: totalConsentPages,
    totalItems: totalConsents,
  } = paginateItems(consents, consentsPage, 3);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Compact Header + Tabs */}
      <div className="ios-card-lg shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Mi Perfil y Privacidad · Ley N.° 8968 CR
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-[#09090B]">
              Control de Datos Personales y Derechos ARCO
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'perfil', label: 'Mi Perfil' },
                { id: 'entrega', label: 'Datos y Entrega' },
                { id: 'consentimientos', label: `Consentimientos (${consents.length})` },
                { id: 'baja', label: 'Baja / ARCO' },
              ]}
            />
            <Link
              to={getDashboardPathForRole(profile?.role)}
              className="ios-btn-secondary py-1.5 px-3 text-xs"
            >
              Panel
            </Link>
            <button
              type="button"
              onClick={loadMe}
              disabled={loadingProfile}
              className="ios-btn-secondary py-1.5 px-3 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingProfile ? 'animate-spin' : ''}`} />
              Sincronizar
            </button>
          </div>
        </div>

        {profileError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{profileError}</span>
          </div>
        )}
      </div>

      {/* Main Viewport Area */}
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {activeTab === 'perfil' && (
          <div className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between p-5">
            <div>
              <h2 className="text-base font-bold text-[#09090B]">Identidad de la Cuenta</h2>
              <p className="text-xs text-[#52525B]">
                Información registrada de tu perfil en APEX OEM CR.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
                <div className="flex items-center gap-2 text-xs text-[#52525B]">
                  <User className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Titular de la cuenta
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#09090B]">{profile?.full_name || '—'}</p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
                <span className="text-xs text-[#52525B]">Correo registrado</span>
                <p className="mt-1.5 truncate font-mono-tech text-xs font-semibold text-[#09090B]">
                  {profile?.email || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
                <span className="text-xs text-[#52525B]">Teléfono</span>
                <p className="mt-1.5 font-mono-tech text-xs font-semibold text-[#09090B]">
                  {profile?.phone || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
                <span className="text-xs text-[#52525B]">Tipo de cuenta</span>
                <p className="mt-1.5 text-xs font-bold uppercase tracking-wide text-[#6D28D9]">
                  {profile?.role || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
                <span className="text-xs text-[#52525B]">Estado de cuenta</span>
                <p className="mt-1.5 font-mono-tech text-xs font-semibold text-[#09090B]">
                  {profile?.status || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
                <span className="text-xs text-[#52525B]">Miembro desde</span>
                <p className="mt-1.5 font-mono-tech text-xs font-semibold text-[#09090B]">
                  {formatDateTime(profile?.created_at)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#52525B]">
              <div className="flex items-center gap-2">
                {isDeliveryProfileComplete(profile) ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Dirección de entrega completa
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('entrega')}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 border border-amber-200 hover:bg-amber-100"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Completar cédula y dirección de entrega →
                  </button>
                )}
              </div>
              <Link to="/legal" className="font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
                Consultar políticas vigentes →
              </Link>
            </div>
          </div>
        )}

        {activeTab === 'entrega' && (
          <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between overflow-y-auto p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">
                  Datos Personales y Dirección de Entrega
                </h2>
                <p className="text-xs text-[#52525B]">
                  Obligatorios para emitir factura electrónica y coordinar entregas puerta a puerta en Costa Rica.
                </p>
              </div>
              {profile?.is_trusted_customer && (
                <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9] text-[11px]">
                  Cliente Verificado ({profile.completed_orders_count || 0} órdenes)
                </span>
              )}
            </div>

            <div className="flex-1">
              <DeliveryProfileForm
                initialUser={profile}
                onSaved={(updatedUser) => {
                  if (updatedUser) setProfile(updatedUser);
                }}
              />
            </div>
          </section>
        )}

        {activeTab === 'consentimientos' && (
          <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-5">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                  <FileCheck2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#09090B]">
                    Historial de Consentimientos Firmados
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    Evidencia auditable vinculada a tu cuenta.
                  </p>
                </div>
              </div>
              <Link to="/legal" className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
                Leer políticas →
              </Link>
            </div>

            {consents.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 text-xs text-[#52525B]">
                No hay registros de consentimiento asociados todavía.
              </div>
            ) : (
              <div className="flex-1 min-h-0 space-y-2.5 overflow-hidden">
                {consentItems.map((consent) => (
                  <div
                    key={consent.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#09090B]">
                          {consent.policy?.title || consent.purpose || 'Consentimiento registrado'}
                        </span>
                        {consent.policy?.version && (
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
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

            <IosPagination
              currentPage={safeConsentPage}
              totalPages={totalConsentPages}
              totalItems={totalConsents}
              itemLabel="consentimientos"
              onPageChange={setConsentsPage}
            />
          </section>
        )}

        {activeTab === 'baja' && (
          <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between border-red-200/80 p-5 overflow-hidden">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-red-600">
                  Derecho de Cancelación y Supresión · Art. 7 Ley N.° 8968
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-[#09090B]">
                  Solicitar Baja o Anonimización de Cuenta
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  Si no posees órdenes activas en tránsito ni reclamos abiertos, el sistema anonimizará tus datos identificables conservando únicamente las evidencias tributarias exigidas por ley.
                </p>
              </div>
            </div>

            {deletionError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{deletionError}</span>
              </div>
            )}

            {deletionResult ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-3">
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
              <form onSubmit={handleDeletionSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="deletion-reason"
                    className="mb-1 block text-xs font-semibold text-[#18181B]"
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
                    className="ios-input resize-none text-xs"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs text-[#18181B]">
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
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50 transition"
                >
                  <Trash2 className="h-4 w-4" />
                  {submittingDeletion
                    ? 'Procesando solicitud...'
                    : 'Enviar solicitud de baja (Ley N.° 8968)'}
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
