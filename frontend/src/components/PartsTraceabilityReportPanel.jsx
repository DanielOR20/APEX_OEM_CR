import { useCallback, useEffect, useState } from 'react';
import {
  FileSearch,
  Download,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Truck,
  FileText,
  ChevronDown,
  ChevronUp,
  History,
  Wrench,
  ExternalLink,
  Layers,
} from 'lucide-react';
import {
  workshopAndAdminController,
  formatUsd,
  formatCrc,
  formatDateTime,
  getFriendlyOrderStatus,
  getFriendlyAvailability,
} from '../controllers/workshopAndAdminController';
import { resolveBackendAssetUrl } from '../services/apiClient.js';
import { IosPagination, paginateItems } from './ui/IosUiControls';

function getScoreBadgeClasses(scorePct) {
  const num = Number(scorePct || 0);
  if (num >= 80) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (num >= 50) return 'bg-[#F3E8FF] text-[#6D28D9] border-[#6D28D9]/25';
  if (num > 0) return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-zinc-100 text-zinc-700 border-zinc-200';
}

export function PartsTraceabilityReportPanel() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [oemQuery, setOemQuery] = useState('');
  const [systemFilter, setSystemFilter] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [page, setPage] = useState(1);

  const loadReport = useCallback(async (queryParam = oemQuery, sysParam = systemFilter) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { limit: 24 };
      if (String(queryParam || '').trim()) params.oem_code = String(queryParam).trim();
      if (String(sysParam || '').trim()) params.system_name = String(sysParam).trim();

      const data = await workshopAndAdminController.service.getPartsTraceabilityReport(params);
      setReport(data || null);
      const firstId = data?.items?.[0]?.id;
      if (firstId) {
        setExpandedIds((prev) => (Object.keys(prev).length === 0 ? { [firstId]: true } : prev));
      }
      setPage(1);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible generar el reporte automatizado de trazabilidad OEM.');
    } finally {
      setLoading(false);
    }
  }, [oemQuery, systemFilter]);

  useEffect(() => {
    loadReport('', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadReport(oemQuery, systemFilter);
  };

  const handleDownloadCsv = async () => {
    setExportingCsv(true);
    setErrorMsg('');
    try {
      const params = { limit: 100 };
      if (oemQuery.trim()) params.oem_code = oemQuery.trim();
      if (systemFilter.trim()) params.system_name = systemFilter.trim();

      const blobData = await workshopAndAdminController.service.exportPartsTraceabilityCsvBlob(params);
      const blob = new Blob([blobData], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `apex-oem-cr-trazabilidad-${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible descargar el reporte CSV de trazabilidad.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handlePrintPdf = () => {
    const items = Array.isArray(report?.items) ? report.items : [];
    if (items.length > 0) {
      const allOpen = {};
      items.forEach((it) => {
        allOpen[it.id] = true;
      });
      setExpandedIds(allOpen);
    }
    setTimeout(() => {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    }, 120);
  };

  const toggleExpand = (partId) => {
    setExpandedIds((prev) => ({ ...prev, [partId]: !prev[partId] }));
  };

  const summary = report?.summary || {};
  const availableSystems = Array.isArray(report?.available_systems) ? report.available_systems : [];
  const items = Array.isArray(report?.items) ? report.items : [];
  const paged = paginateItems(items, page, 5);

  return (
    <div className="space-y-3 print:space-y-2">
      {/* Encabezado para Impresión / PDF */}
      <div className="hidden print:block border-b border-[#E5E7EB] pb-2">
        <h2 className="text-base font-bold text-[#09090B]">
          APEX OEM CR · Reporte Automatizado de Trazabilidad de Repuestos OEM
        </h2>
        <p className="text-[11px] text-[#52525B]">
          Generado: {formatDateTime(summary.generated_at)} · TC BCCR Venta: ₡
          {Number(summary.exchange_rate_used || 0).toFixed(2)} · Piezas trazadas:{' '}
          {summary.total_traced_parts ?? 0}
        </p>
      </div>

      {/* Controles de Filtro y Exportación */}
      <section className="ios-card-lg p-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileSearch className="h-3.5 w-3.5" />
              Trazabilidad Automatizada OEM · Sequelize MySQL
            </div>
            <h2 className="mt-1 text-base font-bold text-[#09090B]">
              Cadena Completa: Origen OEM → Taller y Evidencia → Órdenes → Garantías y Auditoría
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadReport(oemQuery, systemFilter)}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Recargar
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={exportingCsv || loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5 text-[#6D28D9]" />
              {exportingCsv ? 'Exportando CSV...' : 'Descargar CSV (Excel)'}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={loading}
              className="ios-btn-primary px-3.5 py-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir / PDF
            </button>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="grid gap-2 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#52525B]" />
            <input
              type="text"
              value={oemQuery}
              onChange={(e) => setOemQuery(e.target.value)}
              placeholder="Buscar código OEM o nombre (ej. 5TA-11311-00-00)..."
              className="ios-input pl-8 py-1.5 text-xs"
            />
          </div>

          <div className="sm:col-span-4">
            <select
              value={systemFilter}
              onChange={(e) => {
                const next = e.target.value;
                setSystemFilter(next);
                loadReport(oemQuery, next);
              }}
              aria-label="Filtrar por sistema OEM"
              className="ios-input py-1.5 text-xs"
            >
              <option value="">Todos los sistemas OEM</option>
              {availableSystems.map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" disabled={loading} className="ios-btn-primary sm:col-span-2 py-1.5 text-xs">
            Consultar en Vivo
          </button>
        </form>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* 5 KPIs Ejecutivos de Trazabilidad */}
      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <div className="ios-card bg-white p-3">
          <span className="text-[11px] font-semibold text-[#52525B]">Piezas Trazadas</span>
          <div className="font-mono-tech text-xl font-bold text-[#09090B]">
            {loading ? '—' : summary.total_traced_parts ?? 0}
          </div>
        </div>

        <div className="ios-card bg-white p-3">
          <span className="text-[11px] font-semibold text-[#52525B]">OEM Verificadas</span>
          <div className="font-mono-tech text-xl font-bold text-emerald-700">
            {loading ? '—' : summary.verified_oem_count ?? 0}
          </div>
        </div>

        <div className="ios-card bg-white p-3">
          <span className="text-[11px] font-semibold text-[#52525B]">Con Evidencia Válida</span>
          <div className="font-mono-tech text-xl font-bold text-[#6D28D9]">
            {loading ? '—' : summary.with_evidence_count ?? 0}
          </div>
        </div>

        <div className="ios-card bg-white p-3">
          <span className="text-[11px] font-semibold text-[#52525B]">Órdenes Vinculadas</span>
          <div className="font-mono-tech text-xl font-bold text-[#09090B]">
            {loading ? '—' : summary.total_linked_orders ?? 0}
          </div>
          {!loading && Number(summary.open_warranty_claims || 0) > 0 && (
            <span className="text-[10px] font-semibold text-amber-700">
              {summary.open_warranty_claims} reclamo(s) abiertos
            </span>
          )}
        </div>

        <div className="ios-card bg-white p-3">
          <span className="text-[11px] font-semibold text-[#52525B]">Índice Trazabilidad Prom.</span>
          <div className="font-mono-tech text-xl font-bold text-[#6D28D9]">
            {loading ? '—' : `${summary.avg_traceability_score_pct ?? 0}%`}
          </div>
          <span className="font-mono-tech text-[10px] text-[#52525B]">
            BCCR: ₡{Number(summary.exchange_rate_used || 0).toFixed(2)}
          </span>
        </div>
      </section>

      {/* Tarjetas Desplegables con Línea de Tiempo de 4 Etapas */}
      <section className="space-y-2.5">
        {loading ? (
          <div className="ios-card-lg p-8 text-center text-xs text-[#52525B]">
            Consultando trazabilidad completa de repuestos OEM en MySQL...
          </div>
        ) : items.length === 0 ? (
          <div className="ios-card-lg p-8 text-center text-xs text-[#52525B]">
            No se encontraron repuestos OEM con el filtro seleccionado.
          </div>
        ) : (
          paged.pageItems.map((part) => {
            const isOpen = Boolean(expandedIds[part.id]);
            return (
              <article key={part.id} className="ios-card-lg bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleExpand(part.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-[#F5F5F7]/50 transition"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-xs font-bold text-[#6D28D9]">
                        {part.oem_code}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          part.verification_level === 'verificado'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {part.verification_level === 'verificado' ? 'OEM Verificado' : 'Orientativo'}
                      </span>
                      <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                        {part.system_name}
                      </span>
                      {part.superseded_by_code && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-indigo-700">
                          Reemplazo → {part.superseded_by_code}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[#09090B]">{part.name}</h3>
                    <p className="text-[11px] text-[#52525B]">
                      {part.motorcycle
                        ? `${part.motorcycle.brand} ${part.motorcycle.model} (${part.motorcycle.year})${
                            part.motorcycle.engine_cc ? ` · ${part.motorcycle.engine_cc}cc` : ''
                          }`
                        : 'Modelo catalogado'}{' '}
                      · Ref. OEM: {formatUsd(part.reference_usd)} ({formatCrc(part.reference_crc)})
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right font-mono-tech text-[10px] text-[#52525B] hidden sm:block">
                      <div>{(part.supply_offers || []).length} oferta(s)</div>
                      <div>{(part.orders || []).length} orden(es) · {(part.audit_logs || []).length} eventos</div>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 font-mono-tech text-xs font-bold ${getScoreBadgeClasses(
                        part.traceability_score_pct
                      )}`}
                    >
                      Trazabilidad {part.traceability_score_pct}%
                    </span>
                    <span className="text-[#52525B] print:hidden">
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-[#E5E7EB] bg-[#F5F5F7]/55 p-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4 text-xs">
                    {/* Etapa 1: Origen OEM & Moto */}
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                          <Layers className="h-3.5 w-3.5" />
                          1. Origen OEM & Moto
                        </span>
                        <span className="font-mono-tech text-[10px] text-[#52525B]">
                          +{part.traceability_breakdown?.oem_verified ?? 0} pts
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] text-[#18181B]">
                        <div>
                          Código: <strong className="font-mono-tech">{part.oem_code}</strong>
                        </div>
                        {part.mesh_node_id && (
                          <div>
                            Nodo 3D: <span className="font-mono-tech">{part.mesh_node_id}</span>
                          </div>
                        )}
                        <div>
                          Sucesor:{' '}
                          {part.superseded_by_code ? (
                            <span className="font-mono-tech font-semibold text-indigo-700">
                              {part.superseded_by_code}
                              {part.successor_part ? ` (${part.successor_part.name})` : ' (externo)'}
                            </span>
                          ) : (
                            'Vigente sin reemplazo'
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Etapa 2: Taller & Evidencia Documental */}
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                          <FileText className="h-3.5 w-3.5" />
                          2. Taller & Evidencia
                        </span>
                        <span className="font-mono-tech text-[10px] text-[#52525B]">
                          +
                          {(part.traceability_breakdown?.documentary_evidence ?? 0) +
                            (part.traceability_breakdown?.approved_workshop ?? 0)}{' '}
                          pts
                        </span>
                      </div>
                      {(part.supply_offers || []).length === 0 ? (
                        <p className="text-[11px] text-[#52525B]">Sin ofertas de talleres registradas.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {part.supply_offers.map((offer) => {
                            const evUrl = offer.evidence_url ? resolveBackendAssetUrl(offer.evidence_url) : '';
                            return (
                              <div key={offer.id} className="rounded-lg bg-[#F5F5F7] p-2 text-[11px] space-y-0.5">
                                <div className="flex items-center justify-between gap-1 font-semibold text-[#09090B]">
                                  <span className="truncate">
                                    {offer.workshop?.business_name || `Taller #${offer.workshop_id}`}
                                  </span>
                                  <span className="font-mono-tech text-[#6D28D9]">
                                    {formatUsd(offer.unit_price_usd)}
                                  </span>
                                </div>
                                <div className="text-[10px] text-[#52525B]">
                                  {offer.workshop?.province || 'CR'} · {getFriendlyAvailability(offer.availability_type)} · Stock {offer.stock_qty} · {offer.moderation_status}
                                </div>
                                {offer.has_valid_evidence ? (
                                  <a
                                    href={evUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 hover:underline"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    Evidencia documental válida
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-700">
                                    <AlertTriangle className="h-3 w-3" />
                                    Sin documento de respaldo
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Etapa 3: Órdenes & Hitos Logísticos */}
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                          <Truck className="h-3.5 w-3.5" />
                          3. Órdenes & Hitos
                        </span>
                        <span className="font-mono-tech text-[10px] text-[#52525B]">
                          {(part.orders || []).length} orden(es)
                        </span>
                      </div>
                      {(part.orders || []).length === 0 ? (
                        <p className="text-[11px] text-[#52525B]">Sin órdenes asociadas todavía.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {part.orders.map((ord) => (
                            <div key={ord.id} className="rounded-lg bg-[#F5F5F7] p-2 text-[11px] space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono-tech font-bold text-[#09090B]">
                                  {ord.order_code}
                                </span>
                                <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-[#6D28D9]">
                                  {getFriendlyOrderStatus(ord.status)}
                                </span>
                              </div>
                              <div className="font-mono-tech text-[10px] text-[#52525B]">
                                {formatCrc(ord.total_crc)} · Cant: {ord.quantity}
                              </div>
                              {(ord.milestones || []).length > 0 && (
                                <ul className="space-y-0.5 border-l-2 border-[#6D28D9]/30 pl-2 text-[10px] text-[#18181B]">
                                  {ord.milestones.map((m) => (
                                    <li key={m.id}>
                                      <strong>{getFriendlyOrderStatus(m.milestone)}</strong>
                                      {m.location ? ` · ${m.location}` : ''}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Etapa 4: Garantías & Auditoría */}
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          4. Garantías & Auditoría
                        </span>
                        <span className="font-mono-tech text-[10px] text-[#52525B]">
                          +{part.traceability_breakdown?.lifecycle_audit ?? 0} pts
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 text-[11px]">
                        {(part.warranty_claims || []).map((claim) => (
                          <div
                            key={`claim-${claim.id}`}
                            className="rounded-lg border border-amber-200 bg-amber-50/70 p-2 text-[10px]"
                          >
                            <div className="flex items-center justify-between font-bold text-amber-900">
                              <span className="inline-flex items-center gap-1">
                                <Wrench className="h-3 w-3" />
                                Garantía #{claim.id}
                              </span>
                              <span>{claim.status}</span>
                            </div>
                            <p className="mt-0.5 text-[#18181B]">{claim.reason}</p>
                          </div>
                        ))}

                        {(part.audit_logs || []).map((log) => (
                          <div
                            key={`audit-${log.id}`}
                            className="rounded-lg bg-[#F5F5F7] p-2 text-[10px] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1 font-mono-tech">
                              <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9] truncate">
                                <History className="h-2.5 w-2.5 shrink-0" />
                                {log.action}
                              </span>
                              <span className="shrink-0 text-[#52525B]">{log.actor_role || 'sys'}</span>
                            </div>
                            <div className="text-[#52525B]">{formatDateTime(log.created_at)}</div>
                          </div>
                        ))}

                        {(part.warranty_claims || []).length === 0 && (part.audit_logs || []).length === 0 && (
                          <p className="text-[#52525B]">Sin reclamos de garantía ni eventos recientes.</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      <div className="print:hidden">
        <IosPagination
          currentPage={paged.currentPage}
          totalPages={paged.totalPages}
          totalItems={paged.totalItems}
          itemLabel="repuestos trazados"
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

export default PartsTraceabilityReportPanel;
