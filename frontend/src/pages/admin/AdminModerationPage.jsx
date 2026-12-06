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
  Copy,
} from 'lucide-react';
import { API_BASE_URL } from '../../api/httpClient';
import {
  workshopAndAdminController,
  formatUsd,
  getFriendlyModerationStatus,
} from '../../controllers/workshopAndAdminController';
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

export function AdminModerationPage() {
  const [activeTab, setActiveTab] = useState('workshops');
  const [pendingWorkshops, setPendingWorkshops] = useState([]);
  const [pendingInventory, setPendingInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [workshopStates, setWorkshopStates] = useState({});
  const [inventoryStates, setInventoryStates] = useState({});

  const [precheckLoading, setPrecheckLoading] = useState(false);
  const [precheckResult, setPrecheckResult] = useState(null);
  const [wsPage, setWsPage] = useState(1);
  const [invPage, setInvPage] = useState(1);

  const loadQueues = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ws, inv] = await Promise.all([
        workshopAndAdminController.service.listPendingWorkshops(),
        workshopAndAdminController.service.listPendingOffers(),
      ]);
      setPendingWorkshops(ws);
      setPendingInventory(inv);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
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
      const hacienda = await workshopAndAdminController.service.verifyHaciendaTaxpayer(
        workshop.legal_id
      );
      setWorkshopStates((prev) => ({
        ...prev,
        [wid]: {
          ...(prev[wid] || {}),
          loadingHacienda: false,
          hacienda,
          haciendaError: '',
        },
      }));
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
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
      await workshopAndAdminController.service.reviewWorkshop(wid, {
        decision,
        notes: state.notes?.trim() || `Revisión administrativa: ${decision}`,
        hacienda_verified: state.hacienda ? Boolean(state.hacienda.activeTaxpayer) : undefined,
      });
      setSuccessMsg(`Taller "${workshop.business_name}" actualizado correctamente.`);
      await loadQueues();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo completar la revisión del taller.');
    } finally {
      setWorkshopStates((prev) => ({
        ...prev,
        [wid]: { ...(prev[wid] || {}), submitting: false },
      }));
    }
  };

  const handleRunPrecheck = async () => {
    setPrecheckLoading(true);
    setErrorMsg('');
    try {
      const res = await workshopAndAdminController.service.runModerationPrecheck();
      setPrecheckResult(res);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo completar la pre-evaluación.');
    } finally {
      setPrecheckLoading(false);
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
      await workshopAndAdminController.service.moderateOffer(itemId, {
        decision,
        notes: state.notes?.trim() || `Decisión editorial: ${getFriendlyModerationStatus(decision)}`,
      });
      setSuccessMsg(
        `Publicación #${itemId} (${item.oemPart?.oem_code || 'OEM'}) actualizada a "${getFriendlyModerationStatus(decision)}".`
      );
      await loadQueues();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo moderar la oferta.');
    } finally {
      setInventoryStates((prev) => ({
        ...prev,
        [itemId]: { ...(prev[itemId] || {}), submitting: false },
      }));
    }
  };

  const precheckEvals = Array.isArray(precheckResult?.data?.evaluations)
    ? precheckResult.data.evaluations
    : [];

  const {
    pageItems: pagedWorkshops,
    currentPage: safeWsPage,
    totalPages: totalWsPages,
    totalItems: totalWsItems,
  } = paginateItems(pendingWorkshops, wsPage, 4);

  const {
    pageItems: pagedInventory,
    currentPage: safeInvPage,
    totalPages: totalInvPages,
    totalItems: totalInvItems,
  } = paginateItems(pendingInventory, invPage, 4);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Moderación Comercial y Técnica
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Aprobación de Talleres y Ofertas OEM
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'workshops', label: `Talleres (${pendingWorkshops.length})`, icon: Store },
                { id: 'inventory', label: `Ofertas OEM (${pendingInventory.length})`, icon: Package },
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
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
              {pagedWorkshops.map((ws) => {
                const st = workshopStates[ws.id] || {};
                return (
                  <article
                    key={ws.id}
                    className="ios-card-lg flex flex-col justify-between gap-3 overflow-hidden p-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                              {ws.legal_id}
                            </span>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              {ws.approval_status === 'subsanar' ? 'En Subsanación' : 'Pendiente'}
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
                            <span className="font-bold text-[#6D28D9]">Registro Tributario CR</span>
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
                        placeholder="Notas de verificación..."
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

      {activeTab === 'inventory' && (
        <section className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
          <div className="ios-card flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <div>
              <h2 className="text-xs font-bold text-[#09090B]">
                Detector de Tarifas Atípicas y Duplicados OEM
              </h2>
              <p className="text-[11px] text-[#52525B]">
                Verifica código de fábrica, duplicidad de ofertas y desviaciones &gt; 40% respecto a referencia.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunPrecheck}
              disabled={precheckLoading || pendingInventory.length === 0}
              className="ios-btn-primary px-3.5 py-1.5 text-xs"
            >
              {precheckLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cpu className="h-3.5 w-3.5" />
              )}
              Pre-evaluar publicaciones
            </button>
          </div>

          {precheckResult && (
            <div className="shrink-0 rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/50 px-3.5 py-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Resultado Pre-Evaluación · {precheckResult.latency_ms ?? 0}ms
              </div>
              <p className="line-clamp-2 text-[#18181B]">{precheckResult.summary}</p>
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
              No hay ofertas OEM pendientes de revisión.
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
              {pagedInventory.map((item) => {
                const part = item.oemPart || {};
                const ws = item.workshop || {};
                const st = inventoryStates[item.id] || {};
                const refUsd = Number(part.reference_usd || 0);
                const priceUsd = Number(item.price_usd || 0);
                const deviationPct =
                  item.price_deviation_pct ??
                  (refUsd > 0 ? Math.round((Math.abs(priceUsd - refUsd) / refUsd) * 1000) / 10 : 0);
                const isPriceAnomaly = Boolean(item.is_price_anomaly ?? (refUsd > 0 && deviationPct >= 40));
                const duplicateCount = Number(item.duplicate_offers_count || 0);
                const sameWorkshopDuplicates = Number(item.same_workshop_duplicates || 0);
                const evidenceHref = resolveEvidenceUrl(item.evidence_url);
                const autoEval = precheckEvals.find(
                  (ev) => Number(ev.inventory_id) === Number(item.id)
                );

                return (
                  <article
                    key={item.id}
                    className={`ios-card-lg flex flex-col justify-between gap-2.5 overflow-hidden p-4 ${
                      isPriceAnomaly || sameWorkshopDuplicates > 0 ? 'border-amber-300' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                              {part.oem_code || `OEM #${item.oem_part_id}`}
                            </span>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              {getFriendlyModerationStatus(item.moderation_status)}
                            </span>
                            {isPriceAnomaly && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                <AlertTriangle className="h-3 w-3" />
                                Tarifa atípica (Δ {deviationPct}%)
                              </span>
                            )}
                            {sameWorkshopDuplicates > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                <Copy className="h-3 w-3" />
                                Duplicada en el mismo taller ({sameWorkshopDuplicates})
                              </span>
                            ) : duplicateCount > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                                <Copy className="h-3 w-3" />
                                {duplicateCount} ofertas activas del mismo OEM
                              </span>
                            ) : null}
                            {autoEval && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  autoEval.risk_level === 'alto'
                                    ? 'bg-red-50 text-red-700'
                                    : autoEval.risk_level === 'medio'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                Rec.: {autoEval.recommendation} ({autoEval.risk_level})
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1.5 text-sm font-bold text-[#09090B]">
                            {part.name || 'Repuesto OEM'}
                          </h3>
                          <p className="text-[11px] text-[#52525B]">
                            Taller: <strong className="text-[#18181B]">{ws.business_name}</strong> ·{' '}
                            {ws.canton}, {ws.province} · Stock:{' '}
                            <span className="font-mono-tech font-semibold">{item.stock_qty} u.</span>
                          </p>
                        </div>

                        <div
                          className={`rounded-xl border px-2.5 py-1.5 font-mono-tech text-[11px] text-right ${
                            isPriceAnomaly
                              ? 'border-red-200 bg-red-50 text-red-900'
                              : 'border-[#E5E7EB] bg-[#F5F5F7]'
                          }`}
                        >
                          <div>
                            Pub.: <strong className="text-[#09090B]">{formatUsd(priceUsd)}</strong>
                          </div>
                          <div className={isPriceAnomaly ? 'font-bold text-red-700' : 'text-[#52525B]'}>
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
                        placeholder="Notas de moderación editorial..."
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
            itemLabel="ofertas por moderar"
            onPageChange={setInvPage}
          />
        </section>
      )}
    </div>
  );
}

export default AdminModerationPage;
