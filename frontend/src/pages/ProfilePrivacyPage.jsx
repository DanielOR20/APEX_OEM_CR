import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
  Camera,
  Upload,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';
import { useAuthController } from '../controllers/authController.js';
import { getUserInitials } from '../models/userModel.js';
import { httpClient, extractApiError } from '../api/httpClient';
import { resolveBackendAssetUrl } from '../services/apiClient.js';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../components/ui/IosUiControls';
import {
  DeliveryProfileForm,
  isDeliveryProfileComplete,
} from '../components/DeliveryProfileForm';
import { BuyerDashboardPage } from './buyer/BuyerDashboardPage';

const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
const ALLOWED_AVATAR_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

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

function normalizeInitialTab(rawTab, isBuyer) {
  const clean = String(rawTab || '').trim().toLowerCase();
  if (clean === 'panel' && isBuyer) return 'panel';
  if (clean === 'seguridad' || clean === 'consentimientos' || clean === 'baja') {
    return 'seguridad';
  }
  return 'perfil';
}

export function ProfilePrivacyPage() {
  const { user, refreshProfile, clearSession } = useAuth();
  const { uploadAvatar, changePassword, validatePasswordStrength } = useAuthController();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isBuyer = user?.role === 'comprador';
  const [profile, setProfile] = useState(user);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [activeTab, setActiveTab] = useState(() =>
    normalizeInitialTab(searchParams.get('tab'), isBuyer)
  );
  const [consentsPage, setConsentsPage] = useState(1);

  // Estado para subida de foto de perfil (avatar_url)
  const avatarInputRef = useRef(null);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('');
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState('');
  const [avatarError, setAvatarError] = useState('');

  // Estado para cambio de contraseña autenticado
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Estado ARCO (Ley N.° 8968)
  const [reason, setReason] = useState('');
  const [deletionPassword, setDeletionPassword] = useState('');
  const [showDeletionPassword, setShowDeletionPassword] = useState(false);
  const [confirmDeletion, setConfirmDeletion] = useState(false);
  const [submittingDeletion, setSubmittingDeletion] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionResult, setDeletionResult] = useState(null);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(normalizeInitialTab(tabParam, user?.role === 'comprador'));
    }
  }, [searchParams, user?.role]);

  useEffect(() => {
    setAvatarImgError(false);
  }, [profile?.avatar_url]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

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

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextTab === 'perfil') {
        next.delete('tab');
      } else {
        next.set('tab', nextTab);
      }
      return next;
    });
  };

  const handleAvatarFileSelect = (e) => {
    setAvatarError('');
    setAvatarMessage('');
    const file = e.target.files?.[0];
    if (!file) return;

    const extOk = /\.(jpg|jpeg|png|webp)$/i.test(file.name);
    const mimeOk = ALLOWED_AVATAR_MIME.has(String(file.type || '').toLowerCase());
    if (!extOk || !mimeOk) {
      setAvatarError('Formato inválido. Usa únicamente imágenes .jpg, .jpeg, .png o .webp.');
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError('La foto de perfil excede el límite máximo permitido de 4 MB.');
      return;
    }

    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    const objectUrl = URL.createObjectURL(file);
    setSelectedAvatarFile(file);
    setAvatarPreviewUrl(objectUrl);
    setAvatarImgError(false);
  };

  const handleAvatarUpload = async () => {
    if (!selectedAvatarFile) return;
    setUploadingAvatar(true);
    setAvatarError('');
    setAvatarMessage('');
    try {
      const result = await uploadAvatar(selectedAvatarFile);
      if (result?.user) {
        setProfile(result.user);
      } else {
        await loadMe();
      }
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
      setAvatarPreviewUrl('');
      setSelectedAvatarFile(null);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
      setAvatarMessage('Foto de perfil actualizada y sincronizada correctamente.');
    } catch (err) {
      const apiErr = extractApiError(err);
      setAvatarError(apiErr.message || 'No fue posible guardar la fotografía de perfil.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePasswordChangeSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Ingresa tu contraseña actual.');
      return;
    }

    if (!validatePasswordStrength(newPassword)) {
      setPasswordError(
        'La nueva contraseña debe tener mínimo 8 caracteres, una mayúscula, una minúscula y un número.'
      );
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordSuccess(res?.message || 'Contraseña actualizada de forma segura.');
    } catch (err) {
      const apiErr = extractApiError(err);
      setPasswordError(apiErr.message || 'No fue posible actualizar la contraseña.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeletionSubmit = async (e) => {
    e.preventDefault();
    setDeletionError('');

    if (reason.trim().length < 5) {
      setDeletionError('Indica un motivo claro (mínimo 5 caracteres) para auditar tu solicitud.');
      return;
    }

    if (!deletionPassword) {
      setDeletionError('Debes ingresar tu contraseña actual para confirmar la eliminación de cuenta.');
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
        password: deletionPassword,
      });
      setDeletionPassword('');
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

  const displayedAvatarUrl = avatarPreviewUrl || resolveBackendAssetUrl(profile?.avatar_url);
  const profileInitials = getUserInitials(profile?.full_name || user?.full_name);

  const tabItems = [
    { id: 'perfil', label: 'Perfil y Foto' },
    ...(isBuyer ? [{ id: 'panel', label: 'Mi Panel y Pedidos Hechos' }] : []),
    { id: 'seguridad', label: 'Seguridad y Privacidad (Ley N.° 8968)' },
  ];

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Cabecera Fija y Pestañas Apple iOS */}
      <div className="ios-card-lg shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Mi Perfil, Panel Personal y Ley N.° 8968 CR
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              {profile?.full_name || user?.full_name || 'Mi Cuenta APEX OEM CR'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs value={activeTab} onChange={handleTabChange} tabs={tabItems} />

            {!isBuyer && (
              <Link
                to={getDashboardPathForRole(profile?.role)}
                className="ios-btn-secondary py-1.5 px-3 text-xs"
              >
                Mi Panel
              </Link>
            )}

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

      {/* Pestaña 1: Perfil y Foto + Datos Personales / Dirección CR */}
      {activeTab === 'perfil' && (
        <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 space-y-3">
          <section className="ios-card-lg p-5 space-y-4">
            <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    title="Cambiar foto de perfil"
                    className="group relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#6D28D9]/35 bg-[#6D28D9] text-2xl font-bold text-white shadow-md ring-4 ring-[#F3E8FF] transition hover:border-[#9D00FF]"
                  >
                    {displayedAvatarUrl && !avatarImgError ? (
                      <img
                        src={displayedAvatarUrl}
                        alt={profile?.full_name || 'Foto de perfil'}
                        onError={() => setAvatarImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{profileInitials}</span>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                      <Camera className="h-5 w-5 text-white" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label="Seleccionar foto de perfil"
                    className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#6D28D9] shadow-sm transition hover:bg-[#F3E8FF]"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#09090B]">Foto de Perfil y Cuenta</h2>
                  <p className="text-xs text-[#52525B]">
                    Sube una imagen (.jpg, .jpeg, .png o .webp, máx. 4 MB). Se mostrará en la barra superior de toda la plataforma.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleAvatarFileSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="ios-btn-secondary py-1.5 px-3.5 text-xs"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#6D28D9]" />
                      {selectedAvatarFile ? 'Elegir otra imagen' : 'Subir / Cambiar foto'}
                    </button>

                    {selectedAvatarFile && (
                      <button
                        type="button"
                        onClick={handleAvatarUpload}
                        disabled={uploadingAvatar}
                        className="ios-btn-primary py-1.5 px-4 text-xs"
                      >
                        {uploadingAvatar ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {uploadingAvatar ? 'Guardando...' : 'Guardar Foto'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {profile?.is_trusted_customer && (
                  <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9] text-[11px]">
                    Cliente Verificado ({profile.completed_orders_count || 0} órdenes)
                  </span>
                )}
                {isDeliveryProfileComplete(profile) ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Dirección de entrega completa
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <MapPin className="h-3.5 w-3.5" />
                    Completa tu dirección de entrega abajo
                  </span>
                )}
              </div>
            </div>

            {avatarError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{avatarError}</span>
              </div>
            )}

            {avatarMessage && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{avatarMessage}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/80 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
                  <User className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Correo registrado
                </div>
                <p className="mt-1 truncate font-mono-tech text-xs font-semibold text-[#09090B]">
                  {profile?.email || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/80 p-3.5">
                <span className="text-[11px] text-[#52525B]">Tipo de cuenta</span>
                <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[#6D28D9]">
                  {profile?.role || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/80 p-3.5">
                <span className="text-[11px] text-[#52525B]">Estado de cuenta</span>
                <p className="mt-1 font-mono-tech text-xs font-semibold text-[#09090B]">
                  {profile?.status || '—'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/80 p-3.5">
                <span className="text-[11px] text-[#52525B]">Miembro desde</span>
                <p className="mt-1 font-mono-tech text-xs font-semibold text-[#09090B]">
                  {formatDateTime(profile?.created_at)}
                </p>
              </div>
            </div>
          </section>

          <section className="ios-card-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">
                  Datos Personales y Dirección de Entrega en Costa Rica
                </h2>
                <p className="text-xs text-[#52525B]">
                  Tu cédula y señas exactas permanecen cifradas en reposo con AES-256-GCM y son requeridas para checkout y envíos.
                </p>
              </div>
            </div>

            <DeliveryProfileForm
              initialUser={profile}
              onSaved={(updatedUser) => {
                if (updatedUser) setProfile(updatedUser);
              }}
            />
          </section>
        </div>
      )}

      {/* Pestaña 2: Mi Panel y Pedidos Hechos */}
      {activeTab === 'panel' && isBuyer && (
        <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
          <BuyerDashboardPage embedded />
        </div>
      )}

      {/* Pestaña 3: Seguridad (Cambio de Contraseña) y Privacidad Ley N.° 8968 (ARCO) */}
      {activeTab === 'seguridad' && (
        <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 space-y-3">
          {/* Cambio de Contraseña */}
          <section className="ios-card-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#09090B]">Cambio de Contraseña</h2>
                  <p className="text-xs text-[#52525B]">
                    Mínimo 8 caracteres incluyendo mayúscula, minúscula y número.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
              >
                {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPasswords ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>

            {passwordError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChangeSubmit} className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Contraseña actual
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="ios-input py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Nueva contraseña
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 chars (Mayús/Minús/Núm)"
                  className="ios-input py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Confirmar nueva contraseña
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="ios-input py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end">
                <button type="submit" disabled={changingPassword} className="ios-btn-primary py-2 px-5 text-xs">
                  <Lock className="h-3.5 w-3.5" />
                  {changingPassword ? 'Actualizando...' : 'Actualizar Contraseña'}
                </button>
              </div>
            </form>
          </section>

          {/* Historial de Consentimientos Firmados */}
          <section className="ios-card-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                  <FileCheck2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#09090B]">
                    Historial de Consentimientos Firmados ({totalConsents})
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    Evidencia auditable vinculada a tu cuenta bajo la Ley N.° 8968.
                  </p>
                </div>
              </div>
              <Link to="/legal" className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
                Consultar marco legal →
              </Link>
            </div>

            {consents.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                No hay registros de consentimiento asociados todavía.
              </div>
            ) : (
              <div className="space-y-2.5">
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

          {/* Derechos ARCO — Cancelación / Anonimización */}
          <section className="ios-card-lg border-red-200/80 p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-red-600">
                  Derechos ARCO · Cancelación y Supresión (Art. 7 Ley N.° 8968)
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

                <div>
                  <label
                    htmlFor="deletion-password"
                    className="mb-1 block text-xs font-semibold text-[#18181B]"
                  >
                    Contraseña actual para confirmar
                  </label>
                  <div className="relative">
                    <input
                      id="deletion-password"
                      type={showDeletionPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={deletionPassword}
                      onChange={(e) => setDeletionPassword(e.target.value)}
                      placeholder="Ingresa tu contraseña actual"
                      className="ios-input py-2 pr-9 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowDeletionPassword((prev) => !prev)}
                      aria-label={showDeletionPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52525B]"
                    >
                      {showDeletionPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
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
        </div>
      )}
    </div>
  );
}

export default ProfilePrivacyPage;
