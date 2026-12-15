import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Heart,
  Box,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Wrench,
  Filter,
  Sparkles,
  Cpu,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Camera,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { catalogController, ITEMS_PER_PAGE } from '../../controllers/catalogController.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  IosPagination,
  IosSegmentedTabs,
  SmartMotorcycleSelect,
  paginateItems,
  scrollWindowToTop,
} from '../../components/ui/IosUiControls';
import { AdminPartPhotoModal } from '../../components/AdminPartPhotoModal.jsx';
import { PartImage } from '../../components/PartImage';
import { PartVisualIdentifierModal } from '../../components/PartVisualIdentifierModal';

const QUICK_SYSTEM_FILTERS = [
  { id: 'all', label: 'Todos', systemValue: '' },
  { id: 'Motor, Cilindro y Pistón', label: 'Motor y Pistón', systemValue: 'Motor' },
  { id: 'Culata, Válvulas y Distribución', label: 'Culata y Válvulas', systemValue: 'Culata' },
  { id: 'Embrague y Transmisión', label: 'Embrague y Caja', systemValue: 'Embrague' },
  { id: 'Suspensión Delantera', label: 'Suspensión', systemValue: 'Suspensión' },
  { id: 'Sistema de Frenos Delantero y Trasero', label: 'Frenos', systemValue: 'Frenos' },
  { id: 'Sistema Eléctrico, Encendido y Controles', label: 'Eléctrico', systemValue: 'Eléctrico' },
];

const ALL_SYSTEM_OPTIONS = [
  { value: '', label: 'Todos los Sistemas Mecánicos (14)' },
  { value: 'Motor, Cilindro y Pistón', label: '1. Motor, Cilindro y Pistón' },
  { value: 'Culata, Válvulas y Distribución', label: '2. Culata, Válvulas y Distribución' },
  { value: 'Cigüeñal, Biela y Balanceador', label: '3. Cigüeñal, Biela y Balanceador' },
  { value: 'Embrague y Transmisión', label: '4. Embrague y Transmisión' },
  { value: 'Admisión e Inyección', label: '5. Admisión e Inyección' },
  { value: 'Sistema de Lubricación y Bomba de Aceite', label: '6. Lubricación y Bomba de Aceite' },
  { value: 'Sistema de Refrigeración', label: '7. Sistema de Refrigeración' },
  { value: 'Sistema de Escape', label: '8. Sistema de Escape' },
  { value: 'Suspensión Delantera', label: '9. Suspensión Delantera' },
  { value: 'Suspensión Trasera y Basculante', label: '10. Suspensión Trasera y Basculante' },
  { value: 'Sistema de Frenos Delantero y Trasero', label: '11. Frenos Delantero y Trasero' },
  { value: 'Ruedas, Bujes, Radios y Neumáticos', label: '12. Ruedas, Bujes, Radios y Neumáticos' },
  { value: 'Chasis, Subchasis, Plásticos y Asiento', label: '13. Chasis, Subchasis, Plásticos y Asiento' },
  { value: 'Sistema Eléctrico, Encendido y Controles', label: '14. Eléctrico, Encendido y Controles' },
];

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

export function OemCatalogExplorerPage() {
  const { user } = useAuth();
  const isAdminUser = user?.role === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const initialTab =
    tabParam === 'kits'
      ? 'kits'
      : tabParam === 'hardware'
        ? 'hardware'
        : tabParam === 'federated'
          ? 'federated'
          : 'parts';
  const initialMotoId = searchParams.get('motorcycle_id') || '';
  const initialQuery = searchParams.get('q') || '';
  const initialCategory = searchParams.get('category') || '';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [queryText, setQueryText] = useState(initialQuery);
  const [selectedMotoId, setSelectedMotoId] = useState(initialMotoId);
  const [quickBrandFilter, setQuickBrandFilter] = useState('');
  const [quickYearFilter, setQuickYearFilter] = useState('');
  const [selectedSystem, setSelectedSystem] = useState(initialCategory);

  const [garage, setGarage] = useState([]);
  const [catalogVehicles, setCatalogVehicles] = useState([]);
  const [parts, setParts] = useState([]);
  const [totalPartsCount, setTotalPartsCount] = useState(0);
  const [kits, setKits] = useState([]);
  const [hardwareItems, setHardwareItems] = useState([]);
  const [exchangeRate, setExchangeRate] = useState(null);
  const [wishlistPartIds, setWishlistPartIds] = useState(new Set());
  const [savingWishId, setSavingWishId] = useState(null);
  const [requestedHardwareSkus, setRequestedHardwareSkus] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('apex_hardware_cart') || '[]');
      return new Set(Array.isArray(saved) ? saved.map((item) => item.sku) : []);
    } catch {
      return new Set();
    }
  });
  const [addedKitCodes, setAddedKitCodes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('apex_kits_cart') || '[]');
      return new Set(Array.isArray(saved) ? saved.map((item) => item.code || item.id) : []);
    } catch {
      return new Set();
    }
  });
  const [cartCheckoutReady, setCartCheckoutReady] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [partsPage, setPartsPage] = useState(1);
  const [kitsPage, setKitsPage] = useState(1);
  const [hardwarePage, setHardwarePage] = useState(1);
  const [federatedPage, setFederatedPage] = useState(1);
  const [federatedResult, setFederatedResult] = useState(null);
  const [savedExternalIds, setSavedExternalIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('apex_external_wishlist') || '[]');
      return new Set(Array.isArray(saved) ? saved.map((e) => e.federated_id) : []);
    } catch {
      return new Set();
    }
  });
  const [visualIdentifierOpen, setVisualIdentifierOpen] = useState(false);
  const [editingAdminPart, setEditingAdminPart] = useState(null);

  const resolveBikeLabel = (motoId) => {
    if (!motoId) return '';
    const fromCatalog = catalogVehicles.find((v) => String(v.id) === String(motoId));
    if (fromCatalog) return `${fromCatalog.brand} ${fromCatalog.model} ${fromCatalog.year}`.trim();
    const fromGarage = garage.find((g) => String(g.motorcycle_id) === String(motoId));
    if (fromGarage?.motorcycle) {
      return `${fromGarage.motorcycle.brand} ${fromGarage.motorcycle.model} ${fromGarage.motorcycle.year}`.trim();
    }
    return '';
  };

  const fetchGarageVehiclesAndWishlist = async () => {
    const [garageRes, vehiclesRes, wishRes, hardwareRes, kitsRes] = await Promise.allSettled([
      catalogController.listGarageVehicles(),
      catalogController.listCatalogVehicles({ limit: 500 }),
      catalogController.listWishlistEntries(),
      catalogController.listCompatibleHardware(),
      catalogController.listMaintenanceKits({}),
    ]);
    if (garageRes.status === 'fulfilled') {
      setGarage(Array.isArray(garageRes.value) ? garageRes.value : []);
    }
    if (vehiclesRes.status === 'fulfilled') {
      const list = Array.isArray(vehiclesRes.value?.items) ? vehiclesRes.value.items : [];
      setCatalogVehicles(list);
    }
    if (wishRes.status === 'fulfilled') {
      const items = Array.isArray(wishRes.value) ? wishRes.value : [];
      setWishlistPartIds(new Set(items.map((w) => Number(w.oem_part_id))));
    }
    if (hardwareRes.status === 'fulfilled') {
      const hwList = Array.isArray(hardwareRes.value) ? hardwareRes.value : [];
      setHardwareItems(hwList);
    }
    if (kitsRes.status === 'fulfilled') {
      const initialKits = Array.isArray(kitsRes.value) ? kitsRes.value : [];
      setKits(initialKits);
    }
  };

  const fetchCatalog = async ({
    tab = activeTab,
    q = queryText,
    motoId = selectedMotoId,
    brand = quickBrandFilter,
    year = quickYearFilter,
    sys = selectedSystem,
    page = partsPage,
    scrollToTop = false,
  } = {}) => {
    setLoading(true);
    setErrorMsg('');

    try {
      if (tab === 'kits') {
        const params = {};
        if (motoId) params.motorcycle_id = motoId;
        if (brand) params.brand = brand;
        if (year) params.year = year;
        const kitsList = await catalogController.listMaintenanceKits(params);
        setKits(Array.isArray(kitsList) ? kitsList : []);
      } else if (tab === 'hardware') {
        const hwList = await catalogController.listCompatibleHardware();
        setHardwareItems(Array.isArray(hwList) ? hwList : []);
      } else if (tab === 'federated') {
        const bikeLabel = resolveBikeLabel(motoId) || [brand, year].filter(Boolean).join(' ');
        const fedPayload = await catalogController.searchFederatedCatalog({
          q: q.trim(),
          bike: bikeLabel,
          only_mx_enduro: true,
        });
        setFederatedResult(fedPayload);
        if (fedPayload?.exchange_rate) {
          setExchangeRate(fedPayload.exchange_rate);
        }
      } else {
        const params = { limit: ITEMS_PER_PAGE, page };

        if (q.trim()) params.search = q.trim();
        if (motoId) params.motorcycle_id = motoId;
        else if (brand) params.brand = brand;
        if (sys) params.category = sys;

        const payload = await catalogController.searchCatalogParts(params);
        setParts(Array.isArray(payload.items) ? payload.items : []);
        setTotalPartsCount(Number(payload.total ?? payload.items?.length ?? 0));
        setExchangeRate(payload.exchange_rate || null);
      }
    } catch (err) {
      const apiErr = catalogController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible consultar el catálogo OEM.');
    } finally {
      setLoading(false);
      if (scrollToTop) {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => scrollWindowToTop('smooth'));
        } else {
          scrollWindowToTop('smooth');
        }
      }
    }
  };

  useEffect(() => {
    fetchGarageVehiclesAndWishlist();
    fetchCatalog({
      tab: initialTab,
      q: initialQuery,
      motoId: initialMotoId,
      sys: initialCategory,
      page: 1,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPartsPage(1);
    setFederatedPage(1);
    scrollWindowToTop('smooth');
    fetchCatalog({ page: 1, scrollToTop: true });
  };

  const handleTabSwitch = (nextTab) => {
    setActiveTab(nextTab);
    setPartsPage(1);
    setKitsPage(1);
    setHardwarePage(1);
    setFederatedPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextTab === 'kits' || nextTab === 'hardware' || nextTab === 'federated') {
        next.set('tab', nextTab);
      } else {
        next.delete('tab');
      }
      return next;
    });
    scrollWindowToTop('smooth');
    fetchCatalog({ tab: nextTab, page: 1, scrollToTop: true });
  };

  const handleAddHardwareCart = (item) => {
    setToastMsg('');
    try {
      const existing = JSON.parse(localStorage.getItem('apex_hardware_cart') || '[]');
      const list = Array.isArray(existing) ? existing : [];
      const filtered = list.filter((entry) => entry.sku !== item.sku);
      filtered.push({
        id: item.id,
        sku: item.sku,
        name: item.name,
        price_usd: item.price_usd,
        price_crc: item.price_crc,
        added_at: new Date().toISOString(),
      });
      localStorage.setItem('apex_hardware_cart', JSON.stringify(filtered));
      setRequestedHardwareSkus(new Set(filtered.map((entry) => entry.sku)));
      setToastMsg(`"${item.name}" (${item.sku}) agregado a tu selección de hardware compatible.`);
    } catch {
      setToastMsg(`"${item.name}" (${item.sku}) seleccionado para cotización.`);
    }
  };

  const handleSystemSelect = (nextSys) => {
    setSelectedSystem(nextSys);
    setPartsPage(1);
    scrollWindowToTop('smooth');
    fetchCatalog({ tab: 'parts', sys: nextSys, page: 1, scrollToTop: true });
  };

  const handleMotoSelect = (motoId) => {
    setSelectedMotoId(motoId);
    setPartsPage(1);
    setKitsPage(1);
    setFederatedPage(1);
    scrollWindowToTop('smooth');
    fetchCatalog({ motoId, page: 1, scrollToTop: true });
  };

  const handleQuickBrandChange = (nextBrand) => {
    setQuickBrandFilter(nextBrand);
    setSelectedMotoId('');
    setPartsPage(1);
    setKitsPage(1);
    setFederatedPage(1);
    scrollWindowToTop('smooth');
    fetchCatalog({ motoId: '', brand: nextBrand, year: quickYearFilter, page: 1, scrollToTop: true });
  };

  const handleQuickYearChange = (nextYear) => {
    setQuickYearFilter(nextYear);
    setSelectedMotoId('');
    setPartsPage(1);
    setKitsPage(1);
    setFederatedPage(1);
    scrollWindowToTop('smooth');
    fetchCatalog({ motoId: '', brand: quickBrandFilter, year: nextYear, page: 1, scrollToTop: true });
  };

  const handleAddKitToCart = (kit) => {
    setToastMsg('');
    const kitCode = kit.code || `KIT-${kit.id}`;
    const kitItems = Array.isArray(kit.items) ? kit.items : [];
    const primaryItem = kitItems.find((i) => i.part_id) || kitItems[0] || null;
    const totalUsd = Number(kit.total_price_usd ?? kit.total_base_usd ?? 0);
    const totalCrc = Number(kit.total_price_crc ?? kit.local_total_crc ?? 0);

    try {
      const existing = JSON.parse(localStorage.getItem('apex_kits_cart') || '[]');
      const list = Array.isArray(existing) ? existing : [];
      const filtered = list.filter((entry) => (entry.code || entry.id) !== kitCode);
      filtered.push({
        id: kit.id,
        code: kitCode,
        name: kit.name,
        total_price_usd: totalUsd,
        total_price_crc: totalCrc,
        items: kitItems.map((i) => ({
          part_id: i.part_id,
          oem_code: i.oem_code,
          part_name: i.part_name,
          quantity: i.quantity,
          unit_price_usd: i.unit_price_usd,
        })),
        added_at: new Date().toISOString(),
      });
      localStorage.setItem('apex_kits_cart', JSON.stringify(filtered));
      setAddedKitCodes(new Set(filtered.map((entry) => entry.code || entry.id)));

      if (primaryItem?.part_id) {
        const draftPayload = {
          part: {
            id: primaryItem.part_id,
            name: `${kit.name} (${kitItems.length} piezas)`,
            oem_code: kitCode,
            system_name: 'Kit de Mantenimiento OEM',
            motorcycle: kit.motorcycle || null,
          },
          offer: {
            id: primaryItem.offer_id || undefined,
            workshop_id: primaryItem.workshop_id || 1,
            price_usd: totalUsd,
            price_crc: totalCrc,
            availability_type: 'inmediato_cr',
            delivery_days: 1,
            warranty_days: 90,
            workshop: { business_name: kit.workshop_name || 'Taller Autorizado CR' },
          },
          kitItems,
          selectedModality: 'contacto_directo',
          deliveryZone: 'gam',
          weightKg: Math.max(1, kitItems.length * 0.75),
          pricingBreakdown: kit.pricing_comparison || kit.comparative_pricing || null,
          selectedAt: new Date().toISOString(),
        };
        sessionStorage.setItem('apex_checkout_draft', JSON.stringify(draftPayload));
        setCartCheckoutReady(true);
      }
    } catch {
      // Fallback silencioso si storage bloqueado
    }

    setToastMsg(
      `"${kit.name}" (${kitItems.length} piezas OEM) agregado al carrito (${formatUsd(totalUsd)} / ${formatCrc(totalCrc)}).`
    );
  };

  const handleSaveFederatedWishlist = async (item) => {
    if (item.local_part_id) {
      await handleAddWishlist({
        id: item.local_part_id,
        name: item.title,
        oem_code: item.oem_code,
      });
      return;
    }
    try {
      const existing = JSON.parse(localStorage.getItem('apex_external_wishlist') || '[]');
      const list = Array.isArray(existing) ? existing : [];
      const filtered = list.filter((entry) => entry.federated_id !== item.federated_id);
      filtered.push({
        federated_id: item.federated_id,
        title: item.title,
        oem_code: item.oem_code,
        source_label: item.source_label,
        price_usd: item.price_usd,
        price_crc: item.price_crc,
        external_url: item.external_url || null,
        saved_at: new Date().toISOString(),
      });
      localStorage.setItem('apex_external_wishlist', JSON.stringify(filtered));
      setSavedExternalIds((prev) => new Set(prev).add(item.federated_id));
      setToastMsg(`"${item.title}" guardada en Deseos MX/Enduro (${item.source_label}).`);
    } catch {
      setErrorMsg('No se pudo guardar temporalmente en la Lista de Deseos.');
    }
  };

  const handlePartsPageChange = (nextPage) => {
    setPartsPage(nextPage);
    scrollWindowToTop('smooth');
    fetchCatalog({ tab: 'parts', page: nextPage, scrollToTop: true });
  };

  const handleAddWishlist = async (part) => {
    setSavingWishId(part.id);
    setToastMsg('');
    try {
      await catalogController.savePartToWishlist(part.id, {
        notifyLocalStock: true,
      });
      setWishlistPartIds((prev) => new Set(prev).add(Number(part.id)));
      setToastMsg(`"${part.name}" (${part.oem_code}) guardada en tu Lista de Deseos.`);
    } catch (err) {
      const apiErr = catalogController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo guardar en Lista de Deseos.');
    } finally {
      setSavingWishId(null);
    }
  };

  const totalPartsPages = Math.max(1, Math.ceil(totalPartsCount / ITEMS_PER_PAGE));
  const safePartsPage = Math.min(Math.max(partsPage, 1), totalPartsPages);
  const pagedParts = parts;
  const totalPartsItems = totalPartsCount;

  const filteredKits = queryText.trim()
    ? kits.filter((kit) => {
        const needle = queryText.trim().toLowerCase();
        const itemsText = (Array.isArray(kit.items) ? kit.items : [])
          .map((i) => `${i.part_name || ''} ${i.oem_code || ''}`)
          .join(' ');
        const brandsText = (Array.isArray(kit.compatible_brands) ? kit.compatible_brands : []).join(' ');
        return [kit.code, kit.name, kit.description, kit.interval_label, brandsText, itemsText]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(needle));
      })
    : kits;

  const {
    pageItems: pagedKits,
    currentPage: safeKitsPage,
    totalPages: totalKitsPages,
    totalItems: totalKitsItems,
  } = paginateItems(filteredKits, kitsPage, 9);

  const filteredHardware = queryText.trim()
    ? hardwareItems.filter((item) => {
        const needle = queryText.trim().toLowerCase();
        return [item.name, item.category, item.protocol, item.brand, item.sku]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(needle));
      })
    : hardwareItems;

  const {
    pageItems: pagedHardware,
    currentPage: safeHardwarePage,
    totalPages: totalHardwarePages,
    totalItems: totalHardwareItems,
  } = paginateItems(filteredHardware, hardwarePage, 3);

  const federatedItems = Array.isArray(federatedResult?.items) ? federatedResult.items : [];
  const {
    pageItems: pagedFederatedItems,
    currentPage: safeFederatedPage,
    totalPages: totalFederatedPages,
    totalItems: totalFederatedItems,
  } = paginateItems(federatedItems, federatedPage, ITEMS_PER_PAGE);

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Header + Buscador + Filtros Compactos */}
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3 w-3" />
                Explorador Técnico OEM
              </span>
              <h1 className="text-lg font-bold tracking-tight text-[#09090B] sm:text-xl">
                Catálogo de Repuestos y Kits OEM
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVisualIdentifierOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#6D28D9]/30 bg-[#F3E8FF] px-3.5 py-2 text-xs font-semibold text-[#6D28D9] shadow-sm transition hover:bg-[#EDE9FE]"
            >
              <Camera className="h-3.5 w-3.5" />
              Identificar Pieza por Foto
            </button>

            <IosSegmentedTabs
              value={activeTab}
              onChange={handleTabSwitch}
              tabs={[
                { id: 'parts', label: `Repuestos OEM (${totalPartsCount.toLocaleString('es-CR')})` },
                { id: 'kits', label: `Kits Mantenimiento (${kits.length})` },
                { id: 'hardware', label: `Hardware y Horómetros (${hardwareItems.length})` },
                { id: 'federated', label: 'Búsqueda en Bases Externas MX/Enduro' },
              ]}
            />
          </div>
        </div>

        {/* Barra de búsqueda, selector inteligente de moto y selector de los 14 sistemas */}
        <form onSubmit={handleSearchSubmit} className="grid items-end gap-2 lg:grid-cols-12">
          <div className="relative lg:col-span-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Código OEM, pieza o palabra clave..."
              className="ios-input py-2 pl-10 text-xs"
            />
          </div>

          <div className="lg:col-span-5">
            <SmartMotorcycleSelect
              vehicles={catalogVehicles}
              garage={garage}
              value={selectedMotoId}
              onChange={(nextId) => handleMotoSelect(nextId)}
              brandFilter={quickBrandFilter}
              onBrandFilterChange={handleQuickBrandChange}
              yearFilter={quickYearFilter}
              onYearFilterChange={handleQuickYearChange}
              ariaLabel="Filtrar por motocicleta agrupada por marca y año"
              compact
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={selectedSystem}
              onChange={(e) => handleSystemSelect(e.target.value)}
              aria-label="Filtrar por sistema mecánico"
              disabled={activeTab === 'kits' || activeTab === 'federated'}
              className="ios-input py-1.5 text-xs disabled:opacity-50"
            >
              {ALL_SYSTEM_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <button type="submit" className="ios-btn-primary w-full py-2 text-xs">
              <Filter className="h-3.5 w-3.5" />
              Buscar
            </button>
          </div>
        </form>

        {/* Chips rápidos de Sistemas Mecánicos */}
        {activeTab === 'parts' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_SYSTEM_FILTERS.map((sys) => {
              const isSelected =
                sys.systemValue === ''
                  ? selectedSystem === ''
                  : selectedSystem === sys.id || selectedSystem === sys.systemValue;
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => handleSystemSelect(sys.systemValue === '' ? '' : sys.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    isSelected
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                  }`}
                >
                  {sys.label}
                </button>
              );
            })}

            {exchangeRate && (
              <span className="ml-auto font-mono-tech text-[11px] text-[#52525B]">
                BCCR Venta: ₡{Number(exchangeRate.sell_rate).toFixed(2)}
              </span>
            )}
          </div>
        )}

        {activeTab === 'federated' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6D28D9] px-3 py-1 text-[11px] font-bold text-white shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5" />
              Filtro Estricto: Solo Motocross y Enduro
            </span>

            {federatedResult?.filter_stats && (
              <span className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#52525B]">
                {federatedResult.filter_stats.total_accepted ?? federatedItems.length} compatibles ·{' '}
                {federatedResult.filter_stats.rejected_off_domain ?? 0} bloqueados (calle / scooter / auto)
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1.5 lg:ml-auto">
              {(federatedResult?.sources_status || []).map((src) => (
                <span
                  key={src.source_key}
                  title={src.reason || `${src.latency_ms ?? 0} ms`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    src.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  <Globe className="h-2.5 w-2.5" />
                  {src.source_label}
                </span>
              ))}
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{toastMsg}</span>
            </div>
            {cartCheckoutReady && (
              <Link
                to="/comprador/checkout"
                className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#5B21B6]"
              >
                Ir al Checkout
                <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchCatalog({ page: partsPage })}
              disabled={loading}
              className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100/60"
            >
              Reintentar
            </button>
          </div>
        )}
      </section>

      {/* Resultados Paginados */}
      <div className="flex flex-1 flex-col justify-between gap-4">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
            {Array.from({ length: ITEMS_PER_PAGE }, (_, idx) => (
              <div key={idx} className="ios-card flex flex-col overflow-hidden p-0 animate-pulse">
                <div className="h-52 w-full bg-[#F5F5F7]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-4 w-24 rounded bg-[#F5F5F7]" />
                  <div className="h-5 w-3/4 rounded bg-[#F5F5F7]" />
                  <div className="h-4 w-1/2 rounded bg-[#F5F5F7]" />
                </div>
              </div>
            ))}
          </div>
        ) : activeTab === 'kits' ? (
          filteredKits.length === 0 ? (
            <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
              No se encontraron kits de mantenimiento para la marca, año o búsqueda seleccionada.
            </div>
          ) : (
            <>
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-5">
                  {pagedKits.map((kit) => {
                    const kitCode = kit.code || `KIT-${kit.id}`;
                    const itemsList =
                      Array.isArray(kit.items) && kit.items.length > 0
                        ? kit.items
                        : (Array.isArray(kit.included_parts) ? kit.included_parts : []).map((p) => ({
                            part_id: p.id,
                            oem_code: p.oem_code,
                            part_name: p.name,
                            quantity: 1,
                            unit_price_usd: p.unit_price_usd,
                          }));
                    const brandsList = Array.isArray(kit.compatible_brands)
                      ? kit.compatible_brands
                      : kit.motorcycle?.brand
                        ? [kit.motorcycle.brand]
                        : [];
                    const brandsSummary =
                      brandsList.length > 4
                        ? `${brandsList.slice(0, 4).join(' · ')} (+${brandsList.length - 4})`
                        : brandsList.join(' · ');
                    const yearSpan = `${kit.year_from || 1990}–${kit.year_to || 2027}`;
                    const totalUsd = Number(kit.total_price_usd ?? kit.total_base_usd ?? 0);
                    const totalCrc = Number(kit.total_price_crc ?? kit.local_total_crc ?? 0);
                    const individualUsd = Number(kit.individual_total_usd ?? totalUsd);
                    const discountPct = Number(kit.discount_percent || 0);
                    const stockQty = Number(kit.stock_available || 0);
                    const inKitCart = addedKitCodes.has(kitCode);

                    const breakdownSummary = itemsList
                      .map((i) => `${i.quantity}x ${i.part_name} (${i.oem_code})`)
                      .join(', ');
                    const quoteParams = new URLSearchParams();
                    quoteParams.set('new_request', '1');
                    quoteParams.set('part_name', kit.name);
                    quoteParams.set('oem_code', kitCode);
                    if (selectedMotoId || kit.motorcycle_id) {
                      quoteParams.set('motorcycle_id', String(selectedMotoId || kit.motorcycle_id));
                    }
                    quoteParams.set(
                      'description',
                      `Cotización kit (${yearSpan}): ${breakdownSummary}`.slice(0, 350)
                    );

                    return (
                      <article
                        key={kit.id || kitCode}
                        className="ios-card-lg flex h-full flex-col justify-between gap-3 p-4 overflow-hidden"
                      >
                        <div className="space-y-2.5 min-h-0">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                              <Wrench className="h-3 w-3" />
                              Cada {kit.interval_hours || 20} horas
                            </span>
                            <span className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#52525B]">
                              {kitCode}
                            </span>
                          </div>

                          <div>
                            <h2 className="text-sm font-bold leading-snug text-[#09090B] line-clamp-2">
                              {kit.name}
                            </h2>
                            <p className="mt-1 text-[11px] font-medium text-[#6D28D9]">
                              {brandsSummary || 'Motocross / Enduro'} ·{' '}
                              <span className="font-mono-tech">{yearSpan}</span>
                            </p>
                            {kit.description && (
                              <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#52525B]">
                                {kit.description}
                              </p>
                            )}
                          </div>

                          {/* Desglose completo con viñetas */}
                          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                              <span>Incluye {itemsList.length} componentes OEM</span>
                              {discountPct > 0 && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  Ahorras {discountPct}%
                                </span>
                              )}
                            </div>

                            <ul className="max-h-36 apple-scroll space-y-1 pr-1 text-[11px]">
                              {itemsList.map((item, idx) => (
                                <li
                                  key={`${kitCode}-${item.oem_code || idx}`}
                                  className="flex items-start justify-between gap-2 text-[#18181B]"
                                >
                                  <span className="min-w-0 leading-tight">
                                    •{' '}
                                    <strong className="font-mono-tech text-[#09090B]">
                                      {item.quantity}×
                                    </strong>{' '}
                                    {item.part_id ? (
                                      <Link
                                        to={`/comprador/piezas/${item.part_id}`}
                                        className="hover:text-[#6D28D9] hover:underline"
                                      >
                                        {item.part_name}
                                      </Link>
                                    ) : (
                                      <span>{item.part_name}</span>
                                    )}
                                  </span>
                                  <span className="shrink-0 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                                    {item.oem_code}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="space-y-2.5 border-t border-[#E5E7EB] pt-2.5">
                          {/* Precio total USD + CRC y ahorro */}
                          <div className="flex items-baseline justify-between gap-2">
                            <div>
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-mono-tech text-base font-bold text-[#09090B]">
                                  {formatUsd(totalUsd)}
                                </span>
                                {discountPct > 0 && individualUsd > totalUsd && (
                                  <span className="font-mono-tech text-[11px] text-[#71717A] line-through">
                                    {formatUsd(individualUsd)}
                                  </span>
                                )}
                              </div>
                              <p className="font-mono-tech text-[11px] font-semibold text-[#6D28D9]">
                                {formatCrc(totalCrc)} · Tasa BCCR
                              </p>
                            </div>

                            <div className="text-right">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  stockQty > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {stockQty > 0 ? `Stock CR: ${stockQty} disp.` : 'Bajo pedido CR'}
                              </span>
                              {kit.workshop_name && (
                                <p className="mt-0.5 truncate max-w-[140px] text-[10px] text-[#52525B]">
                                  {kit.workshop_name}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleAddKitToCart(kit)}
                              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition ${
                                inKitCart
                                  ? 'border border-[#6D28D9]/35 bg-[#F3E8FF] text-[#6D28D9]'
                                  : 'ios-btn-primary'
                              }`}
                            >
                              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                              {inKitCart ? 'En el Carrito' : 'Agregar Kit al Carrito'}
                            </button>

                            <Link
                              to={`/comprador/solicitudes?${quoteParams.toString()}`}
                              className="ios-btn-secondary shrink-0 px-2.5 py-2 text-[11px]"
                            >
                              Solicitar Cotización
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
              <IosPagination
                currentPage={safeKitsPage}
                totalPages={totalKitsPages}
                totalItems={totalKitsItems}
                itemLabel="kits OEM"
                onPageChange={setKitsPage}
              />
            </>
          )
        ) : activeTab === 'hardware' ? (
          filteredHardware.length === 0 ? (
            <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
              No se encontraron equipos de telemetría ni horómetros compatibles con ese criterio.
            </div>
          ) : (
            <>
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
                  {pagedHardware.map((item) => {
                  const certBadgeClass =
                    item.certification_level === 'Certificado en Laboratorio'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : item.certification_level === 'Protocolo Abierto'
                        ? 'border-purple-200 bg-[#F3E8FF] text-[#6D28D9]'
                        : 'border-amber-200 bg-amber-50 text-amber-800';
                  const inSelection = requestedHardwareSkus.has(item.sku);
                  const supportedOsList = Array.isArray(item.supported_os)
                    ? item.supported_os
                    : [];

                  return (
                    <article
                      key={item.id || item.sku}
                      className="ios-card-lg flex h-auto flex-col justify-between p-4 overflow-hidden"
                    >
                      <div className="space-y-2 min-h-0">
                        <div className="flex items-start justify-between gap-2">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${certBadgeClass}`}>
                            <ShieldCheck className="h-3 w-3 shrink-0" />
                            {item.certification_level}
                          </span>
                          <span className="font-mono-tech text-[10px] text-[#52525B]">
                            {item.sku}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]">
                            <PartImage
                              src={item.image_url}
                              alt={item.name}
                              category={item.category}
                              fit="cover"
                              compact
                              className="h-full w-full border-0"
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#6D28D9]">
                              {item.category}
                            </span>
                            <h2 className="text-sm font-bold leading-snug text-[#09090B] line-clamp-2">
                              {item.name}
                            </h2>
                            <p className="text-[11px] text-[#52525B] truncate">
                              {item.brand}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/85 p-2.5 text-[11px]">
                          <div className="flex items-start gap-1.5">
                            <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                            <div className="min-w-0">
                              <span className="font-semibold text-[#111827]">Protocolo: </span>
                              <span className="text-[#52525B]">{item.protocol}</span>
                            </div>
                          </div>

                          <div className="flex items-start gap-1.5">
                            <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                            <div className="min-w-0">
                              <span className="font-semibold text-[#111827]">SO: </span>
                              <span className="text-[#52525B]">
                                {supportedOsList.length > 0 ? supportedOsList.join(' · ') : 'Multiplataforma'}
                              </span>
                            </div>
                          </div>

                          {item.test_report && (
                            <p className="border-t border-[#E5E7EB] pt-1.5 text-[10px] leading-relaxed text-[#52525B] line-clamp-2">
                              <span className="font-semibold text-[#111827]">Validación técnica: </span>
                              {item.test_report}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 space-y-2 border-t border-[#E5E7EB] pt-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-mono-tech text-sm font-bold text-[#09090B]">
                              {formatUsd(item.price_usd)}
                            </span>
                            <span className="font-mono-tech text-[10px] text-[#52525B]">
                              ({formatCrc(item.price_crc)})
                            </span>
                          </div>
                          <span className="text-[10px] font-medium text-[#52525B]">
                            Garantía 12 meses
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAddHardwareCart(item)}
                            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                              inSelection
                                ? 'border border-[#6D28D9]/30 bg-[#F3E8FF] text-[#6D28D9]'
                                : 'ios-btn-primary'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            {inSelection ? 'Agregado al Carrito' : 'Agregar al Carrito'}
                          </button>

                          <Link
                            to={`/comprador/solicitudes?partName=${encodeURIComponent(item.name)}&oemCode=${encodeURIComponent(item.sku)}`}
                            className="ios-btn-secondary px-2.5 py-1.5 text-[11px]"
                          >
                            Solicitar
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
                </div>
              </div>

              <IosPagination
                currentPage={safeHardwarePage}
                totalPages={totalHardwarePages}
                totalItems={totalHardwareItems}
                itemLabel="equipos compatibles"
                onPageChange={setHardwarePage}
              />
            </>
          )
        ) : activeTab === 'federated' ? (
          federatedItems.length === 0 ? (
            <div className="ios-card flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-base font-bold text-[#09090B]">
                Sin coincidencias Off-Road en fuentes federadas
              </p>
              <p className="mt-1 max-w-lg text-sm text-[#52525B]">
                Todos los resultados de bases locales y APIs externas pasan por nuestro Filtro Estricto de Motocross y Enduro (YZ, YZF, CRF, EXC, SX-F, KX, FE, RR, SEF).
              </p>
            </div>
          ) : (
            <>
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
                  {pagedFederatedItems.map((item) => {
                    const isLocalSaved =
                      item.local_part_id && wishlistPartIds.has(Number(item.local_part_id));
                    const isExtSaved = savedExternalIds.has(item.federated_id);
                    const inWishlist = Boolean(isLocalSaved || isExtSaved);
                    const quoteUrl = `/comprador/solicitudes?new_request=1&partName=${encodeURIComponent(
                      item.title || ''
                    )}&oemCode=${encodeURIComponent(item.oem_code || '')}`;

                    return (
                      <article
                        key={item.federated_id}
                        className="ios-card flex h-full flex-col justify-between overflow-hidden p-0"
                      >
                        <PartImage
                          src={item.image_url}
                          brand={item.brand || 'Motocross'}
                          systemName={item.category}
                          partName={item.title}
                          alt={item.title}
                          fit="cover"
                          className="h-52 w-full shrink-0 overflow-hidden rounded-t-2xl"
                        />

                        <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                                <Globe className="h-2.5 w-2.5" />
                                {item.source_label}
                              </span>
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                {item.mx_enduro_badge || 'MX / Enduro'}
                              </span>
                            </div>

                            <h2 className="line-clamp-2 min-h-[2.25rem] text-sm font-bold leading-snug text-[#09090B]">
                              {item.title}
                            </h2>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#52525B]">
                              {item.oem_code && (
                                <span className="font-mono-tech font-semibold text-[#18181B]">
                                  {item.oem_code}
                                </span>
                              )}
                              <span>· {item.compatible_models || 'Motocross / Enduro'}</span>
                              {item.nhtsa_verified && (
                                <span className="rounded-full bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                                  NHTSA Verificado
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="space-y-2 border-t border-[#E5E7EB] pt-2">
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-mono-tech text-sm font-bold text-[#09090B]">
                                  {item.price_usd > 0 ? formatUsd(item.price_usd) : 'Bajo cotización'}
                                </span>
                                {item.price_crc > 0 && (
                                  <span className="font-mono-tech text-[10px] text-[#52525B]">
                                    ({formatCrc(item.price_crc)})
                                  </span>
                                )}
                              </div>

                              {item.external_url && (
                                <a
                                  href={item.external_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6D28D9] hover:underline"
                                >
                                  Ver fuente
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveFederatedWishlist(item)}
                                disabled={inWishlist || savingWishId === item.local_part_id}
                                className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                  inWishlist
                                    ? 'border-[#6D28D9]/30 bg-[#F3E8FF] text-[#6D28D9]'
                                    : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#6D28D9]/40'
                                }`}
                              >
                                <Heart className={`h-3 w-3 ${inWishlist ? 'fill-[#6D28D9]' : ''}`} />
                                {inWishlist ? 'Guardada' : 'Guardar en Deseos'}
                              </button>

                              <Link
                                to={quoteUrl}
                                className="ios-btn-primary flex-1 whitespace-nowrap py-1.5 text-[11px]"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                Solicitar Cotización
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              <IosPagination
                currentPage={safeFederatedPage}
                totalPages={totalFederatedPages}
                totalItems={totalFederatedItems}
                itemLabel="resultados MX/Enduro"
                onPageChange={setFederatedPage}
              />
            </>
          )
        ) : parts.length === 0 ? (
          <div className="ios-card flex flex-1 flex-col items-center justify-center p-8 text-center">
            <p className="text-base font-bold text-[#09090B]">
              {errorMsg ? 'No se pudo cargar el catálogo OEM' : 'Sin resultados para tu búsqueda'}
            </p>
            <p className="mt-1 text-sm text-[#52525B]">
              {errorMsg
                ? errorMsg
                : 'Ajusta el código OEM, cambia el filtro de motocicleta o vuelve a todos los sistemas.'}
            </p>
            {errorMsg && (
              <button
                type="button"
                onClick={() => fetchCatalog({ page: partsPage })}
                className="ios-btn-primary mt-4 text-xs"
              >
                Reintentar carga
              </button>
            )}
          </div>
        ) : (
          <>
            <div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
                {pagedParts.map((part) => {
                  const inWishlist = wishlistPartIds.has(Number(part.id));
                  return (
                    <article
                      key={part.id}
                      className="ios-card flex h-full flex-col justify-between overflow-hidden p-0"
                    >
                      <PartImage
                        src={part.image_url}
                        brand={part.motorcycle?.brand}
                        systemName={part.system_name}
                        partName={part.name}
                        alt={part.name}
                        fit="cover"
                        className="h-52 w-full shrink-0 overflow-hidden rounded-t-2xl"
                      />

                      <div className="flex flex-1 flex-col justify-between gap-2.5 p-4">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="ios-pill shrink-0 bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                              {part.oem_code}
                            </span>
                            <span
                              title={part.system_name}
                              className="truncate rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-medium text-[#52525B]"
                            >
                              {part.system_name}
                            </span>
                          </div>

                          <h2 className="line-clamp-2 min-h-[2.25rem] text-sm font-bold leading-snug text-[#09090B]">
                            {part.name}
                          </h2>

                          {part.motorcycle && (
                            <p className="truncate text-[11px] font-medium text-[#52525B]">
                              {part.motorcycle.brand} {part.motorcycle.model} ·{' '}
                              <span className="font-mono-tech">{part.motorcycle.year}</span>
                            </p>
                          )}

                          <p className="line-clamp-1 text-[11px] text-[#52525B]">
                            {part.description || 'Repuesto original de fábrica.'}
                          </p>
                        </div>

                        <div className="space-y-2 border-t border-[#E5E7EB] pt-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-mono-tech text-sm font-bold text-[#09090B]">
                                {formatUsd(part.reference_usd)}
                              </span>
                              <span className="font-mono-tech text-[10px] text-[#52525B]">
                                ({formatCrc(part.reference_crc)})
                              </span>
                            </div>

                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                part.approved_offers_count > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-[#F5F5F7] text-[#52525B]'
                              }`}
                            >
                              {part.approved_offers_count > 0
                                ? `${part.approved_offers_count} oferta CR`
                                : 'Importación'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isAdminUser && (
                              <button
                                type="button"
                                onClick={() => setEditingAdminPart(part)}
                                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#6D28D9] transition hover:border-[#6D28D9]"
                              >
                                <Camera className="h-3 w-3" />
                                Cambiar foto
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleAddWishlist(part)}
                              disabled={savingWishId === part.id || inWishlist}
                              className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                inWishlist
                                  ? 'border-[#6D28D9]/30 bg-[#F3E8FF] text-[#6D28D9]'
                                  : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#6D28D9]/40'
                              }`}
                            >
                              <Heart className={`h-3 w-3 ${inWishlist ? 'fill-[#6D28D9]' : ''}`} />
                              {inWishlist ? 'Guardada' : 'Deseos'}
                            </button>

                            <Link
                              to={`/comprador/piezas/${part.id}`}
                              className="ios-btn-primary flex-1 whitespace-nowrap py-1.5 text-[11px]"
                            >
                              <Box className="h-3.5 w-3.5" />
                              Comparar 3D
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <IosPagination
              currentPage={safePartsPage}
              totalPages={totalPartsPages}
              totalItems={totalPartsItems}
              itemLabel="piezas OEM"
              onPageChange={handlePartsPageChange}
            />
          </>
        )}
      </div>

      <PartVisualIdentifierModal
        open={visualIdentifierOpen}
        onClose={() => setVisualIdentifierOpen(false)}
        garage={garage}
        vehicles={catalogVehicles}
        defaultMotorcycleId={selectedMotoId}
      />

      {isAdminUser && (
        <AdminPartPhotoModal
          open={Boolean(editingAdminPart)}
          part={editingAdminPart}
          onClose={() => setEditingAdminPart(null)}
          onSaved={(updated, nextUrl) => {
            const resolvedUrl = updated?.image_url || nextUrl;
            setParts((prev) =>
              prev.map((item) =>
                Number(item.id) === Number(editingAdminPart?.id)
                  ? { ...item, image_url: resolvedUrl }
                  : item
              )
            );
            setToastMsg(`Fotografía OEM actualizada (${resolvedUrl}).`);
            setEditingAdminPart(null);
          }}
        />
      )}
    </div>
  );
}

export default OemCatalogExplorerPage;
