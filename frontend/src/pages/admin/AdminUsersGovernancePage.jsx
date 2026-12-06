import { useEffect, useState } from 'react';
import {
  Users,
  Scale,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  Trash2,
  Lock,
  Search,
  BadgeCheck,
  History,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  workshopAndAdminController,
  ROLE_DISPLAY_LABELS,
  formatDateTime,
} from '../../controllers/workshopAndAdminController';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const ROLE_OPTIONS = ['comprador', 'colaborador', 'admin', 'auditor'];
const STATUS_OPTIONS = ['activo', 'pendiente', 'suspendido', 'anonimizado'];
const POLICY_TYPES = [
  { value: 'privacidad', label: 'Privacidad (Ley N.° 8968)' },
  { value: 'terminos', label: 'Términos y Condiciones' },
  { value: 'garantia', label: 'Política de Garantía OEM' },
  { value: 'logistica', label: 'Logística Integral y Aduanas' },
];

export function AdminUsersGovernancePage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [rowEdits, setRowEdits] = useState({});
  const [trustSavingId, setTrustSavingId] = useState(null);

  // Historial por usuario
  const [auditModalUser, setAuditModalUser] = useState(null);
  const [auditHistoryLoading, setAuditHistoryLoading] = useState(false);
  const [auditHistoryItems, setAuditHistoryItems] = useState([]);

  // Políticas legales
  const [policyType, setPolicyType] = useState('privacidad');
  const [policyVersion, setPolicyVersion] = useState('');
  const [policyTitle, setPolicyTitle] = useState('');
  const [policyContent, setPolicyContent] = useState('');
  const [publishingPolicy, setPublishingPolicy] = useState(false);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState('usuarios');
  const [usersPage, setUsersPage] = useState(1);
  const [polPage, setPolPage] = useState(1);
  const [arcoPage, setArcoPage] = useState(1);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { users: userList, policies: polList, deletionRequests: delList } =
        await workshopAndAdminController.loadAdminUsersGovernance();
      setUsers(userList);
      setPolicies(polList);
      setDeletionRequests(delList);

      const initialMap = {};
      for (const u of userList) {
        initialMap[u.id] = { role: u.role, status: u.status, saving: false };
      }
      setRowEdits(initialMap);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar usuarios y políticas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveUserRoleStatus = async (targetUser) => {
    const edit = rowEdits[targetUser.id];
    if (!edit) return;
    setErrorMsg('');
    setSuccessMsg('');
    setRowEdits((prev) => ({
      ...prev,
      [targetUser.id]: { ...edit, saving: true },
    }));

    try {
      await workshopAndAdminController.service.updateUserRoleStatus(targetUser.id, {
        role: edit.role,
        status: edit.status,
      });
      setSuccessMsg(
        `Cuenta de ${targetUser.email} actualizada (${ROLE_DISPLAY_LABELS[edit.role] || edit.role} / ${edit.status}).`
      );
      await loadAll();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar rol o estado del usuario.');
      setRowEdits((prev) => ({
        ...prev,
        [targetUser.id]: { ...prev[targetUser.id], saving: false },
      }));
    }
  };

  const handleToggleTrustedCustomer = async (targetUser) => {
    const nextTrusted = !targetUser.is_trusted_customer;
    setTrustSavingId(targetUser.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await workshopAndAdminController.service.updateUserTrust(
        targetUser.id,
        nextTrusted,
        nextTrusted
          ? 'Verificado manualmente por Administración como Cliente de Confianza'
          : 'Verificación de Cliente de Confianza removida por Administración'
      );
      setSuccessMsg(
        nextTrusted
          ? `${targetUser.full_name} verificado como Cliente de Confianza.`
          : `Nivel Cliente de Confianza retirado para ${targetUser.full_name}.`
      );
      await loadAll();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar la verificación de confianza.');
    } finally {
      setTrustSavingId(null);
    }
  };

  const handleOpenAuditHistory = async (targetUser) => {
    setAuditModalUser(targetUser);
    setAuditHistoryLoading(true);
    setAuditHistoryItems([]);
    try {
      const res = await workshopAndAdminController.loadUserAuditHistory(targetUser.id);
      setAuditHistoryItems(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setAuditHistoryItems([]);
    } finally {
      setAuditHistoryLoading(false);
    }
  };

  const handlePublishPolicy = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (policyContent.trim().length < 20) {
      setErrorMsg('El contenido de la política debe tener al menos 20 caracteres.');
      return;
    }

    setPublishingPolicy(true);
    try {
      const created = await workshopAndAdminController.service.publishPolicy({
        policy_type: policyType,
        version: policyVersion.trim(),
        title: policyTitle.trim(),
        content: policyContent.trim(),
      });
      setSuccessMsg(
        `Nueva versión "${created?.version}" (${created?.policy_type}) publicada como vigente.`
      );
      setPolicyVersion('');
      setPolicyTitle('');
      setPolicyContent('');
      setPolicyModalOpen(false);
      setActiveTab('politicas');
      setPolPage(1);
      await loadAll();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible publicar la nueva versión de política.');
    } finally {
      setPublishingPolicy(false);
    }
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (!normalizedSearch) return true;
    return (
      String(u.full_name || '').toLowerCase().includes(normalizedSearch) ||
      String(u.email || '').toLowerCase().includes(normalizedSearch) ||
      String(u.phone || '').toLowerCase().includes(normalizedSearch)
    );
  });

  const {
    pageItems: pagedUsers,
    currentPage: safeUsersPage,
    totalPages: totalUsersPages,
    totalItems: totalUsersItems,
  } = paginateItems(filteredUsers, usersPage, 6);

  const {
    pageItems: pagedPolicies,
    currentPage: safePolPage,
    totalPages: totalPolPages,
    totalItems: totalPolItems,
  } = paginateItems(policies, polPage, 6);

  const {
    pageItems: pagedArco,
    currentPage: safeArcoPage,
    totalPages: totalArcoPages,
    totalItems: totalArcoItems,
  } = paginateItems(deletionRequests, arcoPage, 6);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Users className="h-3.5 w-3.5" />
                Gobernanza de Accesos y Ley N.° 8968
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] text-[#52525B]">
                <Lock className="h-3 w-3 text-[#6D28D9]" />
                Sesión protegida ({currentUser?.email})
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Control de Usuarios, Cliente de Confianza y Políticas
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <button
              type="button"
              onClick={() => setPolicyModalOpen(true)}
              className="ios-btn-primary px-3.5 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Publicar Política
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <IosSegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'usuarios', label: `Usuarios (${users.length})`, icon: Users },
              { id: 'politicas', label: `Políticas (${policies.length})`, icon: Scale },
              { id: 'arco', label: `Bajas ARCO (${deletionRequests.length})`, icon: Trash2 },
            ]}
          />

          {activeTab === 'usuarios' && (
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setUsersPage(1);
                }}
                placeholder="Buscar por nombre o correo..."
                className="ios-input py-1.5 pl-8 text-xs"
              />
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
        {activeTab === 'usuarios' && (
          <>
            {loading ? (
              <div className="flex-1 animate-pulse rounded-2xl bg-[#F5F5F7]" />
            ) : filteredUsers.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-8 text-xs text-[#52525B]">
                No se encontraron usuarios con "{searchQuery}".
              </div>
            ) : (
              <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
                {pagedUsers.map((u) => {
                  const isSelf = Number(u.id) === Number(currentUser?.id);
                  const edit = rowEdits[u.id] || { role: u.role, status: u.status, saving: false };

                  return (
                    <div
                      key={u.id}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#09090B]">
                            {u.full_name}
                          </span>
                          {isSelf && (
                            <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                              TU SESIÓN
                            </span>
                          )}
                          {u.is_trusted_customer && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <BadgeCheck className="h-3 w-3" />
                              Cliente de Confianza
                            </span>
                          )}
                        </div>
                        <p className="truncate font-mono-tech text-[11px] text-[#52525B]">
                          {u.email} · {u.phone || '—'} · Órdenes completadas:{' '}
                          <strong className="text-[#09090B]">{u.completed_orders_count || 0}</strong>
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenAuditHistory(u)}
                          className="ios-btn-secondary px-2.5 py-1.5 text-[11px]"
                        >
                          <History className="h-3.5 w-3.5 text-[#6D28D9]" />
                          Historial
                        </button>

                        {u.role === 'comprador' && (
                          <button
                            type="button"
                            disabled={trustSavingId === u.id}
                            onClick={() => handleToggleTrustedCustomer(u)}
                            className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition ${
                              u.is_trusted_customer
                                ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border border-[#DDD6FE] bg-white text-[#6D28D9] hover:bg-[#FAF5FF]'
                            }`}
                          >
                            {trustSavingId === u.id
                              ? 'Actualizando...'
                              : u.is_trusted_customer
                                ? '✓ Confianza Verificada'
                                : 'Verificar Confianza'}
                          </button>
                        )}

                        <select
                          value={edit.role}
                          disabled={isSelf}
                          onChange={(e) =>
                            setRowEdits((prev) => ({
                              ...prev,
                              [u.id]: { ...edit, role: e.target.value },
                            }))
                          }
                          aria-label={`Rol de ${u.email}`}
                          className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs disabled:opacity-60"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_DISPLAY_LABELS[r] || r}
                            </option>
                          ))}
                        </select>

                        <select
                          value={edit.status}
                          disabled={isSelf}
                          onChange={(e) =>
                            setRowEdits((prev) => ({
                              ...prev,
                              [u.id]: { ...edit, status: e.target.value },
                            }))
                          }
                          aria-label={`Estado de ${u.email}`}
                          className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs disabled:opacity-60"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isSelf || edit.saving}
                          onClick={() => handleSaveUserRoleStatus(u)}
                          className="ios-btn-primary py-1.5 px-3 text-xs"
                        >
                          {isSelf ? 'Protegida' : edit.saving ? 'Guardando...' : 'Aplicar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <IosPagination
              currentPage={safeUsersPage}
              totalPages={totalUsersPages}
              totalItems={totalUsersItems}
              itemLabel="cuentas"
              onPageChange={setUsersPage}
            />
          </>
        )}

        {activeTab === 'politicas' && (
          <>
            <div className="flex shrink-0 items-center justify-between">
              <p className="text-xs text-[#52525B]">
                Versiones activas e históricas publicadas en plataforma.
              </p>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(true)}
                className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
              >
                + Nueva versión vigente
              </button>
            </div>

            <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
              {pagedPolicies.map((pol) => (
                <div
                  key={pol.id}
                  className="ios-card flex flex-col justify-between bg-white p-4 text-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-[#09090B]">{pol.title}</span>
                      <span className="ios-pill shrink-0 bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                        {pol.policy_type} · {pol.version}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-3 text-[#52525B]">{pol.content}</p>
                  </div>
                </div>
              ))}
            </div>

            <IosPagination
              currentPage={safePolPage}
              totalPages={totalPolPages}
              totalItems={totalPolItems}
              itemLabel="políticas"
              onPageChange={setPolPage}
            />
          </>
        )}

        {activeTab === 'arco' && (
          <>
            {deletionRequests.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                No se registran solicitudes de cancelación o baja actualmente.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
                {pagedArco.map((req) => (
                  <div
                    key={req.id}
                    className="ios-card flex flex-col justify-between bg-[#F5F5F7]/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech font-bold text-[#09090B]">
                          ARCO #{req.id} · Usuario #{req.user_id}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            req.status === 'procesado'
                              ? 'bg-emerald-50 text-emerald-700'
                              : req.status === 'retenido_legal'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-[#F3E8FF] text-[#6D28D9]'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[#18181B]">Motivo: {req.reason}</p>
                    </div>
                    {req.resolution_notes && (
                      <p className="mt-2 border-t border-[#E5E7EB] pt-1.5 text-[11px] text-[#52525B]">
                        {req.resolution_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <IosPagination
              currentPage={safeArcoPage}
              totalPages={totalArcoPages}
              totalItems={totalArcoItems}
              itemLabel="solicitudes ARCO"
              onPageChange={setArcoPage}
            />
          </>
        )}
      </section>

      {/* Modal: Historial de Auditoría por Usuario */}
      <IosModal
        open={Boolean(auditModalUser)}
        onClose={() => setAuditModalUser(null)}
        title={`Bitácora de Acciones · ${auditModalUser?.full_name || ''}`}
        subtitle={auditModalUser?.email || ''}
        maxWidth="max-w-2xl"
      >
        {auditHistoryLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#52525B]">
            <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
            Cargando eventos registrados...
          </div>
        ) : auditHistoryItems.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
            Sin eventos de actividad recientes registrados para este usuario.
          </div>
        ) : (
          <div className="max-h-96 space-y-2 apple-scroll pb-6 pr-1">
            {auditHistoryItems.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech font-bold text-[#6D28D9]">{log.action}</span>
                  <span className="font-mono-tech text-[10px] text-[#52525B]">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>
                <div className="text-[11px] text-[#52525B]">
                  Registro: {log.entity_type} #{log.entity_id || '—'}
                </div>
              </div>
            ))}
          </div>
        )}
      </IosModal>

      {/* Modal Apple: Publicar Política Legal */}
      <IosModal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        title="Publicar Nueva Versión de Política Legal"
        subtitle="Establece la nueva versión normativa vigente conforme a Ley N.° 8968"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handlePublishPolicy} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Tipo de Política
              </label>
              <select
                value={policyType}
                onChange={(e) => setPolicyType(e.target.value)}
                className="ios-input py-2 text-xs"
              >
                {POLICY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Versión (ej. v2.2)
              </label>
              <input
                type="text"
                required
                value={policyVersion}
                onChange={(e) => setPolicyVersion(e.target.value)}
                placeholder="v2.2"
                className="ios-input py-2 font-mono-tech text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">Título</label>
            <input
              type="text"
              required
              minLength={5}
              value={policyTitle}
              onChange={(e) => setPolicyTitle(e.target.value)}
              placeholder="Actualización Política de Protección de Datos Ley 8968"
              className="ios-input py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">
              Contenido normativo (mín. 20 caracteres)
            </label>
            <textarea
              rows={4}
              required
              minLength={20}
              value={policyContent}
              onChange={(e) => setPolicyContent(e.target.value)}
              placeholder="Redacta el texto vigente que deberán aceptar los usuarios..."
              className="ios-input resize-none text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPolicyModalOpen(false)}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button type="submit" disabled={publishingPolicy} className="ios-btn-primary py-2 px-5 text-xs">
              <Plus className="h-3.5 w-3.5" />
              {publishingPolicy ? 'Publicando...' : 'Publicar Versión Activa'}
            </button>
          </div>
        </form>
      </IosModal>
    </div>
  );
}

export default AdminUsersGovernancePage;
