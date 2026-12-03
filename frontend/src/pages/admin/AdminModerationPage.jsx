import { useEffect, useState } from 'react';
import {
  Store,
  Package,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Cpu,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { httpClient, extractApiError, API_BASE_URL } from '../../api/httpClient';

function resolveEvidenceUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return rawUrl.startsWith('/') ? `${backendOrigin}${rawUrl}` : `${backendOrigin}/${rawUrl}`;
}

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function AdminModerationPage() {
  const [activeTab, setActiveTab] = useState('workshops'); // 'workshops' | 'inventory'
  const [pendingWorkshops, setPendingWorkshops] = useState([]);
  const [pendingInventory, setPendingInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Estados de Hacienda & notas por taller { [workshopId]: { loadingHacienda, hacienda, notes, submitting } }
  const [workshopStates, setWorkshopStates] = useState({});

  // Estados por ítem de inventario { [itemId]: { notes, submitting } }
  const [inventoryStates, setInventoryStates] = useState({});

  // Resultado Agente 13 (Moderador Pre-Producción)
  const [agent13Loading, setAgent13Loading] = useState(false);
  const [agent13Result, setAgent13Result] = useState(null);

  const loadQueues = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [wsRes, invRes] = await Promise.all([
        httpClient.get('/admin/workshops/pending'),
        httpClient.get('/admin/inventory/pending'),
      ]);
      setPendingWorkshops(Array.isArray(wsRes.data?.data) ? wsRes.data.data : []);
      setPendingInventory(Array.isArray(invRes.data?.data) ? invRes.data.data : []);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar las colas de moderación.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueues();
  }, []);

  const handleVerifyHacienda = async (workshop) => {
    const wid = workshop.id;
    setWorkshopStates((prev) => ({
      ...prev,
      [wid]: { ...(prev[wid] || {}), loadingHacienda: true, haciendaError: '' },
    }));

    try {
      const cleanId = encodeURIComponent(String(workshop.legal_id || '').trim());
      const { data } = await httpClient.get(`/integrations/hacienda/${cleanId}`);
      setWorkshopStates((prev) => ({
        ...prev,
        [wid]: {
          ...(prev[wid] || {}),
          loadingHacienda: false,
          hacienda: data?.data || null,
          haciendaError: '',
        },
      }));
    } catch (err) {
      const apiErr = extractApiError(err);
      setWorkshopStates((prev) => ({
        ...prev,
        [wid]: {
          ...(prev[wid] || {}),
          loadingHacienda: false,
          haciendaError: apiErr.message || 'Error consultando Ministerio de Hacienda CR.',
        },
      }));
    }
  };

  const handleReviewWorkshop = async (workshop, decision) => {
    const wid = workshop.id;
    const state = workshopStates[wid] || {};
    setErrorMsg('');
    setSuccessMsg('');
    setWorkshopStates((prev) => ({
      ...prev,
      [wid]: { ...state, submitting: true },
    }));

    try {
      await httpClient.patch(`/admin/workshops/${wid}/review`, {
        decision,
        notes: state.notes?.trim() || `Revisión administrativa: ${decision}`,
        hacienda_verified: state.hacienda ? Boolean(state.hacienda.activeTaxpayer) : undefined,
      });
      setSuccessMsg(`Taller "${workshop.business_name}" actualizado a estado "${decision}".`);
      await loadQueues();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo completar la revisión del taller.');
    } finally {
      setWorkshopStates((prev) => ({
        ...prev,
        [wid]: { ...(prev[wid] || {}), submitting: false },
      }));
    }
  };

  const handleRunAgent13 = async () => {
    setAgent13Loading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.post('/ai/agents/13/execute', {});
      setAgent13Result(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'Error ejecutando Agente 13 (Moderador).');
    } finally {
      setAgent13Loading(false);
    }
  };

  const handleModerateInventory = async (item, decision) => {
    const itemId = item.id;
    const state = inventoryStates[itemId] || {};
    setErrorMsg('');
    setSuccessMsg('');
    setInventoryStates((prev) => ({
      ...prev,
      [itemId]: { ...state, submitting: true },
    }));

    try {
      await httpClient.patch(`/admin/inventory/${itemId}/moderate`, {
        decision,
        notes: state.notes?.trim() || `Decisión de moderación: ${decision}`,
      });
      setSuccessMsg(
        `Publicación #${itemId} (${item.oemPart?.oem_code || 'OEM'}) marcada como "${decision}".`
      );
      await loadQueues();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo moderar la publicación.');
    } finally {
      setInventoryStates((prev) => ({
        ...prev,
        [itemId]: { ...(prev[itemId] || {}), submitting: false },
      }));
    }
  };

  const agent13Evals = Array.isArray(agent13Result?.data?.evaluations)
    ? agent13Result.data.evaluations
    : [];

  return (
    <div className="space-y-6">
      {/* Cabecera y Pestañas */}
      <section className="ios-card-lg p-7 sm:p-9 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Moderación Comercial y Técnica · UI-34 a UI-36
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Aprobación de Talleres y Repuestos Pre-Producción
            </h1>
          </div>

          <button
            type="button"
            onClick={loadQueues}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar colas
          </button>
        </div>

        <div className="inline-flex rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('workshops')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'workshops'
                ? 'bg-white text-[#09090B] shadow-sm'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <Store className="h-3.5 w-3.5 text-[#6D28D9]" />
            Talleres Pendientes ({pendingWorkshops.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'inventory'
                ? 'bg-white text-[#09090B] shadow-sm'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <Package className="h-3.5 w-3.5 text-[#6D28D9]" />
            Repuestos Pre-Producción ({pendingInventory.length})
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {/* PESTAÑA 1: TALLERES PENDIENTES (UI-34) */}
      {activeTab === 'workshops' && (
        <section className="space-y-4">
          {loading ? (
            <div className="ios-card h-48 animate-pulse p-6" />
          ) : pendingWorkshops.length === 0 ? (
            <div className="ios-card-lg p-10 text-center text-sm text-[#52525B]">
              No hay solicitudes de talleres pendientes de aprobación.
            </div>
          ) : (
            pendingWorkshops.map((ws) => {
              const st = workshopStates[ws.id] || {};
              return (
                <article key={ws.id} className="ios-card-lg p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                          {ws.legal_id}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-mono-tech text-[11px] font-bold text-amber-800">
                          {ws.approval_status}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-[#09090B]">
                        {ws.business_name}
                      </h2>
                      <p className="text-xs text-[#52525B]">
                        {ws.canton}, {ws.province} · {ws.address}
                      </p>
                      {ws.owner && (
                        <p className="mt-1 text-xs text-[#18181B]">
                          Representante: <strong>{ws.owner.full_name}</strong> ({ws.owner.email})
                        </p>
                      )}
                      {Array.isArray(ws.authorized_brands) && ws.authorized_brands.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {ws.authorized_brands.map((brand) => (
                            <span
                              key={brand}
                              className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#18181B]"
                            >
                              {brand}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleVerifyHacienda(ws)}
                      disabled={st.loadingHacienda}
                      className="ios-btn-secondary px-4 py-2 text-xs"
                    >
                      {st.loadingHacienda ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                      )}
                      Verificar Cédula en Hacienda CR
                    </button>
                  </div>

                  {st.haciendaError && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      {st.haciendaError}
                    </div>
                  )}

                  {st.hacienda && (
                    <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-4 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#6D28D9]">
                          Resultado API Hacienda CR
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                            st.hacienda.activeTaxpayer
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {st.hacienda.activeTaxpayer ? 'CONTRIBUYENTE ACTIVO' : 'NO ACTIVO / NO ENCONTRADO'}
                        </span>
                      </div>
                      {st.hacienda.businessName && (
                        <p className="font-semibold text-[#09090B]">{st.hacienda.businessName}</p>
                      )}
                      <p className="text-[#52525B]">
                        Régimen: {st.hacienda.taxRegime || '—'} · Estado:{' '}
                        {st.hacienda.situacionEstado || '—'}
                      </p>
                      <p className="text-[11px] text-[#52525B]">{st.hacienda.disclaimer}</p>
                    </div>
                  )}

                  <div className="grid gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        value={st.notes || ''}
                        onChange={(e) =>
                          setWorkshopStates((prev) => ({
                            ...prev,
                            [ws.id]: { ...(prev[ws.id] || {}), notes: e.target.value },
                          }))
                        }
                        placeholder="Notas administrativas para el taller (obligatorias si rechazas o solicitas subsanar)..."
                        className="ios-input py-2 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2 sm:col-span-6 sm:justify-end">
                      <button
                        type="button"
                        disabled={st.submitting}
                        onClick={() => handleReviewWorkshop(ws, 'subsanar')}
                        className="ios-btn-secondary py-2 px-3.5 text-xs"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        Subsanar
                      </button>

                      <button
                        type="button"
                        disabled={st.submitting}
                        onClick={() => handleReviewWorkshop(ws, 'rechazado')}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Rechazar
                      </button>

                      <button
                        type="button"
                        disabled={st.submitting}
                        onClick={() => handleReviewWorkshop(ws, 'aprobado')}
                        className="ios-btn-primary py-2 px-4 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobar Taller
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* PESTAÑA 2: MODERACIÓN PRE-PRODUCCIÓN DE REPUESTOS (UI-35 y UI-36) */}
      {activeTab === 'inventory' && (
        <section className="space-y-4">
          <div className="ios-card flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h2 className="text-sm font-bold text-[#09090B]">
                Asistencia Automática Pre-Moderación (Agente 13)
              </h2>
              <p className="text-xs text-[#52525B]">
                Audita formato OEM, presencia de evidencia documental y desviaciones de precio mayores al 40% respecto al valor de fábrica.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunAgent13}
              disabled={agent13Loading || pendingInventory.length === 0}
              className="ios-btn-primary px-4 py-2 text-xs"
            >
              {agent13Loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cpu className="h-3.5 w-3.5" />
              )}
              Evaluar con Agente 13 (Moderador)
            </button>
          </div>

          {agent13Result && (
            <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/50 p-4 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-4 w-4" />
                Dictamen Agente 13 · {agent13Result.latency_ms ?? 0}ms
              </div>
              <p className="text-[#18181B]">{agent13Result.summary}</p>
            </div>
          )}

          {loading ? (
            <div className="ios-card h-48 animate-pulse p-6" />
          ) : pendingInventory.length === 0 ? (
            <div className="ios-card-lg p-10 text-center text-sm text-[#52525B]">
              No hay repuestos OEM pendientes en cola de moderación pre-producción.
            </div>
          ) : (
            pendingInventory.map((item) => {
              const part = item.oemPart || {};
              const ws = item.workshop || {};
              const st = inventoryStates[item.id] || {};
              const refUsd = Number(part.reference_usd || 0);
              const priceUsd = Number(item.price_usd || 0);
              const deviationPct =
                refUsd > 0 ? Math.round((Math.abs(priceUsd - refUsd) / refUsd) * 1000) / 10 : 0;
              const evidenceHref = resolveEvidenceUrl(item.evidence_url);
              const aiEval = agent13Evals.find(
                (ev) => Number(ev.inventory_id) === Number(item.id)
              );

              return (
                <article key={item.id} className="ios-card-lg p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                          {part.oem_code || `OEM #${item.oem_part_id}`}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-mono-tech text-[11px] font-bold text-amber-800">
                          {item.moderation_status}
                        </span>
                        {aiEval && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                              aiEval.risk_level === 'alto'
                                ? 'bg-red-50 text-red-700'
                                : aiEval.risk_level === 'medio'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            Agente 13: {aiEval.recommendation} (riesgo {aiEval.risk_level})
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 text-lg font-bold text-[#09090B]">
                        {part.name || 'Repuesto OEM'}
                      </h3>
                      <p className="text-xs text-[#52525B]">
                        Taller: <strong className="text-[#18181B]">{ws.business_name}</strong> ·{' '}
                        {ws.canton}, {ws.province} · Stock:{' '}
                        <span className="font-mono-tech font-semibold">{item.stock_qty}</span>
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 font-mono-tech text-xs text-right">
                      <div>
                        Publicado: <strong className="text-[#09090B]">{formatUsd(priceUsd)}</strong>
                      </div>
                      <div className="text-[#52525B]">
                        Ref. OEM: {refUsd > 0 ? formatUsd(refUsd) : 'N/A'} (Δ {deviationPct}%)
                      </div>
                    </div>
                  </div>

                  {/* Evidencia documental */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] px-4 py-2.5 text-xs">
                    <span className="text-[#52525B]">
                      Evidencia / Factura:{' '}
                      <span className="font-mono-tech text-[#18181B]">
                        {item.evidence_url || 'No adjunta'}
                      </span>
                    </span>
                    {evidenceHref && (
                      <a
                        href={evidenceHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                      >
                        Abrir respaldo
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {/* Notas y acciones */}
                  <div className="grid gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        value={st.notes || ''}
                        onChange={(e) =>
                          setInventoryStates((prev) => ({
                            ...prev,
                            [item.id]: { ...(prev[item.id] || {}), notes: e.target.value },
                          }))
                        }
                        placeholder="Notas de moderación técnica (ej. código verificado / solicita factura)..."
                        className="ios-input py-2 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2 sm:col-span-6 sm:justify-end">
                      <button
                        type="button"
                        disabled={st.submitting}
                        onClick={() => handleModerateInventory(item, 'observado')}
                        className="ios-btn-secondary py-2 px-3.5 text-xs"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        Observar
                      </button>

                      <button
                        type="button"
                        disabled={st.submitting}
                        onClick={() => handleModerateInventory(item, 'rechazado')}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Rechazar
                      </button>

                      <button
                        type="button"
                        disabled={st.submitting}
                        onClick={() => handleModerateInventory(item, 'aprobado_produccion')}
                        className="ios-btn-primary py-2 px-4 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobar a Producción
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}

export default AdminModerationPage;
