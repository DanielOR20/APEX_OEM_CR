import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Wrench,
  Youtube,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
  RENDER_MODES,
} from '../../components/OemAssemblyViewer3D';
import { PartImage } from '../../components/PartImage';
import { YouTubeTutorialsModal } from '../../components/YouTubeTutorialsModal';
import { extractApiError, httpClient } from '../../api/httpClient';

const CANONICAL_MOTO_SPECS = [
  {
    slug: 'yamaha-yz450f',
    brand: 'Yamaha',
    model: 'YZ450F',
    year: 2024,
    engine_cc: 449,
    category: 'Motocross 4T',
    subtitle: '4T DOHC · Culata Invertida',
    hasInteractive3D: true,
    matchVehicle: (v) =>
      String(v?.brand || '').toLowerCase().includes('yamaha') &&
      String(v?.model || '').toLowerCase().includes('yz450'),
    fallbackMatch: (v) => String(v?.brand || '').toLowerCase().includes('yamaha'),
  },
  {
    slug: 'honda-crf450r',
    brand: 'Honda',
    model: 'CRF450R',
    year: 2024,
    engine_cc: 449,
    category: 'Motocross 4T',
    subtitle: '4T Unicam HRC · Chasis Aluminio',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('honda'),
  },
  {
    slug: 'ktm-300-exc',
    brand: 'KTM',
    model: '300 EXC TPI',
    year: 2024,
    engine_cc: 293,
    category: 'Enduro 2T',
    subtitle: '2T Inyección Electrónica · WP XPLOR',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('ktm'),
  },
  {
    slug: 'kawasaki-kx250',
    brand: 'Kawasaki',
    model: 'KX250',
    year: 2024,
    engine_cc: 249,
    category: 'Motocross 4T',
    subtitle: '4T Dual-Injector · Embrague Hidráulico',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('kawasaki'),
  },
  {
    slug: 'husqvarna-fe350',
    brand: 'Husqvarna',
    model: 'FE 350',
    year: 2024,
    engine_cc: 349,
    category: 'Enduro 4T',
    subtitle: '4T Enduro Pro · Subchasis Compuesto',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('husqvarna'),
  },
  {
    slug: 'gasgas-ec300',
    brand: 'GasGas',
    model: 'EC 300',
    year: 2024,
    engine_cc: 293,
    category: 'Enduro 2T',
    subtitle: '2T Enduro · Chasis Acero Cromoly',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('gasgas'),
  },
];

const SYSTEM_GROUP_ORDER = [
  'Motor y Cilindro',
  'Admisión y Escape',
  'Suspensión y Dirección',
  'Frenos y Ruedas',
  'Chasis, Carrocería y Asiento',
];

function inferSystemGroup(rawSystemName = '', rawPartName = '') {
  const sys = String(rawSystemName || '').toLowerCase();
  const name = String(rawPartName || '').toLowerCase();
  const txt = `${sys} ${name}`;

  if (/horquilla|tija|manillar|amortiguador|monoshock|basculante|bieleta|suspensi|direcci/.test(txt)) {
    return 'Suspensión y Dirección';
  }
  if (/freno|disco|pastilla|pinza|caliper|cáliper|rueda|aro|llanta|buj|radio|neum/.test(txt)) {
    return 'Frenos y Ruedas';
  }
  if (/escape|silenciador|colector|mofle|admisi|inyector|filtro de aire|combustible|radiador|refrigeraci/.test(txt)) {
    return 'Admisión y Escape';
  }
  if (/chasis|bastidor|subchasis|tanque|asiento|plástic|guardabarro|carenado|estribera|eléctrico|estator|ecu|bujía/.test(txt)) {
    return 'Chasis, Carrocería y Asiento';
  }
  return 'Motor y Cilindro';
}

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function Buyer3DStudioPage() {
  const [vehicles, setVehicles] = useState([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);

  // Vista 1 por defecto: null = Cuadrícula visual de las 6 motos
  // Vista 2 activa: slug o id de moto seleccionada = Estudio 3D pantalla completa
  const [selectedMotoSlug, setSelectedMotoSlug] = useState(null);

  const [vehicleParts, setVehicleParts] = useState([]);
  const [loadingParts, setLoadingParts] = useState(false);

  const [glbNodes, setGlbNodes] = useState([]);
  const [selectedNodeMeta, setSelectedNodeMeta] = useState(null);
  const [selectedCatalogPartId, setSelectedCatalogPartId] = useState(null);
  const [expandedSystems, setExpandedSystems] = useState(() => new Set(SYSTEM_GROUP_ORDER));
  const [treeSearch, setTreeSearch] = useState('');

  const [renderMode, setRenderMode] = useState('studio');
  const [resetSignal, setResetSignal] = useState(0);

  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [assistantResult, setAssistantResult] = useState(null);
  const [tutorialsOpen, setTutorialsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadVehicles() {
      setLoadingVehicles(true);
      try {
        const res = await httpClient.get('/catalog/vehicles', { params: { limit: 50 } });
        const items = Array.isArray(res?.data?.data?.items) ? res.data.data.items : [];
        if (active) setVehicles(items);
      } catch {
        if (active) setVehicles([]);
      } finally {
        if (active) setLoadingVehicles(false);
      }
    }
    loadVehicles();
    return () => {
      active = false;
    };
  }, []);

  // Construye las 6 tarjetas canónicas con su fotografía real .jpg garantizada
  const showcaseBikes = useMemo(() => {
    return CANONICAL_MOTO_SPECS.map((spec) => {
      const matched =
        vehicles.find(spec.matchVehicle) ||
        (spec.fallbackMatch ? vehicles.find(spec.fallbackMatch) : null);

      const resolvedSlug = spec.slug;
      const dbImage = matched?.image_url ? String(matched.image_url).trim() : '';
      const photoSrc = dbImage.endsWith('.jpg') || dbImage.endsWith('.png')
        ? dbImage
        : `/images/motos/${resolvedSlug}.jpg`;

      return {
        ...spec,
        id: matched?.id ?? null,
        brand: matched?.brand || spec.brand,
        model: matched?.model || spec.model,
        year: matched?.year || spec.year,
        engine_cc: matched?.engine_cc || spec.engine_cc,
        category: matched?.category || spec.category,
        model3d_asset: matched?.model3d_asset || null,
        photoSrc,
      };
    });
  }, [vehicles]);

  const activeBike = useMemo(
    () => showcaseBikes.find((b) => b.slug === selectedMotoSlug) || null,
    [showcaseBikes, selectedMotoSlug]
  );

  // Carga los repuestos reales de la moto activa al entrar en Vista 2
  useEffect(() => {
    if (!activeBike) return;
    let active = true;

    async function loadBikeParts() {
      setLoadingParts(true);
      try {
        const params = activeBike.id
          ? { motorcycle_id: activeBike.id, limit: 100 }
          : { brand: activeBike.brand, limit: 100 };
        const res = await httpClient.get('/catalog/parts', { params });
        const items = Array.isArray(res?.data?.data?.items) ? res.data.data.items : [];
        if (active) {
          setVehicleParts(items);
          if (!activeBike.hasInteractive3D && items.length > 0) {
            setSelectedCatalogPartId(items[0].id);
          }
        }
      } catch {
        if (active) setVehicleParts([]);
      } finally {
        if (active) setLoadingParts(false);
      }
    }

    loadBikeParts();
    return () => {
      active = false;
    };
  }, [activeBike]);

  const handleSelectBike = (bike) => {
    setSelectedMotoSlug(bike.slug);
    setTreeSearch('');
    setSelectedNodeMeta(null);
    setSelectedCatalogPartId(null);
    setGlbNodes([]);
    setAssistantResult(null);
    setAssistantError('');
    setRenderMode('studio');
    setResetSignal(0);
    setExpandedSystems(new Set(SYSTEM_GROUP_ORDER));
  };

  const handleBackToCatalog = () => {
    setSelectedMotoSlug(null);
    setSelectedNodeMeta(null);
    setSelectedCatalogPartId(null);
    setGlbNodes([]);
    setAssistantResult(null);
    setAssistantError('');
  };

  // Lista unificada del árbol izquierdo (subconjuntos 3D reales para YZ450F o catálogo OEM por sistema para las demás)
  const treeItems = useMemo(() => {
    if (activeBike?.hasInteractive3D && glbNodes.length > 0) {
      return glbNodes.map((node) => ({
        key: node.id,
        name: node.name,
        oemCode: node.oemCode,
        systemGroup: inferSystemGroup(node.systemName, node.name),
        systemName: node.systemName,
        material: node.material,
        torqueNm: node.torqueNm,
        functionDesc: node.functionDesc,
        is3DNode: true,
        rawNode: node,
      }));
    }

    return vehicleParts.slice(0, 60).map((part) => ({
      key: `part-${part.id}`,
      partId: part.id,
      name: part.name,
      oemCode: part.oem_code,
      systemGroup: inferSystemGroup(part.system_name, part.name),
      systemName: part.system_name || 'Sistema OEM',
      material: part.verification_level === 'verificado' ? 'Especificación OEM Oficial' : 'Estándar de Referencia OEM',
      torqueNm: 'Según manual de taller fabricante',
      functionDesc:
        part.description ||
        `Repuesto OEM original compatible con ${activeBike?.brand || ''} ${activeBike?.model || ''}.`,
      referenceUsd: part.reference_usd,
      imageUrl: part.image_url,
      is3DNode: false,
      rawPart: part,
    }));
  }, [activeBike, glbNodes, vehicleParts]);

  const groupedTree = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    const groups = new Map();
    for (const label of SYSTEM_GROUP_ORDER) {
      groups.set(label, []);
    }

    for (const item of treeItems) {
      const hay = `${item.name} ${item.oemCode} ${item.systemName}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      const groupName = groups.has(item.systemGroup)
        ? item.systemGroup
        : 'Motor y Cilindro';
      groups.get(groupName).push(item);
    }

    return Array.from(groups.entries()).filter(([, list]) => list.length > 0);
  }, [treeItems, treeSearch]);

  const activeSelection = useMemo(() => {
    if (activeBike?.hasInteractive3D && selectedNodeMeta) {
      return {
        key: selectedNodeMeta.id,
        name: selectedNodeMeta.name,
        oemCode: selectedNodeMeta.oemCode,
        systemName: selectedNodeMeta.systemName,
        material: selectedNodeMeta.material,
        torqueNm: selectedNodeMeta.torqueNm,
        functionDesc: selectedNodeMeta.functionDesc,
      };
    }

    const fromCatalog =
      treeItems.find((t) => t.partId && t.partId === selectedCatalogPartId) ||
      treeItems[0] ||
      null;

    return fromCatalog;
  }, [activeBike, selectedNodeMeta, treeItems, selectedCatalogPartId]);

  const matchedDbPart = useMemo(() => {
    if (!activeSelection) return null;
    if (selectedCatalogPartId) {
      const direct = vehicleParts.find((p) => p.id === selectedCatalogPartId);
      if (direct) return direct;
    }

    const codeTarget = String(activeSelection.oemCode || '').toLowerCase();
    const sysTarget = String(activeSelection.systemName || '')
      .split(' ')[0]
      .toLowerCase();

    return (
      vehicleParts.find(
        (p) => codeTarget && String(p.oem_code || '').toLowerCase() === codeTarget
      ) ||
      vehicleParts.find(
        (p) => sysTarget && String(p.system_name || '').toLowerCase().includes(sysTarget)
      ) ||
      vehicleParts[0] ||
      null
    );
  }, [activeSelection, selectedCatalogPartId, vehicleParts]);

  const handleToggleSystem = (systemLabel) => {
    setExpandedSystems((prev) => {
      const next = new Set(prev);
      if (next.has(systemLabel)) next.delete(systemLabel);
      else next.add(systemLabel);
      return next;
    });
  };

  const handleSelectTreeItem = (item) => {
    if (item.is3DNode && item.rawNode) {
      setSelectedNodeMeta(item.rawNode);
      setSelectedCatalogPartId(null);
    } else {
      setSelectedCatalogPartId(item.partId || null);
      setSelectedNodeMeta(null);
    }
    setAssistantError('');
  };

  const handleConsultCompatibility = async () => {
    if (!activeBike || !activeSelection) return;
    setAssistantLoading(true);
    setAssistantError('');
    try {
      const { data } = await httpClient.post('/ai/agents/3/execute', {
        mesh_node_id: activeSelection.key || 'engine_block',
        part_id: matchedDbPart?.id || undefined,
        oem_code: matchedDbPart?.oem_code || activeSelection.oemCode,
        system_name: matchedDbPart?.system_name || activeSelection.systemName,
      });
      setAssistantResult(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setAssistantError(
        apiErr.message || 'No se pudo consultar la compatibilidad técnica en este momento.'
      );
    } finally {
      setAssistantLoading(false);
    }
  };

  // =========================================================================
  // VISTA 1: Catálogo Visual Exclusivo de las 6 Motocicletas (sin visor 3D abajo)
  // =========================================================================
  if (!activeBike) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden py-1">
        <div className="ios-card flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#09090B]">
              Estudio 3D y Despiece Técnico OEM
            </h1>
            <p className="text-xs text-[#52525B]">
              Selecciona una motocicleta para explorar su despiece, códigos OEM y compatibilidad de repuestos.
            </p>
          </div>
          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] font-semibold text-[#6D28D9]">
            {loadingVehicles ? 'Cargando modelos...' : '6 modelos disponibles'}
          </span>
        </div>

        <div className="grid flex-1 min-h-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2">
          {showcaseBikes.map((bike) => (
            <div
              key={bike.slug}
              role="button"
              tabIndex={0}
              onClick={() => handleSelectBike(bike)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSelectBike(bike);
                }
              }}
              className="group flex h-full min-h-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-sm transition-all hover:border-[#6D28D9]/55 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
            >
              <div className="relative h-32 xl:h-36 w-full shrink-0 overflow-hidden bg-[#F5F5F7]">
                <PartImage
                  src={bike.photoSrc}
                  isMotorcycle
                  brand={bike.brand}
                  model={bike.model}
                  alt={`${bike.brand} ${bike.model}`}
                  className="h-full w-full"
                />
                <span
                  className={`pointer-events-none absolute right-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xs backdrop-blur-md ${
                    bike.hasInteractive3D
                      ? 'bg-[#6D28D9] text-white'
                      : 'border border-[#E5E7EB] bg-white/90 text-[#18181B]'
                  }`}
                >
                  {bike.hasInteractive3D ? 'Estudio 3D Interactivo' : 'Catálogo OEM Visual'}
                </span>
              </div>

              <div className="flex flex-1 min-h-0 flex-col justify-between p-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate text-sm sm:text-base font-bold text-[#09090B]">
                      {bike.brand} {bike.model}
                    </h2>
                    <span className="shrink-0 font-mono-tech text-[11px] font-semibold text-[#52525B]">
                      {bike.year}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                    {bike.engine_cc} cc · {bike.category} · {bike.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectBike(bike);
                  }}
                  className={`mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    bike.hasInteractive3D
                      ? 'bg-[#6D28D9] text-white hover:bg-[#5B21B6]'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#09090B] group-hover:border-[#6D28D9]/40 group-hover:bg-[#F3E8FF] group-hover:text-[#6D28D9]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  Ver Moto y Piezas en 3D
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VISTA 2: Estudio 3D a Pantalla Completa (La cuadrícula se oculta al 100%)
  // =========================================================================
  const nonGlbStageBackdrop =
    renderMode === 'hologram'
      ? 'bg-gradient-to-b from-[#FAF7FF] to-[#EDE9FE]'
      : renderMode === 'blueprint'
      ? 'bg-[#EFF6FF]'
      : renderMode === 'xray'
      ? 'bg-gradient-to-b from-[#F4F4F5] to-[#E4E4E7]'
      : 'bg-gradient-to-b from-[#F5F5F7] to-[#E5E7EB]';

  const nonGlbPhotoFilter =
    renderMode === 'hologram'
      ? 'ring-2 ring-[#6D28D9]/50 saturate-125'
      : renderMode === 'blueprint'
      ? 'sepia hue-rotate-180 saturate-150 contrast-110'
      : renderMode === 'xray'
      ? 'grayscale contrast-125 invert-[0.06]'
      : '';

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-hidden py-1">
      {/* Barra superior compacta (h-12): Botón regresar + Moto activa + 4 Modos + Reset */}
      <div className="ios-card flex h-12 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={handleBackToCatalog}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#09090B] transition hover:border-[#6D28D9]/45 hover:bg-[#F3E8FF] hover:text-[#6D28D9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Cambiar Moto
          </button>

          <div className="hidden h-5 w-px bg-[#E5E7EB] sm:block" />

          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-xs sm:text-sm font-bold text-[#09090B]">
              {activeBike.brand} {activeBike.model} ({activeBike.year})
            </h1>
            <span className="hidden md:inline-flex shrink-0 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9]">
              {activeBike.hasInteractive3D ? 'Estudio 3D Activo' : 'Vista Técnica OEM'}
            </span>
          </div>
        </div>

        {/* 4 Modos de Visualización + Reset */}
        <div className="flex shrink-0 items-center gap-1">
          {RENDER_MODES.map((mode) => {
            const Icon = mode.icon || Eye;
            const active = renderMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setRenderMode(mode.id)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#6D28D9] text-white shadow-xs'
                    : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{mode.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setRenderMode('studio');
              setResetSignal((s) => s + 1);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#18181B] transition hover:bg-[#F5F5F7]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Área principal 3 columnas a altura completa sin scroll global */}
      <div className="grid flex-1 min-h-0 gap-2.5 lg:grid-cols-12">
        {/* Columna Izquierda: Árbol de Piezas OEM */}
        <div className="ios-card flex min-h-0 flex-col overflow-hidden p-3 lg:col-span-3">
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[#6D28D9]" />
              <h2 className="text-xs font-bold text-[#09090B]">Piezas del Ensamblaje</h2>
            </div>
            <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
              {treeItems.length}
            </span>
          </div>

          <div className="relative mb-2 shrink-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={treeSearch}
              onChange={(e) => setTreeSearch(e.target.value)}
              placeholder="Buscar pieza o código OEM..."
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] py-1.5 pl-8 pr-2.5 text-xs text-[#09090B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
            {loadingParts && treeItems.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-xs text-[#52525B]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#6D28D9]" />
                Cargando piezas OEM...
              </div>
            ) : groupedTree.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#52525B]">
                No se encontraron piezas con ese filtro.
              </p>
            ) : (
              groupedTree.map(([systemLabel, items]) => {
                const isOpen = expandedSystems.has(systemLabel) || Boolean(treeSearch.trim());
                return (
                  <div
                    key={systemLabel}
                    className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSystem(systemLabel)}
                      className="flex w-full items-center justify-between gap-2 bg-[#F5F5F7]/75 px-2.5 py-2 text-left text-[11px] font-bold text-[#09090B] hover:bg-[#F3E8FF]/60"
                    >
                      <span className="truncate">{systemLabel}</span>
                      <span className="flex shrink-0 items-center gap-1 text-[#52525B]">
                        <span className="font-mono-tech text-[10px]">{items.length}</span>
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-[#F4F4F5]">
                        {items.map((item) => {
                          const isSelected = activeSelection?.key === item.key;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => handleSelectTreeItem(item)}
                              className={`flex w-full flex-col gap-0.5 px-2.5 py-2 text-left transition ${
                                isSelected
                                  ? 'bg-[#F3E8FF] text-[#6D28D9]'
                                  : 'bg-[#FFFFFF] text-[#18181B] hover:bg-[#F5F5F7]'
                              }`}
                            >
                              <span className="truncate text-[11px] font-semibold leading-tight">
                                {item.name}
                              </span>
                              <span className="truncate font-mono-tech text-[10px] text-[#52525B]">
                                {item.oemCode}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Columna Centro: Visor 3D Interactivo (Yamaha YZ450F) o Vitrina Técnica Visual */}
        <div className="flex min-h-0 flex-col lg:col-span-6">
          {activeBike.hasInteractive3D ? (
            <OemAssemblyViewer3D
              title={`${activeBike.brand} ${activeBike.model}`}
              model3DAsset={activeBike.model3d_asset || null}
              candidateGlbUrls={DEFAULT_STAR_GLB_CANDIDATES}
              selectedMeshNodeId={
                activeSelection?.key && !String(activeSelection.key).startsWith('part-')
                  ? activeSelection.key
                  : null
              }
              selectedPart={matchedDbPart}
              hideHeaderBar
              hideSideInspector
              renderModeProp={renderMode}
              onRenderModeChange={setRenderMode}
              resetSignal={resetSignal}
              onMeshesLoaded={(nodes) => {
                setGlbNodes(nodes);
                if (nodes.length > 0 && !selectedNodeMeta) {
                  setSelectedNodeMeta(nodes[0]);
                }
              }}
              onSelectNode={(nodeMeta) => {
                setSelectedNodeMeta(nodeMeta);
                setSelectedCatalogPartId(null);
                setAssistantError('');
              }}
              viewportHeightClass="flex-1 min-h-0"
              className="h-full"
            />
          ) : (
            <div className="ios-card-lg flex h-full min-h-0 flex-col overflow-hidden">
              <div
                className={`relative flex flex-1 min-h-0 flex-col items-center justify-center p-5 transition-colors ${nonGlbStageBackdrop}`}
              >
                <span className="pointer-events-none absolute left-3.5 top-3.5 rounded-xl border border-[#E5E7EB] bg-white/95 px-3 py-1 font-mono-tech text-[11px] font-bold text-[#6D28D9] shadow-xs backdrop-blur-md">
                  Vista de Estudio · {activeBike.brand} {activeBike.model}
                </span>

                <div
                  className={`aspect-[16/10] w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-lg transition-all ${nonGlbPhotoFilter}`}
                >
                  <PartImage
                    src={activeBike.photoSrc}
                    isMotorcycle
                    brand={activeBike.brand}
                    model={activeBike.model}
                    alt={`${activeBike.brand} ${activeBike.model}`}
                    className="h-full w-full border-0"
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#52525B]">
                  <span className="rounded-full border border-[#E5E7EB] bg-white/90 px-3 py-1 font-medium text-[#09090B]">
                    {activeBike.engine_cc} cc · {activeBike.category}
                  </span>
                  <span className="rounded-full border border-[#E5E7EB] bg-white/90 px-3 py-1 font-medium">
                    {activeBike.subtitle}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5">
                <p className="text-xs text-[#52525B]">
                  Explora las piezas de la columna izquierda o abre el modelo 3D completo de Yamaha YZ450F.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const yamahaBike = showcaseBikes.find((b) => b.hasInteractive3D);
                    if (yamahaBike) handleSelectBike(yamahaBike);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5B21B6]"
                >
                  <Box className="h-3.5 w-3.5" />
                  Ver Yamaha YZ450F en 3D
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Columna Derecha: Inspector Técnico OEM */}
        <div className="ios-card flex min-h-0 flex-col overflow-hidden p-3.5 lg:col-span-3">
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
            <div className="flex items-center gap-1.5">
              <Wrench className="h-4 w-4 text-[#6D28D9]" />
              <h2 className="text-xs font-bold text-[#09090B]">Inspector Técnico OEM</h2>
            </div>
            <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
              Oficial
            </span>
          </div>

          <div className="flex-1 min-h-0 space-y-3 overflow-y-auto pr-1">
            {activeSelection ? (
              <>
                <div className="h-28 w-full overflow-hidden rounded-xl border border-[#E5E7EB]">
                  <PartImage
                    src={matchedDbPart?.image_url || activeSelection.imageUrl || ''}
                    brand={activeBike.brand}
                    model={activeBike.model}
                    systemName={activeSelection.systemName}
                    partName={activeSelection.name}
                    alt={activeSelection.name}
                    className="h-full w-full border-0"
                  />
                </div>

                <div>
                  <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                    {matchedDbPart?.oem_code || activeSelection.oemCode}
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold leading-snug text-[#09090B]">
                    {activeSelection.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                    {activeSelection.functionDesc}
                  </p>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#52525B]">Sistema:</span>
                    <span className="truncate font-semibold text-[#09090B]">
                      {activeSelection.systemName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#52525B]">Especificación:</span>
                    <span className="truncate font-semibold text-[#09090B]">
                      {activeSelection.material}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#52525B]">Par / Ajuste:</span>
                    <span className="truncate font-semibold text-[#09090B]">
                      {activeSelection.torqueNm}
                    </span>
                  </div>
                  {(matchedDbPart?.reference_usd || activeSelection.referenceUsd) && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-1.5">
                      <span className="text-[#52525B]">Referencia OEM:</span>
                      <span className="font-mono-tech font-bold text-[#6D28D9]">
                        {formatUsd(matchedDbPart?.reference_usd || activeSelection.referenceUsd)}
                      </span>
                    </div>
                  )}
                </div>

                {matchedDbPart?.id ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <Link
                      to={`/comprador/piezas/${matchedDbPart.id}`}
                      className="inline-flex items-center justify-center rounded-xl bg-[#09090B] px-2.5 py-2 text-[11px] font-semibold text-white transition hover:bg-[#27272A]"
                    >
                      Ver Ofertas
                    </Link>
                    <Link
                      to={`/comprador/catalogo?motorcycle_id=${activeBike.id || ''}&q=${encodeURIComponent(
                        matchedDbPart.oem_code || activeSelection.oemCode
                      )}`}
                      className="inline-flex items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-2 text-[11px] font-semibold text-[#09090B] transition hover:border-[#6D28D9]/45"
                    >
                      En Catálogo
                    </Link>
                  </div>
                ) : (
                  <Link
                    to={`/comprador/catalogo?motorcycle_id=${activeBike.id || ''}&q=${encodeURIComponent(
                      activeSelection.oemCode || ''
                    )}`}
                    className="ios-btn-secondary w-full py-2 text-xs"
                  >
                    Buscar en Catálogo OEM
                  </Link>
                )}

                <div className="space-y-2 border-t border-[#E5E7EB] pt-2.5">
                  <button
                    type="button"
                    onClick={handleConsultCompatibility}
                    disabled={assistantLoading}
                    className="ios-btn-primary w-full py-2 text-xs"
                  >
                    {assistantLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Cpu className="h-3.5 w-3.5" />
                    )}
                    {assistantLoading
                      ? 'Verificando compatibilidad...'
                      : 'Consultar Compatibilidad'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setTutorialsOpen(true)}
                    className="ios-btn-secondary w-full py-2 text-xs"
                  >
                    <Youtube className="h-3.5 w-3.5 text-red-600" />
                    Ver Tutoriales de Instalación
                  </button>

                  {assistantError && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-800">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                      <span>{assistantError}</span>
                    </div>
                  )}

                  {assistantResult && (
                    <div className="mt-2 space-y-1.5 rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/50 p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                          <Sparkles className="h-3 w-3" />
                          Asistente Técnico APEX
                        </span>
                        <span className="font-mono-tech text-[10px] text-[#52525B]">
                          {assistantResult.latency_ms ?? 0}ms
                        </span>
                      </div>
                      <p className="leading-relaxed text-[#18181B]">{assistantResult.summary}</p>
                      {Array.isArray(assistantResult.sources_cited) &&
                        assistantResult.sources_cited.length > 0 && (
                          <div className="flex items-center gap-1 text-[10px] text-[#52525B]">
                            <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                            <span className="truncate">
                              Fuentes: {assistantResult.sources_cited.join(' · ')}
                            </span>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-[#52525B]">
                Selecciona una pieza del listado izquierdo o directamente en el visor para ver sus especificaciones OEM.
              </div>
            )}
          </div>
        </div>
      </div>

      <YouTubeTutorialsModal
        open={tutorialsOpen}
        onClose={() => setTutorialsOpen(false)}
        query={`${activeBike.brand} ${activeBike.model} ${activeSelection?.name || ''}`.trim()}
        subtitle={`${activeBike.brand} ${activeBike.model} · ${activeSelection?.name || 'Mantenimiento OEM'}`}
      />
    </div>
  );
}

export default Buyer3DStudioPage;
