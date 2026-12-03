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
      setErrorMsg(apiErr.message || 'No se pudo consultar al Copiloto (Agente 07).');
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

  return (
    <div className="space-y-6">
      {/* Cabecera y Aviso Gobernanza */}
      <section className="ios-card-lg p-7 sm:p-9 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Package className="h-3.5 w-3.5" />
              Inventario OEM y Moderación · UI-26 a UI-28
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Publicación y Gobernanza de Repuestos OEM
            </h1>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/55 p-4 text-xs text-[#18181B]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
          <div>
            <p className="font-bold text-[#6D28D9]">Regla de Gobernanza en Producción</p>
            <p className="mt-0.5">
              Todo repuesto publicado ingresa inicialmente en{' '}
              <span className="font-mono-tech font-semibold">pendiente_aprobacion</span>. Solo los ítems con estado{' '}
              <span className="font-mono-tech font-semibold">aprobado_produccion</span> se muestran en el catálogo público y comparador de compradores.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Formulario Publicar Nuevo Repuesto OEM (UI-27) */}
        <form
          onSubmit={handlePublishSubmit}
          className="rounded-3xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#09090B]">
              Publicar Nuevo Repuesto OEM (Envío a Moderación)
            </h2>

            <button
              type="button"
              onClick={handleRunAgent7}
              disabled={agent7Loading || !selectedMasterPart}
              className="ios-btn-secondary py-2 px-3.5 text-xs"
            >
              {agent7Loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              Copiloto del Taller (Agente 07)
            </button>
          </div>

          {agent7Result && (
            <div className="rounded-2xl border border-[#6D28D9]/25 bg-white p-3.5 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Dictamen Previo Agente 07
              </div>
              <p className="text-[#18181B]">{agent7Result.summary}</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Pieza Maestra del Catálogo OEM
              </label>
              <select
                value={oemPartId}
                onChange={(e) => setOemPartId(e.target.value)}
                required
                className="ios-input"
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
                Modalidad de Disponibilidad
              </label>
              <select
                value={availabilityType}
                onChange={(e) => setAvailabilityType(e.target.value)}
                className="ios-input"
              >
                <option value="inmediato_cr">Entrega Inmediata CR</option>
                <option value="pedido_local">Pedido Local CR</option>
                <option value="importacion">Importación Bajo Pedido</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Precio Unitario USD
              </label>
              <input
                type="number"
                step="0.01"
                min="0.5"
                required
                value={priceUsd}
                onChange={(e) => setPriceUsd(e.target.value)}
                className="ios-input font-mono-tech"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Stock Disponible
              </label>
              <input
                type="number"
                min="0"
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="ios-input font-mono-tech"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Entrega (días)
              </label>
              <input
                type="number"
                min="0"
                required
                value={deliveryDays}
                onChange={(e) => setDeliveryDays(e.target.value)}
                className="ios-input font-mono-tech"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Garantía (días)
              </label>
              <input
                type="number"
                min="0"
                required
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="ios-input font-mono-tech"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Evidencia / Factura de Respaldo OEM (`POST /uploads/evidence`)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-dashed border-[#6D28D9]/45 bg-white px-4 py-2.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]/40">
                  {uploadingFile ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {uploadingFile ? 'Subiendo archivo...' : 'Subir Factura / Foto (JPG, PNG, PDF)'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    onChange={handleUploadEvidence}
                    className="hidden"
                  />
                </label>

                {evidenceUrl && (
                  <span className="truncate font-mono-tech text-[11px] text-emerald-700">
                    ✓ {evidenceUrl}
                  </span>
                )}
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-xs text-[#18181B]">
            <input
              type="checkbox"
              checked={originalityDeclared}
              onChange={(e) => setOriginalityDeclared(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9] focus:ring-[#9D00FF]"
            />
            <span>
              <strong>Declaración obligatoria de originalidad:</strong> Certifico que el repuesto publicado es 100% original OEM de fábrica y acepto su revisión documental antes de publicarse en producción.
            </span>
          </label>

          <button type="submit" disabled={submitting} className="ios-btn-primary px-6 py-3 text-xs">
            <Plus className="h-4 w-4" />
            {submitting ? 'Enviando a moderación...' : 'Publicar Repuesto OEM a Moderación'}
          </button>
        </form>
      </section>

      {/* Inventario Separado por Estado de Moderación */}
      <section className="ios-card-lg p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#09090B]">Mi Inventario por Estado</h2>
          <div className="inline-flex rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-1">
            {tabList.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-white text-[#09090B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-[#F5F5F7]" />
        ) : currentItems.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-8 text-center text-xs text-[#52525B]">
            No tienes ítems en estado <span className="font-mono-tech font-bold">{activeTab}</span>.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {currentItems.map((item) => {
              const part = item.oemPart || {};
              return (
                <article key={item.id} className="ios-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                      {part.oem_code || `OEM #${item.oem_part_id}`}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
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

                  <div>
                    <h3 className="text-base font-bold text-[#09090B]">
                      {part.name || 'Repuesto OEM'}
                    </h3>
                    {part.motorcycle && (
                      <p className="text-xs text-[#52525B]">
                        {part.motorcycle.brand} {part.motorcycle.model} ({part.motorcycle.year})
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 font-mono-tech text-xs">
                    <div>
                      <span className="text-[10px] text-[#52525B]">Precio</span>
                      <div className="font-bold text-[#09090B]">{formatUsd(item.price_usd)}</div>
                      <div className="text-[10px] text-[#52525B]">{formatCrc(item.price_crc)}</div>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#52525B]">Stock / Modalidad</span>
                      <div className="font-bold text-[#09090B]">{item.stock_qty} u.</div>
                      <div className="text-[10px] text-[#52525B]">{item.availability_type}</div>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#52525B]">Plazos</span>
                      <div className="font-bold text-[#09090B]">{item.delivery_days}d envío</div>
                      <div className="text-[10px] text-[#52525B]">{item.warranty_days}d gar.</div>
                    </div>
                  </div>

                  {item.moderation_notes && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <strong>Nota de moderación:</strong> {item.moderation_notes}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default WorkshopInventoryPage;
