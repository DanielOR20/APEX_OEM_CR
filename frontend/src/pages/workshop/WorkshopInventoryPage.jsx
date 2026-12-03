import { useEffect, useState } from 'react';
import {
  Package,
  Plus,
  Upload,
  Cpu,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function WorkshopInventoryPage() {
  const [byStatus, setByStatus] = useState({
    aprobado_produccion: [],
    pendiente_aprobacion: [],
    observado: [],
    rechazado: [],
  });
  const [masterParts, setMasterParts] = useState([]);
  const [activeTab, setActiveTab] = useState('aprobado_produccion');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form Publicar Repuesto OEM (UI-27)
  const [oemPartId, setOemPartId] = useState('');
  const [priceUsd, setPriceUsd] = useState('45.00');
  const [stockQty, setStockQty] = useState('4');
  const [deliveryDays, setDeliveryDays] = useState('1');
  const [warrantyDays, setWarrantyDays] = useState('60');
  const [availabilityType, setAvailabilityType] = useState('inmediato_cr');
  const [originalityDeclared, setOriginalityDeclared] = useState(false);
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [page, setPage] = useState(1);

  // Agente 07 Copiloto del Taller
  const [agent7Loading, setAgent7Loading] = useState(false);
  const [agent7Result, setAgent7Result] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [dashRes, partsRes] = await Promise.all([
        httpClient.get('/workshops/me/dashboard'),
        httpClient.get('/catalog/parts', { params: { limit: 100 } }),
      ]);
      const inv = dashRes.data?.data?.inventory_by_status;
      if (inv) {
        setByStatus({
          aprobado_produccion: inv.aprobado_produccion || [],
          pendiente_aprobacion: inv.pendiente_aprobacion || [],
          observado: inv.observado || [],
          rechazado: inv.rechazado || [],
        });
      }

      const parts = Array.isArray(partsRes.data?.data?.items) ? partsRes.data.data.items : [];
      setMasterParts(parts);
      if (parts.length > 0 && !oemPartId) {
        setOemPartId(String(parts[0].id));
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar inventario y catálogo OEM.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedMasterPart = masterParts.find((p) => String(p.id) === String(oemPartId)) || null;

  const handleUploadEvidence = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await httpClient.post('/uploads/evidence', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setEvidenceUrl(data?.data?.url || '');
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible subir la factura o evidencia.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleRunAgent7 = async () => {
    if (!selectedMasterPart?.oem_code) return;
    setAgent7Loading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.post('/ai/agents/7/execute', {
        oem_code: selectedMasterPart.oem_code,
        evidence_url: evidenceUrl.trim() || undefined,
      });
      setAgent7Result(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo consultar el asistente de validación técnica.');
    } finally {
      setAgent7Loading(false);
    }
  };

  const handlePublishSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!originalityDeclared) {
      setErrorMsg(
        'Debes marcar la declaración obligatoria de originalidad OEM antes de enviar a moderación.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await httpClient.post('/workshops/me/inventory', {
        oem_part_id: Number(oemPartId),
        price_usd: Number(priceUsd),
        stock_qty: Number(stockQty),
        availability_type: availabilityType,
        delivery_days: Number(deliveryDays),
        warranty_days: Number(warrantyDays),
        evidence_url: evidenceUrl.trim() || undefined,
      });

      setSuccessMsg(
        'Repuesto enviado a cola de moderación administrativa (estado: pendiente_aprobacion).'
      );
      setOriginalityDeclared(false);
      setEvidenceUrl('');
      setAgent7Result(null);
      setActiveTab('pendiente_aprobacion');
      setPage(1);
      setPublishModalOpen(false);
      await loadData();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo publicar el repuesto OEM.');
    } finally {
      setSubmitting(false);
    }
  };

  const tabList = [
    { id: 'aprobado_produccion', label: 'Aprobados', count: byStatus.aprobado_produccion.length },
    {
      id: 'pendiente_aprobacion',
      label: 'Pendientes',
      count: byStatus.pendiente_aprobacion.length,
    },
    { id: 'observado', label: 'Observados', count: byStatus.observado.length },
  ];

  const currentItems = byStatus[activeTab] || [];
  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(currentItems, page, 4);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Cabecera Compacta con Botón Modal + Segmented Tabs */}
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Package className="h-3.5 w-3.5" />
                Inventario OEM y Moderación
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF]/60 px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9]">
                <ShieldCheck className="h-3 w-3" />
                Solo artículos aprobados pasan a catálogo público
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Publicación y Gobernanza de Repuestos OEM
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <button
              type="button"
              onClick={() => setPublishModalOpen(true)}
              className="ios-btn-primary px-4 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Publicar Repuesto OEM
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <IosSegmentedTabs
            value={activeTab}
            onChange={(val) => {
              setActiveTab(val);
              setPage(1);
            }}
            tabs={tabList.map((tab) => ({
              id: tab.id,
              label: `${tab.label} (${tab.count})`,
            }))}
          />
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {/* Inventario Paginado Sin Scroll */}
      <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
        {loading ? (
          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((s) => (
              <div key={s} className="ios-card animate-pulse p-5" />
            ))}
          </div>
        ) : currentItems.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-8 text-center text-xs text-[#52525B]">
            No tienes ítems en estado <span className="ml-1 font-mono-tech font-bold">{activeTab}</span>.
          </div>
        ) : (
          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
            {pageItems.map((item) => {
              const part = item.oemPart || {};
              return (
                <article
                  key={item.id}
                  className="ios-card flex h-full flex-col justify-between p-4 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <PartImage
                        compact
                        src={part.image_url}
                        brand={part.motorcycle?.brand}
                        systemName={part.system_name}
                        partName={part.name}
                        className="h-14 w-14 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                            {part.oem_code || `OEM #${item.oem_part_id}`}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-bold ${
                              item.moderation_status === 'aprobado_produccion'
                                ? 'bg-emerald-50 text-emerald-700'
                                : item.moderation_status === 'observado'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {item.moderation_status === 'pendiente_aprobacion' && (
                              <Clock className="h-3 w-3" />
                            )}
                            {item.moderation_status === 'observado' && (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {item.moderation_status}
                          </span>
                        </div>

                        <h3 className="mt-1 truncate text-sm font-bold text-[#09090B]">
                          {part.name || 'Repuesto OEM'}
                        </h3>
                        {part.motorcycle && (
                          <p className="truncate text-[11px] text-[#52525B]">
                            {part.motorcycle.brand} {part.motorcycle.model} ({part.motorcycle.year})
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 font-mono-tech text-xs">
                      <div>
                        <span className="text-[10px] text-[#52525B]">Precio</span>
                        <div className="font-bold text-[#09090B]">{formatUsd(item.price_usd)}</div>
                        <div className="text-[10px] text-[#52525B]">{formatCrc(item.price_crc)}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#52525B]">Stock</span>
                        <div className="font-bold text-[#09090B]">{item.stock_qty} u.</div>
                        <div className="truncate text-[10px] text-[#52525B]">{item.availability_type}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#52525B]">Plazos</span>
                        <div className="font-bold text-[#09090B]">{item.delivery_days}d envío</div>
                        <div className="text-[10px] text-[#52525B]">{item.warranty_days}d gar.</div>
                      </div>
                    </div>

                    {item.moderation_notes && (
                      <div className="truncate rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                        <strong>Nota:</strong> {item.moderation_notes}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <IosPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemLabel="ofertas"
          onPageChange={setPage}
        />
      </section>

      {/* Modal Apple: Publicar Nuevo Repuesto OEM */}
      <IosModal
        open={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        title="Publicar Nuevo Repuesto OEM"
        subtitle="Valida código y requisitos técnicos, adjunta evidencia y certifica originalidad de fábrica"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handlePublishSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#52525B]">
              Asistente Técnico para Talleres antes de enviar a revisión
            </span>
            <button
              type="button"
              onClick={handleRunAgent7}
              disabled={agent7Loading || !selectedMasterPart}
              className="ios-btn-secondary py-1.5 px-3 text-xs"
            >
              {agent7Loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              Verificar código y requisitos
            </button>
          </div>

          {agent7Result && (
            <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/40 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Verificación Técnica Preliminar
              </div>
              <p className="text-[#18181B]">{agent7Result.summary}</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Pieza Maestra del Catálogo OEM
              </label>
              <select
                value={oemPartId}
                onChange={(e) => setOemPartId(e.target.value)}
                required
                className="ios-input text-xs"
              >
                {masterParts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.oem_code} · {p.name} ({p.motorcycle?.brand} {p.motorcycle?.model})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Modalidad
              </label>
              <select
                value={availabilityType}
                onChange={(e) => setAvailabilityType(e.target.value)}
                className="ios-input text-xs"
              >
                <option value="inmediato_cr">Entrega Inmediata CR</option>
                <option value="pedido_local">Pedido Local CR</option>
                <option value="importacion">Importación Bajo Pedido</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Precio USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0.5"
                required
                value={priceUsd}
                onChange={(e) => setPriceUsd(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">Stock</label>
              <input
                type="number"
                min="0"
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">Entrega (d)</label>
              <input
                type="number"
                min="0"
                required
                value={deliveryDays}
                onChange={(e) => setDeliveryDays(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">Garantía (d)</label>
              <input
                type="number"
                min="0"
                required
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Evidencia / Factura OEM
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#6D28D9]/45 bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]/40">
                  {uploadingFile ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploadingFile ? 'Subiendo...' : 'Subir Factura / Foto'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    onChange={handleUploadEvidence}
                    className="hidden"
                  />
                </label>

                {evidenceUrl && (
                  <span className="truncate font-mono-tech text-[10px] text-emerald-700">
                    ✓ {evidenceUrl.split('/').pop()}
                  </span>
                )}
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs text-[#18181B]">
            <input
              type="checkbox"
              checked={originalityDeclared}
              onChange={(e) => setOriginalityDeclared(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9]"
            />
            <span>
              <strong>Declaración obligatoria de originalidad:</strong> Certifico que el repuesto es 100% original OEM de fábrica.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPublishModalOpen(false)}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button type="submit" disabled={submitting} className="ios-btn-primary py-2 px-5 text-xs">
              <Plus className="h-4 w-4" />
              {submitting ? 'Enviando...' : 'Publicar Repuesto OEM a Moderación'}
            </button>
          </div>
        </form>
      </IosModal>
    </div>
  );
}

export default WorkshopInventoryPage;
