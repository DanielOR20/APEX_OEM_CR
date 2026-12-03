import { useEffect, useState } from 'react';
import {
  Users,
  Scale,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  Trash2,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { httpClient, extractApiError } from '../../api/httpClient';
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

  // Form edición por fila { [userId]: { role, status, saving } }
  const [rowEdits, setRowEdits] = useState({});

  // Form nueva versión política legal (UI-38) + Navegación sin scroll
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
      const [usersRes, polRes, delRes] = await Promise.all([
        httpClient.get('/admin/users'),
        httpClient.get('/privacy/policies'),
        httpClient.get('/privacy/deletion-requests'),
      ]);

      const userList = Array.isArray(usersRes.data?.data) ? usersRes.data.data : [];
      setUsers(userList);
      setPolicies(Array.isArray(polRes.data?.data) ? polRes.data.data : []);
      setDeletionRequests(Array.isArray(delRes.data?.data) ? delRes.data.data : []);

      const initialMap = {};
      for (const u of userList) {
        initialMap[u.id] = { role: u.role, status: u.status, saving: false };
      }
      setRowEdits(initialMap);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar datos de gobernanza.');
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
      await httpClient.patch(`/admin/users/${targetUser.id}/role-status`, {
        role: edit.role,
        status: edit.status,
      });
      setSuccessMsg(`Cuenta de ${targetUser.email} actualizada (${edit.role} / ${edit.status}).`);
      await loadAll();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar rol o estado del usuario.');
      setRowEdits((prev) => ({
        ...prev,
        [targetUser.id]: { ...prev[targetUser.id], saving: false },
      }));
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
      const { data } = await httpClient.post('/admin/policies', {
        policy_type: policyType,
        version: policyVersion.trim(),
        title: policyTitle.trim(),
        content: policyContent.trim(),
      });
      setSuccessMsg(
        `Nueva versión "${data?.data?.version}" (${data?.data?.policy_type}) publicada como vigente.`
      );
      setPolicyVersion('');
      setPolicyTitle('');
      setPolicyContent('');
      setPolicyModalOpen(false);
      setActiveTab('politicas');
      setPolPage(1);
      await loadAll();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible publicar la nueva versión de política.');
    } finally {
      setPublishingPolicy(false);
    }
  };

  const {
    pageItems: pagedUsers,
    currentPage: safeUsersPage,
    totalPages: totalUsersPages,
    totalItems: totalUsersItems,
  } = paginateItems(users, usersPage, 4);

  const {
    pageItems: pagedPolicies,
    currentPage: safePolPage,
    totalPages: totalPolPages,
    totalItems: totalPolItems,
  } = paginateItems(policies, polPage, 4);

  const {
    pageItems: pagedArco,
    currentPage: safeArcoPage,
    totalPages: totalArcoPages,
    totalItems: totalArcoItems,
  } = paginateItems(deletionRequests, arcoPage, 4);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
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
                Protección anti auto-degradación ({currentUser?.email})
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Control de Usuarios, Políticas Versionadas y Bajas ARCO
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

      {/* Contenido Principal Paginado */}
      <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
        {activeTab === 'usuarios' && (
          <>
            {loading ? (
              <div className="flex-1 animate-pulse rounded-2xl bg-[#F5F5F7]" />
            ) : (
              <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
                {pagedUsers.map((u) => {
                  const isSelf = Number(u.id) === Number(currentUser?.id);
                  const edit = rowEdits[u.id] || { role: u.role, status: u.status, saving: false };

                  return (
                    <div
                      key={u.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#09090B]">{u.full_name}</span>
                          {isSelf && (
                            <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                              TU SESIÓN
                            </span>
                          )}
                        </div>
                        <p className="truncate font-mono-tech text-[11px] text-[#52525B]">
                          {u.email} · {u.phone || '—'}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                          className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-mono-tech text-xs disabled:opacity-60"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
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
                          className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-mono-tech text-xs disabled:opacity-60"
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

            <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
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
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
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
                          className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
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

      {/* Modal Apple: Publicar Política Legal (UI-38) */}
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
