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

  // Form nueva versión política legal (UI-38)
  const [policyType, setPolicyType] = useState('privacidad');
  const [policyVersion, setPolicyVersion] = useState('');
  const [policyTitle, setPolicyTitle] = useState('');
  const [policyContent, setPolicyContent] = useState('');
  const [publishingPolicy, setPublishingPolicy] = useState(false);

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
      await loadAll();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible publicar la nueva versión de política.');
    } finally {
      setPublishingPolicy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Users className="h-3.5 w-3.5" />
              Gobernanza de Usuarios y Ley N.° 8968 · UI-37 y UI-38
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Control RBAC, Políticas Versionadas y Bajas ARCO
            </h1>
          </div>

          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/55 px-4 py-3 text-xs text-[#18181B]">
          <Lock className="h-4 w-4 shrink-0 text-[#6D28D9]" />
          <span>
            <strong>Protección anti auto-degradación:</strong> El administrador activo (
            <span className="font-mono-tech font-semibold">{currentUser?.email}</span>) no puede degradar su propio rol ni desactivar su cuenta.
          </span>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {/* Tabla de Usuarios y Roles */}
      <section className="ios-card-lg p-6 sm:p-8 space-y-4">
        <h2 className="text-lg font-bold text-[#09090B]">
          Cuentas de Usuario ({users.length})
        </h2>

        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-[#F5F5F7]" />
        ) : (
          <div className="space-y-2.5">
            {users.map((u) => {
              const isSelf = Number(u.id) === Number(currentUser?.id);
              const edit = rowEdits[u.id] || { role: u.role, status: u.status, saving: false };

              return (
                <div
                  key={u.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4 lg:flex-row lg:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#09090B]">{u.full_name}</span>
                      {isSelf && (
                        <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                          TU SESIÓN ACTUAL
                        </span>
                      )}
                    </div>
                    <p className="font-mono-tech text-xs text-[#52525B]">
                      {u.email} · {u.phone || '—'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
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
                      className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 font-mono-tech text-xs disabled:opacity-60"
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
                      className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 font-mono-tech text-xs disabled:opacity-60"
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
                      className="ios-btn-primary py-1.5 px-3.5 text-xs"
                    >
                      {isSelf ? 'Protegida' : edit.saving ? 'Guardando...' : 'Aplicar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Políticas Versionadas + Solicitudes Baja Ley 8968 */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="ios-card-lg p-6 sm:p-8 lg:col-span-7 space-y-5">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#6D28D9]" />
            <h2 className="text-lg font-bold text-[#09090B]">
              Políticas Legales Versionadas (UI-38)
            </h2>
          </div>

          <form
            onSubmit={handlePublishPolicy}
            className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 sm:p-5 space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#52525B]">
              Publicar Nueva Versión Vigente
            </h3>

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
                rows={3}
                required
                minLength={20}
                value={policyContent}
                onChange={(e) => setPolicyContent(e.target.value)}
                placeholder="Redacta el texto vigente que deberán aceptar los usuarios..."
                className="ios-input resize-none text-xs"
              />
            </div>

            <button type="submit" disabled={publishingPolicy} className="ios-btn-primary py-2.5 text-xs">
              <Plus className="h-3.5 w-3.5" />
              {publishingPolicy ? 'Publicando...' : 'Publicar Versión Activa'}
            </button>
          </form>

          <div className="space-y-2.5">
            {policies.map((pol) => (
              <div
                key={pol.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#09090B]">{pol.title}</span>
                  <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                    {pol.policy_type} · {pol.version}
                  </span>
                </div>
                <p className="text-[#52525B] line-clamp-2">{pol.content}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Solicitudes ARCO Ley 8968 */}
        <section className="ios-card-lg p-6 sm:p-8 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-[#6D28D9]" />
            <h2 className="text-lg font-bold text-[#09090B]">
              Solicitudes Baja Ley 8968 ({deletionRequests.length})
            </h2>
          </div>

          {deletionRequests.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 text-xs text-[#52525B]">
              No se registran solicitudes de cancelación o baja actualmente.
            </div>
          ) : (
            <div className="space-y-2.5">
              {deletionRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-xs space-y-1.5"
                >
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
                  <p className="text-[#18181B]">Motivo: {req.reason}</p>
                  {req.resolution_notes && (
                    <p className="text-[11px] text-[#52525B]">{req.resolution_notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default AdminUsersGovernancePage;
