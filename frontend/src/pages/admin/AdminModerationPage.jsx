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
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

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

  // Resultado Agente 13 (Moderador Pre-Producción) + Paginación
  const [agent13Loading, setAgent13Loading] = useState(false);
  const [agent13Result, setAgent13Result] = useState(null);
  const [wsPage, setWsPage] = useState(1);
  const [invPage, setInvPage] = useState(1);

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
      setErrorMsg(apiErr.message || 'No se pudo completar la pre-evaluación automática.');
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

  const {
    pageItems: pagedWorkshops,
    currentPage: safeWsPage,
    totalPages: totalWsPages,
    totalItems: totalWsItems,
  } = paginateItems(pendingWorkshops, wsPage, 2);

  const {
    pageItems: pagedInventory,
    currentPage: safeInvPage,
    totalPages: totalInvPages,
    totalItems: totalInvItems,
  } = paginateItems(pendingInventory, invPage, 2);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Cabecera y Pestañas Segmentadas */}
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Moderación Comercial y Técnica
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Aprobación de Talleres y Repuestos Pre-Producción
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'workshops', label: `Talleres (${pendingWorkshops.length})`, icon: Store },
                { id: 'inventory', label: `Repuestos (${pendingInventory.length})`, icon: Package },
              ]}
            />
            <button
              type="button"
              onClick={loadQueues}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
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

      {/* PESTAÑA 1: TALLERES PENDIENTES (UI-34) */}
      {activeTab === 'workshops' && (
        <section className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
          {loading ? (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2">
              {[1, 2].map((s) => (
                <div key={s} className="ios-card animate-pulse p-6" />
              ))}
            </div>
          ) : pendingWorkshops.length === 0 ? (
            <div className="ios-card-lg flex flex-1 items-center justify-center p-10 text-center text-sm text-[#52525B]">
              No hay solicitudes de talleres pendientes de aprobación.
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 overflow-hidden">
              {pagedWorkshops.map((ws) => {
                const st = workshopStates[ws.id] || {};
                return (
                  <article
                    key={ws.id}
                    className="ios-card-lg flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-4"
                  >
                    <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                              {ws.legal_id}
                            </span>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-amber-800">
                              {ws.approval_status}
                            </span>
                          </div>
                          <h2 className="mt-1.5 text-base font-bold text-[#09090B]">
                            {ws.business_name}
                          </h2>
                          <p className="text-[11px] text-[#52525B]">
                            {ws.canton}, {ws.province} · {ws.address}
                          </p>
                          {ws.owner && (
                            <p className="mt-0.5 text-[11px] text-[#18181B]">
                              Rep.: <strong>{ws.owner.full_name}</strong> ({ws.owner.email})
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleVerifyHacienda(ws)}
                          disabled={st.loadingHacienda}
                          className="ios-btn-secondary shrink-0 px-3 py-1.5 text-[11px]"
                        >
                          {st.loadingHacienda ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                          )}
                          Hacienda CR
                        </button>
                      </div>

                      {Array.isArray(ws.authorized_brands) && ws.authorized_brands.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {ws.authorized_brands.map((brand) => (
                            <span
                              key={brand}
                              className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-medium text-[#18181B]"
                            >
                              {brand}
                            </span>
                          ))}
                        </div>
                      )}

                      {st.haciendaError && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                          {st.haciendaError}
                        </div>
                      )}

                      {st.hacienda && (
                        <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3 text-[11px] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#6D28D9]">API Hacienda CR</span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-bold ${
                                st.hacienda.activeTaxpayer
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {st.hacienda.activeTaxpayer ? 'CONTRIBUYENTE ACTIVO' : 'NO ACTIVO'}
                            </span>
                          </div>
                          {st.hacienda.businessName && (
                            <p className="font-semibold text-[#09090B]">{st.hacienda.businessName}</p>
                          )}
                          <p className="text-[#52525B]">
                            Régimen: {st.hacienda.taxRegime || '—'} · {st.hacienda.situacionEstado || '—'}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 space-y-2 border-t border-[#E5E7EB] pt-2.5">
                      <input
                        type="text"
                        value={st.notes || ''}
                        onChange={(e) =>
                          setWorkshopStates((prev) => ({
                            ...prev,
                            [ws.id]: { ...(prev[ws.id] || {}), notes: e.target.value },
                          }))
                        }
                        placeholder="Notas administrativas (obligatorias si rechazas o subsanar)..."
                        className="ios-input py-1.5 text-xs"
                      />

                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={st.submitting}
                          onClick={() => handleReviewWorkshop(ws, 'subsanar')}
                          className="ios-btn-secondary py-1.5 px-3 text-[11px]"
                        >
                          <AlertTriangle className="h-3 w-3 text-amber-600" />
                          Subsanar
                        </button>

                        <button
                          type="button"
                          disabled={st.submitting}
                          onClick={() => handleReviewWorkshop(ws, 'rechazado')}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                        >
                          <XCircle className="h-3 w-3" />
                          Rechazar
                        </button>

                        <button
                          type="button"
                          disabled={st.submitting}
                          onClick={() => handleReviewWorkshop(ws, 'aprobado')}
                          className="ios-btn-primary py-1.5 px-3 text-[11px]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Aprobar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <IosPagination
            currentPage={safeWsPage}
            totalPages={totalWsPages}
            totalItems={totalWsItems}
            itemLabel="talleres pendientes"
            onPageChange={setWsPage}
          />
        </section>
      )}

      {/* PESTAÑA 2: MODERACIÓN PRE-PRODUCCIÓN DE REPUESTOS */}
      {activeTab === 'inventory' && (
        <section className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
          <div className="ios-card flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <div>
              <h2 className="text-xs font-bold text-[#09090B]">
                Asistencia Automática Pre-Publicación
              </h2>
              <p className="text-[11px] text-[#52525B]">
                Audita formato OEM, evidencia documental y desviaciones &gt; 40% respecto a fábrica.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunAgent13}
              disabled={agent13Loading || pendingInventory.length === 0}
              className="ios-btn-primary px-3.5 py-1.5 text-xs"
            >
              {agent13Loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cpu className="h-3.5 w-3.5" />
              )}
              Pre-evaluar publicaciones
            </button>
          </div>

          {agent13Result && (
            <div className="shrink-0 rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/50 px-3.5 py-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Resultado Pre-Evaluación · {agent13Result.latency_ms ?? 0}ms
              </div>
              <p className="line-clamp-2 text-[#18181B]">{agent13Result.summary}</p>
            </div>
          )}

          {loading ? (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2">
              {[1, 2].map((s) => (
                <div key={s} className="ios-card animate-pulse p-6" />
              ))}
            </div>
          ) : pendingInventory.length === 0 ? (
            <div className="ios-card-lg flex flex-1 items-center justify-center p-10 text-center text-sm text-[#52525B]">
              No hay repuestos OEM pendientes en cola de moderación pre-producción.
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 overflow-hidden">
              {pagedInventory.map((item) => {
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
                  <article
                    key={item.id}
                    className="ios-card-lg flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4"
                  >
                    <div className="flex-1 min-h-0 space-y-2 overflow-y-auto pr-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                              {part.oem_code || `OEM #${item.oem_part_id}`}
                            </span>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-amber-800">
                              {item.moderation_status}
                            </span>
                            {aiEval && (
                              <span
                                className={`rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-bold ${
                                  aiEval.risk_level === 'alto'
                                    ? 'bg-red-50 text-red-700'
                                    : aiEval.risk_level === 'medio'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                IA: {aiEval.recommendation} ({aiEval.risk_level})
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1.5 text-sm font-bold text-[#09090B]">
                            {part.name || 'Repuesto OEM'}
                          </h3>
                          <p className="text-[11px] text-[#52525B]">
                            Taller: <strong className="text-[#18181B]">{ws.business_name}</strong> ·{' '}
                            {ws.canton}, {ws.province} · Stock:{' '}
                            <span className="font-mono-tech font-semibold">{item.stock_qty}</span>
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1.5 font-mono-tech text-[11px] text-right">
                          <div>
                            Pub.: <strong className="text-[#09090B]">{formatUsd(priceUsd)}</strong>
                          </div>
                          <div className="text-[#52525B]">
                            Ref.: {refUsd > 0 ? formatUsd(refUsd) : 'N/A'} (Δ {deviationPct}%)
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-1.5 text-[11px]">
                        <span className="truncate text-[#52525B]">
                          Evidencia:{' '}
                          <span className="font-mono-tech text-[#18181B]">
                            {item.evidence_url || 'No adjunta'}
                          </span>
                        </span>
                        {evidenceHref && (
                          <a
                            href={evidenceHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                          >
                            Abrir respaldo
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 space-y-2 border-t border-[#E5E7EB] pt-2.5">
                      <input
                        type="text"
                        value={st.notes || ''}
                        onChange={(e) =>
                          setInventoryStates((prev) => ({
                            ...prev,
                            [item.id]: { ...(prev[item.id] || {}), notes: e.target.value },
                          }))
                        }
                        placeholder="Notas de moderación técnica..."
                        className="ios-input py-1.5 text-xs"
                      />

                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={st.submitting}
                          onClick={() => handleModerateInventory(item, 'observado')}
                          className="ios-btn-secondary py-1.5 px-3 text-[11px]"
                        >
                          <AlertTriangle className="h-3 w-3 text-amber-600" />
                          Observar
                        </button>

                        <button
                          type="button"
                          disabled={st.submitting}
                          onClick={() => handleModerateInventory(item, 'rechazado')}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                        >
                          <XCircle className="h-3 w-3" />
                          Rechazar
                        </button>

                        <button
                          type="button"
                          disabled={st.submitting}
                          onClick={() => handleModerateInventory(item, 'aprobado_produccion')}
                          className="ios-btn-primary py-1.5 px-3 text-[11px]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Aprobar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <IosPagination
            currentPage={safeInvPage}
            totalPages={totalInvPages}
            totalItems={totalInvItems}
            itemLabel="publicaciones por moderar"
            onPageChange={setInvPage}
          />
        </section>
      )}
    </div>
  );
}

export default AdminModerationPage;
