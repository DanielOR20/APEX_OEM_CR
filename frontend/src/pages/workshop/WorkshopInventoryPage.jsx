import { useEffect, useState } from 'react';
import {
  Package,
  Plus,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
  Cpu,
  AlertCircle,
  ShieldCheck,
  Loader2,
  Sparkles,
  Search,
  Pencil,
} from 'lucide-react';
import { PartImage } from '../../components/PartImage';
import {
  workshopAndAdminController,
  formatUsd,
  formatCrc,
  getFriendlyModerationStatus,
  getFriendlyAvailability,
} from '../../controllers/workshopAndAdminController';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

export function WorkshopInventoryPage() {
  const [byStatus, setByStatus] = useState({
    aprobado_produccion: [],
    pendiente_aprobacion: [],
    observado: [],
    rechazado: [],
  });
  const [masterParts, setMasterParts] = useState([]);
  const [masterTotal, setMasterTotal] = useState(0);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [searchingCatalog, setSearchingCatalog] = useState(false);

  const [inventorySearch, setInventorySearch] = useState('');
  const [activeTab, setActiveTab] = useState('aprobado_produccion');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modal Publicar / Editar Oferta OEM
  const [oemPartId, setOemPartId] = useState('');
  const [editingOffer, setEditingOffer] = useState(null);
  const [priceUsd, setPriceUsd] = useState('45.00');
  const [stockQty, setStockQty] = useState('4');
  const [deliveryDays, setDeliveryDays] = useState('1');
  const [warrantyDays, setWarrantyDays] = useState('60');
  const [availabilityType, setAvailabilityType] = useState('inmediato_cr');
  const [originalityDeclared, setOriginalityDeclared] = useState(false);
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [precheckLoading, setPrecheckLoading] = useState(false);
  const [precheckResult, setPrecheckResult] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [dash, catalogRes] = await Promise.all([
        workshopAndAdminController.service.getWorkshopDashboard(),
        workshopAndAdminController.searchCatalogParts('', 30),
      ]);
      const inv = dash?.inventory_by_status;
      if (inv) {
        setByStatus({
          aprobado_produccion: inv.aprobado_produccion || [],
          pendiente_aprobacion: inv.pendiente_aprobacion || [],
          observado: inv.observado || [],
          rechazado: inv.rechazado || [],
        });
      }
      setMasterParts(catalogRes.items);
      setMasterTotal(catalogRes.total);
      if (catalogRes.items.length > 0 && !oemPartId) {
        setOemPartId(String(catalogRes.items[0].id));
      }
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar inventario y catálogo OEM.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Búsqueda en vivo sobre los 4,208+ repuestos del catálogo maestro
  useEffect(() => {
    if (!offerModalOpen || editingOffer) return;
    const handle = setTimeout(async () => {
      setSearchingCatalog(true);
      try {
        const res = await workshopAndAdminController.searchCatalogParts(catalogSearch, 30);
        setMasterParts(res.items);
        setMasterTotal(res.total);
        if (res.items.length > 0 && !res.items.some((p) => String(p.id) === String(oemPartId))) {
          setOemPartId(String(res.items[0].id));
        }
      } catch {
        // Mantiene lista actual ante fallos transitorios de búsqueda
      } finally {
        setSearchingCatalog(false);
      }
    }, 280);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogSearch, offerModalOpen, editingOffer]);

  const selectedMasterPart =
    editingOffer?.oemPart ||
    masterParts.find((p) => String(p.id) === String(oemPartId)) ||
    null;

  const openNewOfferModal = () => {
    setEditingOffer(null);
    setCatalogSearch('');
    setPriceUsd('45.00');
    setStockQty('4');
    setDeliveryDays('1');
    setWarrantyDays('60');
    setAvailabilityType('inmediato_cr');
    setOriginalityDeclared(false);
    setEvidenceUrl('');
    setPrecheckResult(null);
    setErrorMsg('');
    setOfferModalOpen(true);
  };

  const openEditOfferModal = (item) => {
    setEditingOffer(item);
    setOemPartId(String(item.oem_part_id));
    setPriceUsd(String(item.price_usd || '0'));
    setStockQty(String(item.stock_qty ?? 0));
    setDeliveryDays(String(item.delivery_days ?? 1));
    setWarrantyDays(String(item.warranty_days ?? 30));
    setAvailabilityType(item.availability_type || 'inmediato_cr');
    setOriginalityDeclared(true);
    setEvidenceUrl(item.evidence_url || '');
    setPrecheckResult(null);
    setErrorMsg('');
    setOfferModalOpen(true);
  };

  const handleUploadEvidence = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setErrorMsg('');
    try {
      const uploaded = await workshopAndAdminController.service.uploadEvidenceFile(file);
      setEvidenceUrl(uploaded?.url || '');
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible subir la factura o evidencia.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleRunPrecheck = async () => {
    if (!selectedMasterPart?.oem_code) return;
    setPrecheckLoading(true);
    setErrorMsg('');
    try {
      const res = await workshopAndAdminController.service.runWorkshopPrecheck({
        oem_code: selectedMasterPart.oem_code,
        evidence_url: evidenceUrl.trim() || undefined,
      });
      setPrecheckResult(res);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo consultar la verificación técnica.');
    } finally {
      setPrecheckLoading(false);
    }
  };

  const handleOfferSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!editingOffer && !originalityDeclared) {
      setErrorMsg('Debes marcar la declaración obligatoria de originalidad OEM antes de publicar.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingOffer) {
        const updated = await workshopAndAdminController.saveWorkshopOffer(editingOffer.id, {
          price_usd: Number(priceUsd),
          stock_qty: Number(stockQty),
          availability_type: availabilityType,
          delivery_days: Number(deliveryDays),
          warranty_days: Number(warrantyDays),
        });
        setSuccessMsg(
          updated?.moderation_status === 'pendiente_aprobacion'
            ? 'Oferta actualizada y enviada a revisión por ajuste de tarifa o subsanación.'
            : 'Precio, inventario y plazos de tu oferta actualizados correctamente.'
        );
      } else {
        await workshopAndAdminController.saveWorkshopOffer(null, {
          oem_part_id: Number(oemPartId),
          price_usd: Number(priceUsd),
          stock_qty: Number(stockQty),
          availability_type: availabilityType,
          delivery_days: Number(deliveryDays),
          warranty_days: Number(warrantyDays),
          evidence_url: evidenceUrl.trim() || undefined,
        });
        setSuccessMsg('Repuesto enviado a verificación editorial antes de salir en el catálogo.');
        setActiveTab('pendiente_aprobacion');
        setPage(1);
      }

      setOriginalityDeclared(false);
      setEvidenceUrl('');
      setPrecheckResult(null);
      setOfferModalOpen(false);
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo guardar la oferta OEM.');
    } finally {
      setSubmitting(false);
    }
  };

  const tabList = [
    { id: 'aprobado_produccion', label: 'Activos en Catálogo', count: byStatus.aprobado_produccion.length },
    { id: 'pendiente_aprobacion', label: 'En Revisión', count: byStatus.pendiente_aprobacion.length },
    { id: 'observado', label: 'Requieren Ajuste', count: byStatus.observado.length },
  ];

  const normalizedSearch = inventorySearch.trim().toLowerCase();
  const currentItems = (byStatus[activeTab] || []).filter((item) => {
    if (!normalizedSearch) return true;
    const part = item.oemPart || {};
    return (
      String(part.oem_code || '').toLowerCase().includes(normalizedSearch) ||
      String(part.name || '').toLowerCase().includes(normalizedSearch) ||
      String(part.motorcycle?.model || '').toLowerCase().includes(normalizedSearch)
    );
  });
  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(currentItems, page, 6);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Package className="h-3.5 w-3.5" />
                Inventario OEM del Taller
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF]/60 px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9]">
                <ShieldCheck className="h-3 w-3" />
                {masterTotal.toLocaleString('es-CR')} piezas maestras disponibles para ofertar
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Publicación, Stock y Tarifas OEM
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
              onClick={openNewOfferModal}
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

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
            <input
              type="text"
              value={inventorySearch}
              onChange={(e) => {
                setInventorySearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrar mi inventario..."
              className="ios-input py-1.5 pl-8 text-xs"
            />
          </div>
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

      {/* Grid de Inventario con Scroll Interno */}
      <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
        {loading ? (
          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((s) => (
              <div key={s} className="ios-card animate-pulse p-5" />
            ))}
          </div>
        ) : currentItems.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-8 text-center text-xs text-[#52525B]">
            No tienes publicaciones en la pestaña "{tabList.find((t) => t.id === activeTab)?.label}".
          </div>
        ) : (
          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
            {pageItems.map((item) => {
              const part = item.oemPart || {};
              return (
                <article
                  key={item.id}
                  className="ios-card flex flex-col justify-between gap-3 p-4 overflow-hidden"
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
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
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
                            {getFriendlyModerationStatus(item.moderation_status)}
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

                    <button
                      type="button"
                      onClick={() => openEditOfferModal(item)}
                      className="ios-btn-secondary shrink-0 px-2.5 py-1 text-[11px]"
                    >
                      <Pencil className="h-3 w-3 text-[#6D28D9]" />
                      Editar
                    </button>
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
                        <div className="truncate text-[10px] text-[#52525B]">
                          {getFriendlyAvailability(item.availability_type)}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#52525B]">Plazos</span>
                        <div className="font-bold text-[#09090B]">{item.delivery_days}d envío</div>
                        <div className="text-[10px] text-[#52525B]">{item.warranty_days}d gar.</div>
                      </div>
                    </div>

                    {item.moderation_notes && (
                      <div className="truncate rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                        <strong>Observación:</strong> {item.moderation_notes}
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

      {/* Modal Apple: Publicar o Editar Oferta OEM */}
      <IosModal
        open={offerModalOpen}
        onClose={() => setOfferModalOpen(false)}
        title={editingOffer ? 'Actualizar Tarifa y Disponibilidad' : 'Publicar Nuevo Repuesto OEM'}
        subtitle={
          editingOffer
            ? `${editingOffer.oemPart?.oem_code || ''} · ${editingOffer.oemPart?.name || ''}`
            : `Busca entre ${masterTotal.toLocaleString('es-CR')} códigos OEM de fábrica y certifica tu oferta`
        }
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleOfferSubmit} className="space-y-4">
          {!editingOffer && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181B]">
                  Buscar en Catálogo Maestro OEM ({masterTotal.toLocaleString('es-CR')} referencias)
                </span>
                <button
                  type="button"
                  onClick={handleRunPrecheck}
                  disabled={precheckLoading || !selectedMasterPart}
                  className="ios-btn-secondary py-1 px-3 text-xs"
                >
                  {precheckLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                  ) : (
                    <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
                  )}
                  Validar código y precio ref.
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Escribe código OEM, sistema (ej. O-ring, retén, pistón) o modelo (YZ450F, CRF450R)..."
                  className="ios-input bg-white py-1.5 pl-8 text-xs"
                />
                {searchingCatalog && (
                  <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6D28D9]" />
                )}
              </div>
            </div>
          )}

          {precheckResult && (
            <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/40 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Validación Técnica Preliminar
              </div>
              <p className="text-[#18181B]">{precheckResult.summary}</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-12">
            {!editingOffer && (
              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Repuesto OEM Seleccionado ({masterParts.length} coincidencias)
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
            )}

            <div className={editingOffer ? 'sm:col-span-6' : 'sm:col-span-3'}>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Disponibilidad
              </label>
              <select
                value={availabilityType}
                onChange={(e) => setAvailabilityType(e.target.value)}
                className="ios-input text-xs"
              >
                <option value="inmediato_cr">Stock Inmediato CR</option>
                <option value="pedido_local">Pedido Local CR</option>
                <option value="importacion">Importación Bajo Pedido</option>
              </select>
            </div>

            <div className={editingOffer ? 'sm:col-span-6' : 'sm:col-span-3'}>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Precio USD {selectedMasterPart?.reference_usd ? `(Ref: $${Number(selectedMasterPart.reference_usd).toFixed(2)})` : ''}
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

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">Stock Disponible</label>
              <input
                type="number"
                min="0"
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">Entrega (días)</label>
              <input
                type="number"
                min="0"
                required
                value={deliveryDays}
                onChange={(e) => setDeliveryDays(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">Garantía (días)</label>
              <input
                type="number"
                min="0"
                required
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            {!editingOffer && (
              <div className="sm:col-span-12">
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Evidencia / Factura OEM (opcional)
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
            )}
          </div>

          {!editingOffer && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs text-[#18181B]">
              <input
                type="checkbox"
                checked={originalityDeclared}
                onChange={(e) => setOriginalityDeclared(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9]"
              />
              <span>
                <strong>Declaración obligatoria de originalidad:</strong> Certifico que el repuesto ofertado es 100% original OEM de fábrica.
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOfferModalOpen(false)}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button type="submit" disabled={submitting} className="ios-btn-primary py-2 px-5 text-xs">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {submitting
                ? 'Guardando...'
                : editingOffer
                  ? 'Guardar Cambios de Oferta'
                  : 'Publicar Repuesto OEM'}
            </button>
          </div>
        </form>
      </IosModal>
    </div>
  );
}

export default WorkshopInventoryPage;
