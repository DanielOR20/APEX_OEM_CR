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
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
} from '../../components/OemAssemblyViewer3D';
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

  // Agente 03
  const [agent3Loading, setAgent3Loading] = useState(false);
  const [agent3Error, setAgent3Error] = useState('');
  const [agent3Result, setAgent3Result] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadStudioData() {
      setLoadingVehicles(true);
      const [vehRes, partsRes] = await Promise.allSettled([
        httpClient.get('/catalog/vehicles', { params: { limit: 50 } }),
        httpClient.get('/catalog/parts', { params: { limit: 100 } }),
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
      setAgent3Error(apiErr.message || 'No se pudo consultar al Agente 03.');
    } finally {
      setAgent3Loading(false);
    }
  };

  const toggleSystem = (sys) => {
    setExpandedSystems((prev) => ({ ...prev, [sys]: !prev[sys] }));
  };

  return (
    <div className="space-y-6">
      {/* Selector Superior de Motocicletas */}
      <section className="ios-card-lg p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
              Estudio Holográfico CAD · Modelo Real .GLB &quot;God&apos;s Eye&quot;
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Visor 3D Interactivo APEX OEM CR
            </h1>
            <p className="mt-1 text-sm text-[#52525B]">
              Inspecciona nuestro modelo fotorrealista Full HD con despiece radial progresivo por zoom o consulta las fichas técnicas del resto del catálogo.
            </p>
          </div>
        </div>

        {/* Tarjeta Modelo Estrella Destacado: Yamaha YZ450F / YZ250F */}
        <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
          <button
            type="button"
            onClick={() =>
              setSelectedVehicleId(starYamahaVehicle?.id || 'yamaha-star')
            }
            className={`ios-card flex flex-col justify-between p-5 text-left lg:col-span-5 transition ${
              !selectedOtherVehicle
                ? 'border-[#6D28D9] bg-[#F3E8FF]/30 ring-2 ring-[#9D00FF]/20'
                : 'hover:border-[#6D28D9]/50'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ios-pill bg-[#6D28D9] text-white">
                  <Sparkles className="h-3 w-3" />
                  Modelo 3D CAD Activo · Full HD
                </span>
                <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">.GLB REAL</span>
              </div>

              <h2 className="mt-3 text-xl font-bold text-[#09090B]">
                Yamaha YZ450F / {starYamahaVehicle?.model || 'YZ250F'}
              </h2>
              <p className="mt-1 text-xs text-[#52525B]">
                {starYamahaVehicle
                  ? `${starYamahaVehicle.year} · ${starYamahaVehicle.version} (${starYamahaVehicle.engine_cc}cc)`
                  : '4T DOHC · Culata Invertida · Suspensión KYB'}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs font-semibold text-[#6D28D9]">
              <span>Inspección Holográfica + Micro-Mallas .glb</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>

          {/* Tarjetas Minimizadas del Resto del Catálogo (Digitalización 3D en curso) */}
          <div className="lg:col-span-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {loadingVehicles ? (
              [1, 2, 3].map((s) => <div key={s} className="ios-card h-32 animate-pulse p-4" />)
            ) : (
              otherVehicles.map((moto) => {
                const isSelected = Number(selectedVehicleId) === Number(moto.id);
                return (
                  <div
                    key={moto.id}
                    className={`ios-card flex flex-col justify-between p-4 transition ${
                      isSelected
                        ? 'border-[#6D28D9]/50 bg-[#F5F5F7]'
                        : 'hover:border-[#6D28D9]/30'
                    }`}
                  >
                    <div>
                      <span className="inline-block rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-semibold text-[#52525B]">
                        Vista Previa de Catálogo · Digitalización 3D en curso
                      </span>
                      <h3 className="mt-2 text-sm font-bold text-[#09090B]">
                        {moto.brand} {moto.model}
                      </h3>
                      <p className="font-mono-tech text-[11px] text-[#52525B]">
                        {moto.year} · {moto.engine_cc}cc · {moto.category}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
                      <Link
                        to={`/comprador/catalogo?motorcycle_id=${moto.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                      >
                        Ver Repuestos OEM
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setSelectedVehicleId(moto.id)}
                        className="text-[11px] font-medium text-[#52525B] hover:text-[#09090B]"
                      >
                        Ficha
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Si el usuario seleccionó ver ficha de una moto sin .glb aún */}
      {selectedOtherVehicle ? (
        <section className="ios-card-lg p-8 text-center space-y-4">
          <span className="ios-pill bg-[#F5F5F7] text-[#52525B]">
            <Bike className="h-3.5 w-3.5 text-[#6D28D9]" />
            Vista Previa de Catálogo · Digitalización 3D en curso
          </span>
          <h2 className="text-2xl font-bold text-[#09090B]">
            {selectedOtherVehicle.brand} {selectedOtherVehicle.model} ({selectedOtherVehicle.year})
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[#52525B]">
            Versión {selectedOtherVehicle.version} · {selectedOtherVehicle.engine_cc}cc · Categoría{' '}
            {selectedOtherVehicle.category}. El modelo `.glb` fotorrealista de esta motocicleta se encuentra en proceso de digitalización CAD; mientras tanto puedes explorar todo su despiece de códigos OEM y cotizar ofertas en Costa Rica.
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
              onClick={() =>
                setSelectedVehicleId(starYamahaVehicle?.id || null)
              }
              className="ios-btn-secondary text-xs"
            >
              Volver al Estudio 3D Full HD (Yamaha YZ)
            </button>
          </div>
        </section>
      ) : (
        /* Estudio Holográfico 3D Full-Screen sobre Yamaha .glb Real */
        <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
          {/* Columna Izquierda: Lista Jerárquica de Sub-mallas Reales del .glb */}
          <aside className="ios-card-lg p-4 lg:col-span-3 space-y-3">
            <div className="flex items-center gap-2">
              <FolderTree className="h-4 w-4 text-[#6D28D9]" />
              <h2 className="text-sm font-bold text-[#09090B]">
                Mallas del `.glb` ({detectedMeshes.length})
              </h2>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
              <input
                type="text"
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                placeholder="Buscar Part1, freno, motor..."
                className="ios-input py-2 pl-9 text-xs"
              />
            </div>

            {detectedMeshes.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                Las sub-mallas aparecerán aquí automáticamente al terminar la carga del archivo `.glb`.
              </div>
            ) : (
              <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
                {groupedTree.map(([systemName, nodes]) => {
                  const isExpanded = Boolean(treeSearch.trim()) || expandedSystems[systemName];
                  return (
                    <div
                      key={systemName}
                      className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSystem(systemName)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold text-[#09090B] hover:bg-white/70"
                      >
                        <span>
                          {systemName} ({nodes.length})
                        </span>
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 text-[#52525B]" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-[#52525B]" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="space-y-1 border-t border-[#E5E7EB] bg-white p-1.5">
                          {nodes.map((node) => {
                            const isActive =
                              selectedNodeMeta?.id?.toLowerCase() === node.id.toLowerCase();
                            return (
                              <button
                                key={node.id}
                                type="button"
                                onClick={() => setSelectedNodeMeta(node)}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] transition ${
                                  isActive
                                    ? 'bg-[#F3E8FF] font-bold text-[#6D28D9]'
                                    : 'text-[#18181B] hover:bg-[#F5F5F7]'
                                }`}
                              >
                                <span className="truncate">{node.name}</span>
                                <span className="shrink-0 font-mono-tech text-[9px] text-[#52525B]">
                                  {node.id}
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

          {/* Columna Centro: Visor .GLB Fotorrealista Full HD */}
          <div className="lg:col-span-6">
            <OemAssemblyViewer3D
              title="Yamaha YZ450F / YZ250F · Estudio 3D Full HD"
              selectedMeshNodeId={selectedNodeMeta?.id}
              selectedPart={matchedCatalogPart}
              candidateGlbUrls={DEFAULT_STAR_GLB_CANDIDATES}
              hideSideInspector={true}
              viewportHeightClass="h-[540px] sm:h-[630px]"
              onMeshesLoaded={handleMeshesLoaded}
              onSelectNode={(nodeMeta) => setSelectedNodeMeta(nodeMeta)}
            />
          </div>

          {/* Columna Derecha: Inspector Técnico CAD + Agente 03 + Comparador CR */}
          <aside className="ios-card-lg p-5 lg:col-span-3 space-y-4">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#6D28D9]" />
              <h2 className="text-sm font-bold text-[#09090B]">Inspector Técnico CAD</h2>
            </div>

            {selectedNodeMeta ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                      {matchedCatalogPart?.oem_code || selectedNodeMeta.oemCode}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                      {selectedNodeMeta.category}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#09090B]">
                    {selectedNodeMeta.name}
                  </h3>
                  <p className="font-mono-tech text-[11px] text-[#52525B]">
                    Malla: {selectedNodeMeta.id} · {selectedNodeMeta.systemName}
                  </p>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3">
                    <span className="text-[11px] text-[#52525B]">Material Inferido / OEM</span>
                    <div className="mt-0.5 font-semibold text-[#09090B]">
                      {selectedNodeMeta.material}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3">
                    <span className="text-[11px] text-[#52525B]">Torque Recomendado</span>
                    <div className="mt-0.5 font-mono-tech font-bold text-[#6D28D9]">
                      {selectedNodeMeta.torqueNm}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3">
                    <span className="text-[11px] text-[#52525B]">Descripción Técnica</span>
                    <p className="mt-0.5 leading-relaxed text-[#18181B]">
                      {selectedNodeMeta.functionDesc}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleConsultAgent3}
                  disabled={agent3Loading}
                  className="ios-btn-primary w-full py-2.5 text-xs"
                >
                  {agent3Loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Cpu className="h-4 w-4" />
                  )}
                  {agent3Loading ? 'Consultando Agente 03...' : 'Consultar Agente 03'}
                </button>

                {agent3Error && (
                  <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{agent3Error}</span>
                  </div>
                )}

                {agent3Result && (
                  <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between font-bold text-[#6D28D9]">
                      <span>Agente 03</span>
                      <span className="font-mono-tech text-[10px]">
                        {agent3Result.latency_ms ?? 0}ms
                      </span>
                    </div>
                    <p className="leading-relaxed text-[#18181B]">{agent3Result.summary}</p>
                    {Array.isArray(agent3Result.sources_cited) &&
                      agent3Result.sources_cited.length > 0 && (
                        <div className="flex items-center gap-1 text-[10px] text-[#52525B]">
                          <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                          <span>{agent3Result.sources_cited.join(' · ')}</span>
                        </div>
                      )}
                  </div>
                )}

                <Link
                  to={
                    matchedCatalogPart?.id
                      ? `/comprador/piezas/${matchedCatalogPart.id}`
                      : '/comprador/catalogo?q=Yamaha'
                  }
                  className="ios-btn-secondary w-full py-2.5 text-xs"
                >
                  <Box className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Comparar Precios en Costa Rica
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <p className="text-xs text-[#52525B]">
                Haz clic en cualquier pieza del modelo 3D `.glb` para inspeccionar su código OEM, material y torque.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default Buyer3DStudioPage;
