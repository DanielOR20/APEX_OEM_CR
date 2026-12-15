import { useEffect, useState } from 'react';
import {
  Box,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  RefreshCw,
  Layers,
  FileCheck2,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
  resolveBackendAssetUrl,
} from '../../components/OemAssemblyViewer3D';
import { extractApiError, httpClient } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const SYSTEM_OPTIONS = [
  'Motor y Cilindro',
  'Transmisión y Embrague',
  'Frenos y Discos',
  'Suspensión WP/KYB',
  'Chasis y Basculante',
];

export function Admin3DModelsPage() {
  const [vehicles, setVehicles] = useState([]);
  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Estado del modelo estrella en disco (/uploads/models3d/)
  const [starModelStatus, setStarModelStatus] = useState({
    checking: true,
    availableUrl: null,
    sizeBytes: null,
  });

  // Upload .glb/.gltf (POST /uploads/model-3d)
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [uploadedInfo, setUploadedInfo] = useState(null);

  // Registro Model3DAsset (POST /admin/catalog/master entry_type='model_3d')
  const [motorcycleId, setMotorcycleId] = useState('');
  const [systemName, setSystemName] = useState(SYSTEM_OPTIONS[0]);
  const [glbUrl, setGlbUrl] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [registeringModel, setRegisteringModel] = useState(false);
  const [createdModelAsset, setCreatedModelAsset] = useState(null);

  // Vinculación opcional a nueva OemPart
  const [linkPartOemCode, setLinkPartOemCode] = useState('');
  const [linkPartName, setLinkPartName] = useState('');
  const [linkMeshNodeId, setLinkMeshNodeId] = useState('Part1');
  const [linkRefUsd, setLinkRefUsd] = useState('95.00');
  const [linkingPart, setLinkingPart] = useState(false);
  const [leftTab, setLeftTab] = useState('upload');
  const [assetsPage, setAssetsPage] = useState(1);

  const checkStarGlbStatus = async () => {
    setStarModelStatus({ checking: true, availableUrl: null, sizeBytes: null });
    for (const relPath of DEFAULT_STAR_GLB_CANDIDATES) {
      const absUrl = resolveBackendAssetUrl(relPath);
      if (!absUrl) continue;
      try {
        const res = await fetch(absUrl, { method: 'HEAD' });
        const cType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && !cType.includes('text/html') && !cType.includes('application/json')) {
          const len = res.headers.get('content-length');
          setStarModelStatus({
            checking: false,
            availableUrl: relPath,
            sizeBytes: len ? Number(len) : null,
          });
          setGlbUrl((prev) => prev || relPath);
          return;
        }
      } catch {
        // Continua con siguiente candidato
      }
    }
    setStarModelStatus({ checking: false, availableUrl: null, sizeBytes: null });
  };

  const loadCatalog = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [vehRes, partsRes] = await Promise.all([
        httpClient.get('/catalog/vehicles', { params: { limit: 500 } }),
        httpClient.get('/catalog/parts', { params: { limit: 100 } }),
      ]);
      const vehList = Array.isArray(vehRes.data?.data?.items) ? vehRes.data.data.items : [];
      const partList = Array.isArray(partsRes.data?.data?.items) ? partsRes.data.data.items : [];
      setVehicles(vehList);
      setParts(partList);
      if (vehList.length > 0 && !motorcycleId) {
        const yamaha = vehList.find((v) =>
          String(v.brand || '').toLowerCase().includes('yamaha')
        );
        setMotorcycleId(String((yamaha || vehList[0]).id));
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar catálogo de vehículos y piezas 3D.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
    checkStarGlbStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUploadGlbFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGlb(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await httpClient.post('/uploads/model-3d', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const info = data?.data;
      setUploadedInfo(info);
      setGlbUrl(info?.url || '');
      setSuccessMsg(
        `Archivo 3D subido/actualizado: ${info?.url} (${Math.round((info?.size || 0) / 1024)} KB)`
      );
      await checkStarGlbStatus();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(
        apiErr.message ||
          'Error al subir el archivo 3D (verifica que el formato sea compatible).'
      );
    } finally {
      setUploadingGlb(false);
    }
  };

  const handleRegisterModel3D = async (e) => {
    e.preventDefault();
    if (!motorcycleId || !glbUrl.trim()) {
      setErrorMsg('Selecciona una motocicleta y sube un archivo 3D o ingresa su ruta.');
      return;
    }

    setRegisteringModel(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const { data } = await httpClient.post('/admin/catalog/master', {
        entry_type: 'model_3d',
        motorcycle_id: Number(motorcycleId),
        system_name: systemName,
        glb_url: glbUrl.trim(),
        version: version.trim() || '1.0.0',
        is_active: true,
      });

      const created = data?.data;
      setCreatedModelAsset(created);
      setSuccessMsg(
        `Modelo 3D #${created?.id} registrado para motocicleta #${motorcycleId} (${systemName}).`
      );
      await loadCatalog();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo registrar el modelo 3D.');
    } finally {
      setRegisteringModel(false);
    }
  };

  const handleLinkNewOemPart = async (e) => {
    e.preventDefault();
    const targetModelId =
      createdModelAsset?.id || parts.find((p) => p.model3DAsset?.id)?.model3DAsset?.id;
    if (!targetModelId) {
      setErrorMsg('Primero registra un modelo 3D en el paso 1.');
      return;
    }

    setLinkingPart(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const { data } = await httpClient.post('/admin/catalog/master', {
        entry_type: 'oem_part',
        motorcycle_id: Number(motorcycleId),
        model_3d_id: Number(targetModelId),
        mesh_node_id: linkMeshNodeId.trim(),
        system_name: systemName,
        oem_code: linkPartOemCode.trim(),
        name: linkPartName.trim(),
        reference_usd: Number(linkRefUsd) || undefined,
      });

      setSuccessMsg(
        `Pieza OEM "${data?.data?.name}" (${data?.data?.oem_code}) vinculada a la sub-malla ${linkMeshNodeId}.`
      );
      setLinkPartOemCode('');
      setLinkPartName('');
      await loadCatalog();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo vincular la pieza OEM al modelo 3D.');
    } finally {
      setLinkingPart(false);
    }
  };

  const registeredAssetsMap = new Map();
  if (createdModelAsset?.id) {
    registeredAssetsMap.set(createdModelAsset.id, createdModelAsset);
  }
  for (const v of vehicles) {
    if (Array.isArray(v?.models3D)) {
      for (const m of v.models3D) {
        if (m?.id && !registeredAssetsMap.has(m.id)) {
          registeredAssetsMap.set(m.id, m);
        }
      }
    } else if (v?.model3d_asset?.id && !registeredAssetsMap.has(v.model3d_asset.id)) {
      registeredAssetsMap.set(v.model3d_asset.id, v.model3d_asset);
    }
  }
  for (const p of parts) {
    if (p.model3DAsset?.id && !registeredAssetsMap.has(p.model3DAsset.id)) {
      registeredAssetsMap.set(p.model3DAsset.id, p.model3DAsset);
    }
  }
  const registeredAssets = [...registeredAssetsMap.values()];
  const {
    pageItems: pagedAssets,
    currentPage: safeAssetsPage,
    totalPages: totalAssetsPages,
    totalItems: totalAssetsItems,
  } = paginateItems(registeredAssets, assetsPage, 4);

  return (
    <div className="flex flex-1 flex-col gap-3">
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Box className="h-3.5 w-3.5" />
                Gestor de Modelos 3D Interactivos
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tech text-[11px] font-semibold ${
                  starModelStatus.availableUrl
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <FileCheck2 className="h-3 w-3" />
                {starModelStatus.checking
                  ? 'Verificando modelo 3D...'
                  : starModelStatus.availableUrl
                  ? `Yamaha 3D ACTIVO${
                      starModelStatus.sizeBytes
                        ? ` (${(starModelStatus.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`
                        : ''
                    }`
                  : 'Pendiente modelo principal'}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Subir, Verificar y Vincular Modelos 3D
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              loadCatalog();
              checkStarGlbStatus();
            }}
            disabled={loading}
            className="ios-btn-secondary px-3.5 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Verificar y Actualizar
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      <div className="grid flex-1 gap-4 lg:grid-cols-12 items-start">
        {/* Columna Izquierda con Tabs Segmentados */}
        <div className="ios-card-lg lg:col-span-5 flex flex-col justify-between gap-3 p-4">
          <div className="shrink-0">
            <IosSegmentedTabs
              value={leftTab}
              onChange={setLeftTab}
              tabs={[
                { id: 'upload', label: '1. Subir Archivo 3D' },
                { id: 'link', label: '2. Vincular OEM' },
                { id: 'assets', label: `Activos (${registeredAssets.length})` },
              ]}
            />
          </div>

          {leftTab === 'upload' && (
            <form
              onSubmit={handleRegisterModel3D}
              className="flex flex-1 flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#6D28D9]/40 bg-[#F3E8FF]/25 p-4 text-center hover:bg-[#F3E8FF]/45 transition">
                  {uploadingGlb ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#6D28D9]" />
                  ) : (
                    <Upload className="h-6 w-6 text-[#6D28D9]" />
                  )}
                  <span className="mt-1.5 text-xs font-bold text-[#09090B]">
                    {uploadingGlb
                      ? 'Validando archivo 3D...'
                      : 'Seleccionar archivo 3D (.glb / .gltf, máx. 25 MB)'}
                  </span>
                  {uploadedInfo && (
                    <span className="mt-1 font-mono-tech text-[11px] text-emerald-700">
                      ✓ {uploadedInfo.filename}
                    </span>
                  )}
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    onChange={handleUploadGlbFile}
                    className="hidden"
                  />
                </label>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Motocicleta del Catálogo
                  </label>
                  <select
                    value={motorcycleId}
                    onChange={(e) => setMotorcycleId(e.target.value)}
                    required
                    className="ios-input py-1.5 text-xs"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.brand} {v.model} ({v.year}) — {v.version}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Sistema Mecánico
                    </label>
                    <select
                      value={systemName}
                      onChange={(e) => setSystemName(e.target.value)}
                      className="ios-input py-1.5 text-xs"
                    >
                      {SYSTEM_OPTIONS.map((sys) => (
                        <option key={sys} value={sys}>
                          {sys}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Versión
                    </label>
                    <input
                      type="text"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      className="ios-input py-1.5 font-mono-tech text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    URL del Modelo 3D
                  </label>
                  <input
                    type="text"
                    required
                    value={glbUrl}
                    onChange={(e) => setGlbUrl(e.target.value)}
                    placeholder="/uploads/models3d/yamaha_yz450f.glb"
                    className="ios-input py-1.5 font-mono-tech text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={registeringModel}
                className="ios-btn-primary w-full py-2 text-xs"
              >
                <Plus className="h-4 w-4" />
                {registeringModel ? 'Registrando...' : 'Guardar Modelo 3D'}
              </button>
            </form>
          )}

          {leftTab === 'link' && (
            <form
              onSubmit={handleLinkNewOemPart}
              className="flex flex-1 flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <p className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 text-[11px] text-[#52525B]">
                  Haz clic directamente en cualquier pieza del visor 3D derecho para capturar automáticamente su identificador de componente.
                </p>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Código OEM
                    </label>
                    <input
                      type="text"
                      required
                      value={linkPartOemCode}
                      onChange={(e) => setLinkPartOemCode(e.target.value)}
                      placeholder="Ej. B2W-2581T-00-00"
                      className="ios-input py-1.5 font-mono-tech text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Precio Ref. USD
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={linkRefUsd}
                      onChange={(e) => setLinkRefUsd(e.target.value)}
                      className="ios-input py-1.5 font-mono-tech text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Nombre Pieza OEM
                  </label>
                  <input
                    type="text"
                    required
                    value={linkPartName}
                    onChange={(e) => setLinkPartName(e.target.value)}
                    placeholder="Ej. Disco Freno Wave Delantero"
                    className="ios-input py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Identificador de componente capturado
                  </label>
                  <input
                    type="text"
                    required
                    value={linkMeshNodeId}
                    onChange={(e) => setLinkMeshNodeId(e.target.value)}
                    className="ios-input py-1.5 font-mono-tech text-xs font-bold text-[#6D28D9]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={linkingPart}
                className="ios-btn-primary w-full py-2 text-xs"
              >
                <Layers className="h-4 w-4" />
                {linkingPart ? 'Vinculando...' : 'Crear y Vincular Pieza OEM'}
              </button>
            </form>
          )}

          {leftTab === 'assets' && (
            <div className="flex flex-1 flex-col justify-between gap-2">
              <div className="space-y-2">
                {pagedAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      setCreatedModelAsset(asset);
                      setGlbUrl(asset.glb_url || '');
                    }}
                    className="ios-card w-full p-3 text-left text-xs hover:border-[#6D28D9]/50"
                  >
                    <div className="flex items-center justify-between font-mono-tech">
                      <span className="font-bold text-[#6D28D9]">Asset #{asset.id}</span>
                      <span className="text-[10px] text-[#52525B]">v{asset.version}</span>
                    </div>
                    <p className="mt-0.5 font-bold text-[#09090B]">{asset.system_name}</p>
                    <p className="truncate font-mono-tech text-[11px] text-[#52525B]">
                      {asset.glb_url}
                    </p>
                  </button>
                ))}
              </div>

              <IosPagination
                currentPage={safeAssetsPage}
                totalPages={totalAssetsPages}
                totalItems={totalAssetsItems}
                itemLabel="activos 3D"
                onPageChange={setAssetsPage}
              />
            </div>
          )}
        </div>

        {/* Columna Derecha: Previsualización en Vivo */}
        <div className="lg:col-span-7 flex flex-col">
          <OemAssemblyViewer3D
            title="Previsualización en Vivo del Modelo 3D"
            model3DAsset={glbUrl ? { glb_url: glbUrl } : createdModelAsset}
            candidateGlbUrls={DEFAULT_STAR_GLB_CANDIDATES}
            hideSideInspector={true}
            viewportHeightClass="h-[460px] lg:h-[560px]"
            className="w-full"
            onSelectNode={(nodeMeta) => {
              if (nodeMeta?.id) {
                setLinkMeshNodeId(nodeMeta.id);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}

export default Admin3DModelsPage;
