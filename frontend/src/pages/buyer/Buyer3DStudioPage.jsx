import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bike,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderTree,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
  RENDER_MODES,
} from '../../components/OemAssemblyViewer3D';
import { IosModal, IosSegmentedTabs } from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';
import { extractApiError, httpClient } from '../../api/httpClient';

function isYamahaVehicle(vehicle) {
  return String(vehicle?.brand || '').toLowerCase().includes('yamaha');
}

export function Buyer3DStudioPage() {
  const [vehicles, setVehicles] = useState([]);
  const [catalogParts, setCatalogParts] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);
  const [loadingVehicles, setLoadingVehicles] = useState(true);

  const [detectedMeshes, setDetectedMeshes] = useState([]);
  const [selectedNodeMeta, setSelectedNodeMeta] = useState(null);
  const [treeSearch, setTreeSearch] = useState('');
  const [expandedSystems, setExpandedSystems] = useState({});

  // Agente 03 & controles compactos de estudio CAD sin scroll
  const [agent3Loading, setAgent3Loading] = useState(false);
  const [agent3Error, setAgent3Error] = useState('');
  const [agent3Result, setAgent3Result] = useState(null);
  const [renderMode, setRenderMode] = useState('studio');
  const [resetSignal, setResetSignal] = useState(0);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('ficha');

  useEffect(() => {
    if (agent3Result || agent3Error) {
      setInspectorTab('agente');
    }
  }, [agent3Result, agent3Error]);

  useEffect(() => {
    let active = true;
    async function loadStudioData() {
      setLoadingVehicles(true);
      const [vehRes, partsRes] = await Promise.allSettled([
        httpClient.get('/catalog/vehicles', { params: { limit: 50 } }),
        httpClient.get('/catalog/parts', { params: { brand: 'Yamaha', limit: 100 } }),
      ]);

      if (!active) return;

      if (vehRes.status === 'fulfilled') {
        const list = Array.isArray(vehRes.value.data?.data?.items)
          ? vehRes.value.data.data.items
          : [];
        setVehicles(list);
        const starYamaha = list.find(isYamahaVehicle) || list[0] || null;
        if (starYamaha) {
          setSelectedVehicleId(starYamaha.id);
        }
      }

      if (partsRes.status === 'fulfilled') {
        setCatalogParts(
          Array.isArray(partsRes.value.data?.data?.items) ? partsRes.value.data.data.items : []
        );
      }
      setLoadingVehicles(false);
    }
    loadStudioData();
    return () => {
      active = false;
    };
  }, []);

  const starYamahaVehicle = useMemo(
    () => vehicles.find(isYamahaVehicle) || null,
    [vehicles]
  );

  const otherVehicles = useMemo(
    () => vehicles.filter((v) => !isYamahaVehicle(v)),
    [vehicles]
  );

  const selectedOtherVehicle = useMemo(
    () => otherVehicles.find((v) => Number(v.id) === Number(selectedVehicleId)) || null,
    [otherVehicles, selectedVehicleId]
  );

  // Al extraer las mallas reales del .glb, expande por defecto todos los subsistemas detectados
  const handleMeshesLoaded = (list) => {
    setDetectedMeshes(list);
    if (list.length > 0 && !selectedNodeMeta) {
      const preferred =
        list.find((m) => !String(m.ancestorPath || '').includes('Fox_Helmet')) || list[0];
      setSelectedNodeMeta(preferred);
    }
    const nextExpanded = {};
    for (const item of list) {
      nextExpanded[item.systemName] = true;
    }
    setExpandedSystems((prev) => ({ ...nextExpanded, ...prev }));
  };

  // Agrupa sub-mallas del .glb por subsistema aplicando búsqueda instantánea
  const groupedTree = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    const groups = new Map();

    for (const node of detectedMeshes) {
      if (q) {
        const matchName = String(node.name || '').toLowerCase().includes(q);
        const matchId = String(node.id || '').toLowerCase().includes(q);
        const matchMat = String(node.material || '').toLowerCase().includes(q);
        const matchCode = String(node.oemCode || '').toLowerCase().includes(q);
        if (!matchName && !matchId && !matchMat && !matchCode) continue;
      }
      const sys = node.systemName || 'Subconjuntos';
      if (!groups.has(sys)) groups.set(sys, []);
      groups.get(sys).push(node);
    }
    return [...groups.entries()];
  }, [detectedMeshes, treeSearch]);

  // Busca pieza real Yamaha coincidente en MySQL para enlazar al Comparador de Costa Rica
  const matchedCatalogPart = useMemo(() => {
    const yamahaParts = catalogParts.filter((p) =>
      String(p.motorcycle?.brand || '').toLowerCase().includes('yamaha')
    );
    if (yamahaParts.length === 0) return catalogParts[0] || null;

    if (selectedNodeMeta?.systemName) {
      const bySys = yamahaParts.find((p) =>
        String(p.system_name || '')
          .toLowerCase()
          .includes(selectedNodeMeta.systemName.split(' ')[0].toLowerCase())
      );
      if (bySys) return bySys;
    }
    return yamahaParts[0];
  }, [catalogParts, selectedNodeMeta?.systemName]);

  const handleConsultAgent3 = async () => {
    if (!selectedNodeMeta) return;
    setAgent3Loading(true);
    setAgent3Error('');

    try {
      const { data } = await httpClient.post('/ai/agents/3/execute', {
        mesh_node_id: selectedNodeMeta.mesh_node_id || selectedNodeMeta.id,
        part_id: matchedCatalogPart?.id || undefined,
        oem_code: matchedCatalogPart?.oem_code || selectedNodeMeta.oemCode,
        system_name: selectedNodeMeta.systemName,
      });
      setAgent3Result(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgent3Error(apiErr.message || 'No se pudo consultar la compatibilidad técnica.');
    } finally {
      setAgent3Loading(false);
    }
  };

  const toggleSystem = (sys) => {
    setExpandedSystems((prev) => ({ ...prev, [sys]: !prev[sys] }));
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Barra superior ultra compacta (h-12): Moto activa + 4 Modos CAD + Reset + Cambiar Moto / Catálogo */}
      <div className="ios-card flex h-12 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F3E8FF] text-[#6D28D9]">
            <Box className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-xs font-bold text-[#09090B]">
                {selectedOtherVehicle
                  ? `${selectedOtherVehicle.brand} ${selectedOtherVehicle.model} (${selectedOtherVehicle.year})`
                  : `Yamaha YZ450F · Modelo 3D CAD Activo`}
              </span>
              <span className="hidden sm:inline-flex rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                {selectedOtherVehicle ? 'DIGITALIZACIÓN 3D' : `VISTA 3D HD · ${detectedMeshes.length} piezas`}
              </span>
            </div>
          </div>
        </div>

        {/* 4 Modos CAD + Reset */}
        {!selectedOtherVehicle && (
          <div className="hidden md:flex items-center gap-1">
            {RENDER_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = renderMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setRenderMode(mode.id)}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {mode.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setRenderMode('studio');
                setResetSignal((s) => s + 1);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#18181B] hover:bg-[#F5F5F7]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        )}

        {/* Botón Cambiar Moto / Catálogo */}
        <button
          type="button"
          onClick={() => setCatalogModalOpen(true)}
          className="ios-btn-primary shrink-0 px-3 py-1.5 text-[11px]"
        >
          <Bike className="h-3.5 w-3.5" />
          Cambiar Moto / Catálogo ({vehicles.length || 6})
        </button>
      </div>

      {/* Área Principal 100% Alto Disponible Sin Scroll */}
      {selectedOtherVehicle ? (
        <section className="flex flex-1 min-h-0 items-center justify-center overflow-hidden">
          <div className="ios-card-lg max-w-xl p-7 text-center space-y-4">
            <span className="ios-pill bg-[#F5F5F7] text-[#52525B]">
              <Bike className="h-3.5 w-3.5 text-[#6D28D9]" />
              Vista Previa de Catálogo · Digitalización 3D en curso
            </span>
            <h2 className="text-2xl font-bold text-[#09090B]">
              {selectedOtherVehicle.brand} {selectedOtherVehicle.model} ({selectedOtherVehicle.year})
            </h2>
            <p className="text-sm text-[#52525B]">
              Versión {selectedOtherVehicle.version} · {selectedOtherVehicle.engine_cc}cc · Categoría{' '}
              {selectedOtherVehicle.category}. El modelo 3D interactivo de esta motocicleta se encuentra en proceso de preparación; mientras tanto puedes explorar todo su despiece de códigos OEM y cotizar ofertas en Costa Rica.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to={`/comprador/catalogo?motorcycle_id=${selectedOtherVehicle.id}`}
                className="ios-btn-primary text-xs"
              >
                Explorar Repuestos OEM de {selectedOtherVehicle.brand}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedVehicleId(starYamahaVehicle?.id || null)}
                className="ios-btn-secondary text-xs"
              >
                Volver al Estudio 3D Full HD (Yamaha YZ)
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid flex-1 min-h-0 grid-cols-12 gap-3 overflow-hidden">
          {/* Columna Izquierda: Árbol Jerárquico con scroll interno únicamente */}
          <aside className="ios-card-lg col-span-12 lg:col-span-3 flex h-full min-h-0 flex-col overflow-hidden p-3">
            <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-[#6D28D9]" />
                <h2 className="text-xs font-bold text-[#09090B]">
                  Piezas 3D ({detectedMeshes.length})
                </h2>
              </div>
              <span className="font-mono-tech text-[10px] text-[#52525B]">Despiece</span>
            </div>

            <div className="relative shrink-0 pb-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#52525B]" />
              <input
                type="text"
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                placeholder="Buscar pieza, freno, motor..."
                className="ios-input py-1.5 pl-8 text-xs"
              />
            </div>

            {detectedMeshes.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs text-[#52525B]">
                Las piezas del ensamblaje aparecerán aquí automáticamente al finalizar la carga.
              </div>
            ) : (
              <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
                {groupedTree.map(([systemName, nodes]) => {
                  const isExpanded = Boolean(treeSearch.trim()) || expandedSystems[systemName];
                  return (
                    <div
                      key={systemName}
                      className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSystem(systemName)}
                        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11px] font-bold text-[#09090B] hover:bg-white/70"
                      >
                        <span className="truncate">
                          {systemName} ({nodes.length})
                        </span>
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#52525B]" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#52525B]" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="space-y-1 border-t border-[#E5E7EB] bg-white p-1">
                          {nodes.map((node) => {
                            const isActive =
                              selectedNodeMeta?.id?.toLowerCase() === node.id.toLowerCase();
                            return (
                              <button
                                key={node.id}
                                type="button"
                                onClick={() => setSelectedNodeMeta(node)}
                                className={`flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-1.5 text-left transition ${
                                  isActive
                                    ? 'bg-[#F3E8FF] text-[#6D28D9]'
                                    : 'text-[#18181B] hover:bg-[#F5F5F7]'
                                }`}
                              >
                                <span className={`truncate text-[11px] ${isActive ? 'font-bold' : 'font-semibold'}`}>
                                  {node.name}
                                </span>
                                <span className="truncate font-mono-tech text-[10px] text-[#52525B]">
                                  {node.oemCode}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Columna Centro: Visor .GLB ocupa todo el alto sin recorte */}
          <div className="col-span-12 lg:col-span-6 flex h-full min-h-0 flex-col">
            <OemAssemblyViewer3D
              title="Yamaha YZ450F / YZ250F · Estudio 3D Full HD"
              selectedMeshNodeId={selectedNodeMeta?.id}
              selectedPart={matchedCatalogPart}
              candidateGlbUrls={DEFAULT_STAR_GLB_CANDIDATES}
              hideSideInspector={true}
              hideHeaderBar={true}
              renderModeProp={renderMode}
              onRenderModeChange={setRenderMode}
              resetSignal={resetSignal}
              className="flex-1 min-h-0 h-full"
              viewportHeightClass="flex-1 min-h-0"
              onMeshesLoaded={handleMeshesLoaded}
              onSelectNode={(nodeMeta) => setSelectedNodeMeta(nodeMeta)}
            />
          </div>

          {/* Columna Derecha: Inspector Técnico CAD + Agente 03 sin scroll */}
          <aside className="ios-card-lg col-span-12 lg:col-span-3 flex h-full min-h-0 flex-col justify-between overflow-hidden p-3">
            <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[#6D28D9]" />
                <h2 className="text-xs font-bold text-[#09090B]">Inspector Técnico CAD</h2>
              </div>
              <IosSegmentedTabs
                value={inspectorTab}
                onChange={setInspectorTab}
                tabs={[
                  { id: 'ficha', label: 'Ficha' },
                  { id: 'agente', label: 'Compatibilidad' },
                ]}
              />
            </div>

            {selectedNodeMeta ? (
              <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
                {inspectorTab === 'ficha' ? (
                  <div className="flex flex-1 min-h-0 flex-col justify-between gap-2 overflow-hidden">
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                          {selectedNodeMeta.oemCode || matchedCatalogPart?.oem_code}
                        </span>
                        <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                          {selectedNodeMeta.category}
                        </span>
                      </div>
                      <h3 className="truncate text-sm font-bold text-[#09090B]">
                        {selectedNodeMeta.name}
                      </h3>
                      <p className="truncate text-[11px] font-medium text-[#52525B]">
                        {selectedNodeMeta.systemName}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                      <div className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2">
                        <span className="text-[10px] text-[#52525B]">Material Inferido / OEM</span>
                        <div className="truncate font-semibold text-[#09090B]">
                          {selectedNodeMeta.material}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2">
                        <span className="text-[10px] text-[#52525B]">Torque Recomendado</span>
                        <div className="truncate font-mono-tech font-bold text-[#6D28D9]">
                          {selectedNodeMeta.torqueNm}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2">
                        <span className="text-[10px] text-[#52525B]">Descripción Técnica</span>
                        <p className="mt-0.5 line-clamp-3 leading-snug text-[#18181B]">
                          {selectedNodeMeta.functionDesc}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 min-h-0 flex-col gap-2 overflow-hidden">
                    <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3 text-xs space-y-2 overflow-y-auto flex-1 min-h-0">
                      <div className="flex items-center justify-between font-bold text-[#6D28D9]">
                        <span>Compatibilidad y Montaje</span>
                        {agent3Result && (
                          <span className="font-mono-tech text-[10px]">
                            {agent3Result.latency_ms ?? 0}ms
                          </span>
                        )}
                      </div>
                      {agent3Error && (
                        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                          <span>{agent3Error}</span>
                        </div>
                      )}
                      {agent3Result ? (
                        <>
                          <p className="leading-relaxed text-[#18181B]">{agent3Result.summary}</p>
                          {Array.isArray(agent3Result.sources_cited) &&
                            agent3Result.sources_cited.length > 0 && (
                              <div className="flex items-center gap-1 text-[10px] text-[#52525B]">
                                <CheckCircle2 className="h-3 w-3 shrink-0 text-[#6D28D9]" />
                                <span>{agent3Result.sources_cited.join(' · ')}</span>
                              </div>
                            )}
                        </>
                      ) : (
                        <p className="text-[11px] text-[#52525B]">
                          Presiona &quot;Consultar compatibilidad y montaje&quot; para validar el ajuste OEM y especificaciones técnicas de{' '}
                          <span className="font-semibold text-[#09090B]">
                            {selectedNodeMeta.name}
                          </span>{' '}
                          (<span className="font-mono-tech font-bold text-[#6D28D9]">{selectedNodeMeta.oemCode}</span>).
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="shrink-0 space-y-1.5 pt-1">
                  <button
                    type="button"
                    onClick={handleConsultAgent3}
                    disabled={agent3Loading}
                    className="ios-btn-primary w-full py-2 text-xs"
                  >
                    {agent3Loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Cpu className="h-3.5 w-3.5" />
                    )}
                    {agent3Loading
                      ? 'Consultando compatibilidad...'
                      : 'Consultar compatibilidad y montaje'}
                  </button>

                  <Link
                    to={
                      matchedCatalogPart?.id
                        ? `/comprador/piezas/${matchedCatalogPart.id}`
                        : '/comprador/catalogo?q=Yamaha'
                    }
                    className="ios-btn-secondary w-full py-2 text-xs"
                  >
                    <Box className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Comparar Precios en Costa Rica
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-[#52525B]">
                Haz clic en cualquier pieza del modelo 3D para inspeccionar su código OEM, material y torque.
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Modal Apple: Cambiar Moto / Catálogo */}
      <IosModal
        open={catalogModalOpen}
        onClose={() => setCatalogModalOpen(false)}
        title="Cambiar Moto / Catálogo OEM"
        subtitle="Modelo 3D CAD Activo Full HD y motocicletas en proceso de digitalización"
        maxWidth="max-w-4xl"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* Tarjeta Estrella Yamaha */}
          <button
            type="button"
            onClick={() => {
              setSelectedVehicleId(starYamahaVehicle?.id || 'yamaha-star');
              setCatalogModalOpen(false);
            }}
            className={`ios-card flex flex-col justify-between p-4 text-left transition sm:col-span-2 lg:col-span-3 ${
              !selectedOtherVehicle
                ? 'border-[#6D28D9] bg-[#F3E8FF]/35 ring-2 ring-[#9D00FF]/20'
                : 'hover:border-[#6D28D9]/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <PartImage
                  isMotorcycle
                  brand="Yamaha"
                  model={starYamahaVehicle?.model || 'YZ450F'}
                  src={starYamahaVehicle?.image_url}
                  showBrandBadge={false}
                  className="h-20 w-32 shrink-0 rounded-xl border border-[#E5E7EB]"
                />
                <div>
                  <span className="ios-pill bg-[#6D28D9] text-white">
                    <Sparkles className="h-3 w-3" />
                    Modelo 3D CAD Activo · Full HD
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-[#09090B]">
                    Yamaha YZ450F / {starYamahaVehicle?.model || 'YZ250F'}
                  </h3>
                  <p className="text-xs text-[#52525B]">
                    {starYamahaVehicle
                      ? `${starYamahaVehicle.year} · ${starYamahaVehicle.version} (${starYamahaVehicle.engine_cc}cc)`
                      : '4T DOHC · Culata Invertida · Suspensión KYB'}
                  </p>
                </div>
              </div>
              <span className="ios-btn-primary py-1.5 px-3 text-xs">
                Abrir Visor 3D
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </button>

          {/* Otras Motos del Catálogo */}
          {loadingVehicles ? (
            [1, 2, 3].map((s) => <div key={s} className="ios-card h-28 animate-pulse p-4" />)
          ) : (
            otherVehicles.map((moto) => {
              const isSelected = Number(selectedVehicleId) === Number(moto.id);
              return (
                <div
                  key={moto.id}
                  className={`ios-card flex flex-col justify-between p-0 overflow-hidden transition ${
                    isSelected
                      ? 'border-[#6D28D9] bg-[#F5F5F7]'
                      : 'hover:border-[#6D28D9]/30'
                  }`}
                >
                  <PartImage
                    isMotorcycle
                    brand={moto.brand}
                    model={moto.model}
                    src={moto.image_url}
                    showBrandBadge={false}
                    className="h-28 w-full shrink-0"
                  />

                  <div className="p-3.5 flex flex-1 flex-col justify-between">
                    <div>
                      <span className="inline-block rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                        Digitalización 3D en curso
                      </span>
                      <h4 className="mt-1.5 text-sm font-bold text-[#09090B]">
                        {moto.brand} {moto.model}
                      </h4>
                      <p className="font-mono-tech text-[11px] text-[#52525B]">
                        {moto.year} · {moto.engine_cc}cc · {moto.category}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2">
                      <Link
                        to={`/comprador/catalogo?motorcycle_id=${moto.id}`}
                        onClick={() => setCatalogModalOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                      >
                        Repuestos OEM
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVehicleId(moto.id);
                          setCatalogModalOpen(false);
                        }}
                        className="rounded-lg border border-[#E5E7EB] px-2 py-0.5 text-[11px] font-medium text-[#18181B] hover:bg-[#F5F5F7]"
                      >
                        Ver Ficha
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </IosModal>
    </div>
  );
}

export default Buyer3DStudioPage;
