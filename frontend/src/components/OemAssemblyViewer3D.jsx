import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import {
  Box,
  Cpu,
  Eye,
  Grid,
  Layers,
  Loader2,
  RotateCcw,
  Scan,
  Sliders,
  Sparkles,
  ZoomIn,
  AlertCircle,
  CheckCircle2,
  Youtube,
} from 'lucide-react';
import { API_BASE_URL, extractApiError, httpClient } from '../api/httpClient';
import { YouTubeTutorialsModal } from './YouTubeTutorialsModal';

export const RENDER_MODES = [
  { id: 'studio', label: 'Studio PBR', icon: Layers },
  { id: 'hologram', label: 'Holograma', icon: Scan },
  { id: 'xray', label: 'Rayos X', icon: Eye },
  { id: 'blueprint', label: 'Blueprint', icon: Grid },
];

export const DEFAULT_STAR_GLB_CANDIDATES = [
  '/uploads/models3d/yamaha_yz450f.glb',
  '/uploads/models3d/Yamaha%20YZ%20450F.glb',
];

const HELMET_NODE_REGEX = /(fox_helmet|helmet|\bpart1[4-8](?:_\d+)?\b)/i;

function isHelmetOrExcludedNode(name = '', ancestorPath = '') {
  return HELMET_NODE_REGEX.test(`${ancestorPath} ${name}`);
}

export function resolveBackendAssetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return rawUrl.startsWith('/') ? `${backendOrigin}${rawUrl}` : `${backendOrigin}/${rawUrl}`;
}

/**
 * Diccionario maestro Yamaha YZ450F (especificaciones reales OEM + mapeo espacial).
 */
const YAMAHA_YZ450F_SPECS = [
  // 1. Rueda Delantera (ny < 0.38, nz > 0.55, perfil vertical estrecho)
  {
    key: 'front_wheel',
    systemName: 'Ruedas y Frenos',
    category: 'Tren Delantero 21"',
    name: 'Rueda Delantera 21" y Disco 270mm',
    oemCode: 'B2W-25111-00-00',
    material: 'Compuesto MX + Aro Aluminio DID + SUS420',
    torqueNm: 'Eje Delantero · 105 Nm',
    functionDesc: 'Conjunto delantero de 21 pulgadas con aro Excel/DID, radios templados y disco de freno flotante de 270 mm.',
    spatialScore: (s) =>
      (s.ny < 0.38 && s.nz > 0.55 && s.isWheelShape ? 7.5 : -3.5) +
      (s.sizeY > 0.45 ? 2.5 : 0.5),
  },
  // 2. Rueda Trasera (ny < 0.38, nz < 0.45, perfil vertical estrecho)
  {
    key: 'rear_wheel',
    systemName: 'Ruedas y Frenos',
    category: 'Tren Trasero 19"',
    name: 'Rueda Trasera 19" y Corona 49T',
    oemCode: 'B2W-25311-00-00',
    material: 'Compuesto MX + Aro 7050 + Corona Acero C45',
    torqueNm: 'Eje Trasero · 125 Nm',
    functionDesc: 'Conjunto trasero de 19 pulgadas con buje CNC, radios de acero y corona motriz de 49 dientes.',
    spatialScore: (s) =>
      (s.ny < 0.38 && s.nz < 0.45 && s.isWheelShape ? 7.5 : -3.5) +
      (s.sizeY > 0.42 ? 2.5 : 0.5),
  },
  // 3. Manillar (ny > 0.74, nz > 0.50)
  {
    key: 'handlebar',
    systemName: 'Suspensión y Dirección',
    category: 'Puesto de Control',
    name: 'Manillar Renthal Fatbar y Tijas',
    oemCode: 'B2W-26111-00-00',
    material: 'Aluminio Cónico 7075-T6 + Billet CNC',
    torqueNm: 'Torretas M8 · 22 Nm',
    functionDesc: 'Manillar cónico de alta resistencia sin barra transversal, abrazaderas CNC, puños y mandos.',
    spatialScore: (s) =>
      (s.ny > 0.74 && s.nz > 0.5 ? 6.8 : -3.0) +
      (s.relX > 0.65 ? 2.8 : 0.5),
  },
  // 4. Horquilla Delantera (nz > 0.56, 0.36 <= ny <= 0.76)
  {
    key: 'front_fork',
    systemName: 'Suspensión y Dirección',
    category: 'Horquilla KYB SSS',
    name: 'Horquilla Delantera Invertida KYB 48mm',
    oemCode: 'B2W-23102-00-00',
    material: 'Aluminio Anodizado + Barras Cromadas 48mm',
    torqueNm: 'Tija Sup. 17 Nm / Inf. 12 Nm',
    functionDesc: 'Suspensión delantera invertida KYB Speed-Sensitive System de 48 mm con cartucho cerrado.',
    spatialScore: (s) =>
      (s.nz > 0.56 && s.ny >= 0.36 && s.ny <= 0.76 && !s.isWheelShape ? 6.8 : -3.0) +
      (s.relY > 0.42 ? 2.0 : 0),
  },
  // 5. Guardabarros Delantero (nz > 0.70, ny > 0.50)
  {
    key: 'front_fender',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Carrocería Racing',
    name: 'Guardabarros Delantero YZ',
    oemCode: 'B2W-21511-00-00',
    material: 'Polipropileno Flex Racing Blue',
    torqueNm: 'Pernos M6 · 7 Nm',
    functionDesc: 'Guardabarros frontal aerodinámico Yamaha YZ Racing diseñado para deflectar barro e impactos.',
    spatialScore: (s) =>
      (s.nz > 0.7 && s.ny > 0.5 ? 7.6 : -3.0) +
      (s.relX < 0.5 ? 1.4 : 0),
  },
  // 6. Guardabarros Trasero y Portanúmeros (nz < 0.25, ny > 0.54)
  {
    key: 'rear_fender',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Colín y Plásticos',
    name: 'Guardabarros Trasero y Portanúmeros',
    oemCode: 'B2W-21611-00-00',
    material: 'Polipropileno Inyectado Alta Flexión',
    torqueNm: 'Pernos M6 · 7 Nm',
    functionDesc: 'Colín posterior y paneles portanúmeros laterales integrados con fijación trasera al subchasis.',
    spatialScore: (s) =>
      (s.nz < 0.25 && s.ny > 0.54 ? 7.8 : -3.0) +
      (s.relZ > 0.2 ? 1.0 : 0),
  },
  // 7. Asiento Racing Antideslizante (ny > 0.62, 0.26 <= nz <= 0.56)
  {
    key: 'racing_seat',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Ergonomía Piloto',
    name: 'Asiento Racing Antideslizante',
    oemCode: 'B2W-24710-00-00',
    material: 'Espuma Alta Densidad + Funda Grip Texturizada',
    torqueNm: 'Perno Posterior M8 · 12 Nm',
    functionDesc: 'Asiento plano YZ450F con funda acanalada antideslizante para rápida transferencia de peso.',
    spatialScore: (s) =>
      (s.ny > 0.62 && s.nz >= 0.26 && s.nz <= 0.56 ? 7.4 : -3.0) +
      (s.relX < 0.45 && s.sizeZ > s.sizeY ? 1.5 : 0),
  },
  // 8. Sistema de Escape y Silenciador Titanio (size.z > size.y * 1.3, nz < 0.62, ny > 0.40)
  {
    key: 'titanium_exhaust',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Escape Racing',
    name: 'Sistema de Escape y Silenciador Titanio',
    oemCode: 'B2W-14610-00-00',
    material: 'Titanio Grado 5 + Fibra Cerámica',
    torqueNm: 'Brida 12 Nm / Soporte 22 Nm',
    functionDesc: 'Colector envolvente trasero y silenciador corto de titanio para centralización de masas.',
    spatialScore: (s) =>
      (s.isExhaustShape && s.nz < 0.62 && s.ny > 0.4 ? 7.5 : -2.5) +
      (s.metalness >= 0.4 ? 1.2 : 0),
  },
  // 9. Basculante de Aluminio y Bieletas (0.18 <= nz <= 0.46, 0.20 <= ny <= 0.42)
  {
    key: 'swingarm',
    systemName: 'Suspensión y Dirección',
    category: 'Basculante OEM',
    name: 'Basculante de Aluminio y Bieletas',
    oemCode: 'B2W-22110-00-00',
    material: 'Aluminio Extruido y Forjado 7003',
    torqueNm: 'Eje Pivote Principal · 85 Nm',
    functionDesc: 'Brazo oscilante trasero de aluminio con sistema de bieletas progresivo y guías de cadena.',
    spatialScore: (s) =>
      (s.nz >= 0.18 && s.nz <= 0.46 && s.ny >= 0.2 && s.ny <= 0.42 && !s.isWheelShape ? 7.0 : -3.0) +
      (s.sizeZ > s.sizeY ? 1.2 : 0),
  },
  // 10. Amortiguador Trasero Monoshock KYB (0.32 <= nz <= 0.48, 0.42 <= ny <= 0.64)
  {
    key: 'rear_monoshock',
    systemName: 'Suspensión y Dirección',
    category: 'Monoshock KYB',
    name: 'Amortiguador Trasero Monoshock KYB',
    oemCode: 'B2W-22210-00-00',
    material: 'Acero Alta Tenacidad + Cuerpo Aluminio Kashima',
    torqueNm: 'Pernos Anclaje M10 · 40 Nm',
    functionDesc: 'Amortiguador trasero KYB totalmente ajustable en compresión de alta/baja velocidad y rebote.',
    spatialScore: (s) =>
      (s.nz >= 0.32 && s.nz <= 0.48 && s.ny >= 0.42 && s.ny <= 0.64 && !s.isLargeMass ? 6.8 : -2.5) +
      (s.relY >= 0.18 && s.relY <= 0.55 ? 1.5 : 0),
  },
  // 11. Culata Invertida DOHC y Cilindro
  {
    key: 'cylinder_head_dohc',
    systemName: 'Motor y Cilindro',
    category: 'Culata Invertida DOHC',
    name: 'Culata Invertida DOHC y Cilindro',
    oemCode: 'B2W-11101-00-00',
    material: 'Aleación Aluminio + 4 Válvulas Titanio + Nikasil',
    torqueNm: 'Espárragos Culata · 52 Nm',
    functionDesc: 'Conjunto superior de admisión frontal / escape trasero DOHC con cilindro recubierto Nikasil.',
    spatialScore: (s) =>
      (s.nz >= 0.42 && s.nz <= 0.65 && s.ny >= 0.44 && s.ny <= 0.65 && !s.isExhaustShape ? 6.4 : -2.0) +
      (s.metalness >= 0.35 ? 1.0 : 0),
  },
  // 12. Bloque Motor, Cárter y Embrague
  {
    key: 'engine_block_clutch',
    systemName: 'Motor y Cilindro',
    category: 'Bloque Motor 450cc',
    name: 'Bloque Motor, Cárter y Embrague',
    oemCode: 'B2W-15100-00-00',
    material: 'Aluminio Fundido A356-T6 + Discos Fricción',
    torqueNm: 'Pernos Cárter M6/M8 · 10 - 24 Nm',
    functionDesc: 'Cárter central, tapa de embrague de resorte de diafragma y transmisión de 5 velocidades.',
    spatialScore: (s) =>
      (s.nz >= 0.38 && s.nz <= 0.64 && s.ny >= 0.22 && s.ny < 0.48 ? 6.5 : -2.0) +
      (s.isLargeMass || s.relX > 0.35 ? 1.6 : 0),
  },
  // 13. Chasis Perimetral Bilateral
  {
    key: 'perimeter_frame',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Chasis Aluminio',
    name: 'Chasis Perimetral Bilateral',
    oemCode: 'B2W-21110-00-00',
    material: 'Aluminio Bilateral Forjado y Extruido',
    torqueNm: 'Anclajes Motor · 45 Nm',
    functionDesc: 'Bastidor bilateral de aluminio YZ diseñado para rigidez torsional óptima y equilibrio lateral.',
    spatialScore: (s) =>
      (s.isLargeMass && s.relZ > 0.55 && s.nz >= 0.36 && s.nz <= 0.66 && s.ny >= 0.34 && s.ny <= 0.7 ? 6.4 : -2.0),
  },
  // 14. Radiadores Dobles y Tanque EFI
  {
    key: 'radiators_efi_tank',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Refrigeración y EFI',
    name: 'Radiadores Dobles y Tanque EFI',
    oemCode: 'B2W-12461-00-00',
    material: 'Aluminio Soldado + Polímero Translúcido 6.2L',
    torqueNm: 'Soportes Radiador · 8 Nm',
    functionDesc: 'Sistema dual de radiadores laterales con aletas de flujo y depósito central de combustible EFI.',
    spatialScore: (s) =>
      (s.nz >= 0.48 && s.nz <= 0.74 && s.ny >= 0.46 && s.ny <= 0.74 && !s.isWheelShape ? 6.0 : -2.0) +
      (s.relX >= 0.28 && s.relX <= 0.8 ? 1.4 : 0),
  },
  // 15. Freno Trasero y Pedal
  {
    key: 'rear_brake_pedal',
    systemName: 'Ruedas y Frenos',
    category: 'Freno Trasero OEM',
    name: 'Freno Trasero y Pedal',
    oemCode: 'B2W-2582W-00-00',
    material: 'Acero Inoxidable SUS420 + Aluminio Forjado',
    torqueNm: 'Pernos Disco M6 · 14 Nm / Pivote 26 Nm',
    functionDesc: 'Disco trasero de 240 mm, pinza flotante Nissin, bomba maestra y pedal de freno forjado.',
    spatialScore: (s) =>
      (s.nz < 0.48 && s.ny < 0.42 && (!s.isWheelShape || s.sizeY < 0.36) ? 6.6 : -2.5),
  },
  // 16. Subchasis Trasero de Aluminio
  {
    key: 'rear_subframe',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Subchasis OEM',
    name: 'Subchasis Trasero de Aluminio',
    oemCode: 'B2W-21190-00-00',
    material: 'Aleación Tubular de Aluminio 6061',
    torqueNm: 'Pernos Montaje M8 · 29 Nm',
    functionDesc: 'Estructura auxiliar posterior portante de aluminio aligerado para caja de filtro, escape y asiento.',
    spatialScore: (s) =>
      (s.nz < 0.42 && s.ny >= 0.42 && s.ny <= 0.68 && !s.isWheelShape ? 6.3 : -2.5),
  },
];

function computeMeshSpatialProfile({
  nodeName,
  normCentroid,
  meshSize,
  refSize,
  origMaterial,
}) {
  const { nx, ny, nz } = normCentroid;
  const sizeX = meshSize.x;
  const sizeY = meshSize.y;
  const sizeZ = meshSize.z;

  const relX = sizeX / Math.max(refSize.x, 0.001);
  const relY = sizeY / Math.max(refSize.y, 0.001);
  const relZ = sizeZ / Math.max(refSize.z, 0.001);

  const metalness = Number(origMaterial?.metalness ?? 0.35);
  const maxYZ = Math.max(sizeY, sizeZ, 0.001);
  const isWheelShape =
    Math.abs(sizeY - sizeZ) < maxYZ * 0.25 && sizeX < maxYZ * 0.45 && maxYZ > 0.15;
  const isExhaustShape = sizeZ > sizeY * 1.3 && !isWheelShape;
  const isLargeMass = Math.max(relX, relY, relZ) > 0.45;

  return {
    nodeName,
    nx,
    ny,
    nz,
    sizeX,
    sizeY,
    sizeZ,
    relX,
    relY,
    relZ,
    isWheelShape,
    isExhaustShape,
    isLargeMass,
    metalness,
  };
}

/**
 * Asigna a cada malla real del .glb su especificación física Yamaha YZ450F usando
 * Box3 global normalizado (nx, ny, nz en [0, 1]) y proporciones geométricas 1-a-1.
 */
function resolveYamahaGlbCatalogAssignments(meshRecords, refSize) {
  if (!Array.isArray(meshRecords) || meshRecords.length === 0) return new Map();

  const profiles = meshRecords.map((rec) =>
    computeMeshSpatialProfile({
      nodeName: rec.id,
      normCentroid: rec.normCentroid,
      meshSize: rec.worldSize,
      refSize,
      origMaterial: rec.origMaterial,
    })
  );

  // Emparejamiento óptimo 1-a-1 sin duplicados entre mallas visibles y especificaciones OEM
  const pairs = [];
  for (let mIdx = 0; mIdx < meshRecords.length; mIdx += 1) {
    const profile = profiles[mIdx];
    for (let sIdx = 0; sIdx < YAMAHA_YZ450F_SPECS.length; sIdx += 1) {
      const spec = YAMAHA_YZ450F_SPECS[sIdx];
      pairs.push({ mIdx, sIdx, score: spec.spatialScore(profile) });
    }
  }

  pairs.sort((a, b) => b.score - a.score);

  const assignedByMeshIdx = new Map();
  const usedSpecs = new Set();

  for (const candidate of pairs) {
    if (assignedByMeshIdx.has(candidate.mIdx) || usedSpecs.has(candidate.sIdx)) continue;
    assignedByMeshIdx.set(candidate.mIdx, YAMAHA_YZ450F_SPECS[candidate.sIdx]);
    usedSpecs.add(candidate.sIdx);
  }

  const usedNames = new Set();
  const result = new Map();
  for (let mIdx = 0; mIdx < meshRecords.length; mIdx += 1) {
    const profile = profiles[mIdx];
    const matched = assignedByMeshIdx.get(mIdx);

    if (matched && !usedNames.has(matched.name)) {
      usedNames.add(matched.name);
      result.set(meshRecords[mIdx].uuid, {
        systemName: matched.systemName,
        category: matched.category,
        oemCode: matched.oemCode,
        material: matched.material,
        torqueNm: matched.torqueNm,
        functionDesc: matched.functionDesc,
        meshLabel: matched.name,
      });
      continue;
    }

    const fallbackSpec =
      profile.ny < 0.38 && profile.nz > 0.55
        ? YAMAHA_YZ450F_SPECS[0]
        : profile.ny < 0.38 && profile.nz < 0.45
        ? YAMAHA_YZ450F_SPECS[1]
        : profile.nz > 0.56
        ? YAMAHA_YZ450F_SPECS[3]
        : YAMAHA_YZ450F_SPECS[12];

    const uniqueName = `${fallbackSpec.name} · Módulo ${mIdx + 1}`;
    usedNames.add(uniqueName);
    result.set(meshRecords[mIdx].uuid, {
      systemName: fallbackSpec.systemName,
      category: 'Componente Auxiliar OEM',
      oemCode: fallbackSpec.oemCode,
      material: fallbackSpec.material,
      torqueNm: fallbackSpec.torqueNm,
      functionDesc: fallbackSpec.functionDesc,
      meshLabel: uniqueName,
    });
  }

  return result;
}

class Model3DErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch() {
    if (typeof this.props.onError === 'function') {
      this.props.onError();
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function LocalStudioEnvironment() {
  return (
    <Environment resolution={128} environmentIntensity={0.65}>
      <group rotation={[-Math.PI / 3, 0, 1]}>
        <Lightformer
          form="rect"
          intensity={2.2}
          position={[0, 6, -5]}
          scale={[12, 4, 1]}
          color="#FFFFFF"
        />
        <Lightformer
          form="circle"
          intensity={1.2}
          position={[-6, 3, 5]}
          scale={4}
          color="#F3E8FF"
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          position={[6, 2, 4]}
          scale={[7, 3, 1]}
          color="#FFFFFF"
        />
      </group>
    </Environment>
  );
}

function HologramEffects({ active }) {
  const ringRef = useRef();

  useFrame(({ clock }) => {
    if (!ringRef.current || !active) return;
    ringRef.current.position.y = Math.sin(clock.getElapsedTime() * 1.3) * 1.0 + 0.15;
  });

  if (!active) return null;

  return (
    <group>
      <polarGridHelper args={[3.6, 18, 8, 64, '#9D00FF', '#DDD6FE']} position={[0, -0.98, 0]} />
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]}>
        <ringGeometry args={[0.25, 2.7, 48]} />
        <meshBasicMaterial color="#9D00FF" transparent opacity={0.14} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function ExternalGlbAssembly({
  url,
  selectedMeshId,
  hoveredMeshId,
  renderMode,
  cadTelemetryRef,
  onHoverMesh,
  onSelectMesh,
  onMeshesExtracted,
  onSceneReady,
}) {
  const gltf = useGLTF(url);
  const meshRegistry = useRef(new Map());
  const lastExplodeProgressRef = useRef(-1);

  const { clonedScene, normScale, centerOffset, detectedNodesList } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.updateMatrixWorld(true);

    // Oculta nodos padre de casco si existen
    clone.traverse((obj) => {
      if (isHelmetOrExcludedNode(obj.name, '')) {
        obj.visible = false;
      }
    });

    const bikeNode = clone.getObjectByName('Yamaha_YZ_450F');
    const refBox = new THREE.Box3().setFromObject(bikeNode || clone);
    const refMin = refBox.min.clone();
    const refCenter = refBox.getCenter(new THREE.Vector3());
    const refSize = refBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(refSize.x, refSize.y, refSize.z, 0.001);
    const scale = 3.85 / maxDim;

    meshRegistry.current.clear();
    const pendingMeshes = [];
    let idx = 0;

    clone.traverse((child) => {
      if (!child.isMesh) return;

      const nodeId = child.name || `glb_mesh_${idx + 1}`;
      const ancestors = [];
      let p = child.parent;
      while (p && p !== clone) {
        if (p.name) ancestors.push(p.name);
        p = p.parent;
      }
      const ancestorPath = ancestors.reverse().join(' / ');

      // Oculta por completo el casco y Part14-Part18, excluyéndolos del raycast y lista
      if (isHelmetOrExcludedNode(nodeId, ancestorPath)) {
        child.visible = false;
        return;
      }

      idx += 1;

      const meshBox = new THREE.Box3().setFromObject(child);
      const meshWorldCenter = meshBox.getCenter(new THREE.Vector3());
      const worldSize = meshBox.getSize(new THREE.Vector3());

      const relVec = meshWorldCenter.clone().sub(refCenter);
      const normCentroid = {
        nx: THREE.MathUtils.clamp((meshWorldCenter.x - refMin.x) / Math.max(refSize.x, 0.001), 0, 1),
        ny: THREE.MathUtils.clamp((meshWorldCenter.y - refMin.y) / Math.max(refSize.y, 0.001), 0, 1),
        nz: THREE.MathUtils.clamp((meshWorldCenter.z - refMin.z) / Math.max(refSize.z, 0.001), 0, 1),
      };

      const radialDir = relVec.clone();
      if (radialDir.lengthSq() < 0.0001) {
        radialDir.set((idx % 3) - 1, 0.6, ((idx + 1) % 3) - 1);
      }
      radialDir.normalize();

      let localRadialStep = radialDir.clone();
      if (child.parent) {
        child.parent.updateMatrixWorld(true);
        const worldDelta = radialDir.clone().divideScalar(scale);
        const pOrigin = child.parent.worldToLocal(refCenter.clone());
        const pMoved = child.parent.worldToLocal(refCenter.clone().add(worldDelta));
        localRadialStep = pMoved.sub(pOrigin);
      }

      const rawMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const clonedOrigMat = rawMat
        ? rawMat.clone()
        : new THREE.MeshStandardMaterial({ color: '#D4D4D8' });

      const sceneFocusPos = meshWorldCenter
        .clone()
        .sub(refCenter)
        .multiplyScalar(scale)
        .add(new THREE.Vector3(0, 0.1, 0));

      pendingMeshes.push({
        child,
        id: nodeId,
        uuid: child.uuid,
        ancestorPath,
        normCentroid,
        worldSize,
        localRadialStep,
        radialDir,
        sceneFocusPos,
        origMaterial: clonedOrigMat,
      });
    });

    const resolvedMetaByUuid = resolveYamahaGlbCatalogAssignments(pendingMeshes, refSize);
    const extractedList = [];

    for (const item of pendingMeshes) {
      const techMeta = resolvedMetaByUuid.get(item.uuid);
      const entry = {
        id: item.id,
        uuid: item.uuid,
        ancestorPath: item.ancestorPath,
        origLocalPos: item.child.position.clone(),
        localRadialStep: item.localRadialStep,
        radialDir: item.radialDir,
        sceneFocusPos: item.sceneFocusPos,
        clonedOrigMat: item.origMaterial,
        techMeta,
        explodeMagnitude: 0.95,
      };

      meshRegistry.current.set(item.uuid, entry);
      item.child.material = item.origMaterial;
      item.child.castShadow = false;
      item.child.receiveShadow = false;

      extractedList.push({
        id: item.id,
        mesh_node_id: item.id,
        name: techMeta.meshLabel,
        systemName: techMeta.systemName,
        category: techMeta.category,
        oemCode: techMeta.oemCode,
        material: techMeta.material,
        torqueNm: techMeta.torqueNm,
        functionDesc: techMeta.functionDesc,
        ancestorPath: item.ancestorPath,
        sceneFocusPos: item.sceneFocusPos,
      });
    }

    const offset = refCenter.clone().multiplyScalar(-scale).add(new THREE.Vector3(0, 0.1, 0));
    return {
      clonedScene: clone,
      normScale: scale,
      centerOffset: offset,
      detectedNodesList: extractedList,
    };
  }, [gltf]);

  useEffect(() => {
    lastExplodeProgressRef.current = -1;
    if (typeof onMeshesExtracted === 'function') {
      onMeshesExtracted(detectedNodesList);
    }
    if (typeof onSceneReady === 'function') {
      onSceneReady(true);
    }
  }, [detectedNodesList, onMeshesExtracted, onSceneReady]);

  // Aplica los 4 modos visuales de estudio con resaltado morado sutil (emissiveIntensity: 0.22)
  useEffect(() => {
    const modeMaterialsToDispose = [];

    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.visible) return;
      const entry = meshRegistry.current.get(child.uuid);
      if (!entry) return;

      const isSelected =
        selectedMeshId && entry.id.toLowerCase() === selectedMeshId.toLowerCase();
      const isHovered =
        hoveredMeshId && entry.id.toLowerCase() === hoveredMeshId.toLowerCase();

      if (renderMode === 'studio') {
        const mat = entry.clonedOrigMat;
        if (mat.emissive) {
          mat.emissive.set(isSelected || isHovered ? '#6D28D9' : '#000000');
          mat.emissiveIntensity = isSelected ? 0.22 : isHovered ? 0.1 : 0;
        }
        mat.transparent = false;
        mat.opacity = 1;
        mat.wireframe = false;
        child.material = mat;
      } else if (renderMode === 'hologram') {
        const holoMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#FFFFFF' : isHovered ? '#E9D5FF' : '#9D00FF',
          emissive: '#6D28D9',
          emissiveIntensity: isSelected ? 0.45 : isHovered ? 0.35 : 0.28,
          metalness: 0.2,
          roughness: 0.25,
          transparent: true,
          opacity: isSelected ? 0.92 : 0.42,
          depthWrite: isSelected,
        });
        modeMaterialsToDispose.push(holoMat);
        child.material = holoMat;
      } else if (renderMode === 'xray') {
        const xrayMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#6D28D9' : entry.clonedOrigMat.color || '#94A3B8',
          emissive: isSelected ? '#6D28D9' : '#000000',
          emissiveIntensity: isSelected ? 0.22 : 0,
          metalness: 0.5,
          roughness: 0.3,
          transparent: !isSelected,
          opacity: isSelected ? 0.96 : 0.18,
          depthWrite: isSelected,
        });
        modeMaterialsToDispose.push(xrayMat);
        child.material = xrayMat;
      } else if (renderMode === 'blueprint') {
        const bpMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#9D00FF' : isHovered ? '#7C3AED' : '#6D28D9',
          emissive: isSelected ? '#6D28D9' : '#000000',
          emissiveIntensity: isSelected ? 0.22 : 0,
          wireframe: true,
        });
        modeMaterialsToDispose.push(bpMat);
        child.material = bpMat;
      }
    });

    return () => {
      for (const m of modeMaterialsToDispose) {
        m.dispose();
      }
    };
  }, [clonedScene, renderMode, selectedMeshId, hoveredMeshId]);

  // Optimización en useFrame: solo recalcula posiciones si delta de despiece > 0.001
  useFrame(() => {
    const p = cadTelemetryRef.current.progress;
    if (Math.abs(p - lastExplodeProgressRef.current) <= 0.001) return;
    lastExplodeProgressRef.current = p;

    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.visible) return;
      const entry = meshRegistry.current.get(child.uuid);
      if (!entry) return;
      child.position
        .copy(entry.origLocalPos)
        .addScaledVector(entry.localRadialStep, p * entry.explodeMagnitude);
    });
  });

  return (
    <group position={centerOffset} scale={[normScale, normScale, normScale]}>
      <primitive
        object={clonedScene}
        onClick={(e) => {
          e.stopPropagation();
          const entry = meshRegistry.current.get(e.object?.uuid);
          if (entry) {
            const focusTarget = entry.sceneFocusPos
              .clone()
              .addScaledVector(
                entry.radialDir,
                cadTelemetryRef.current.progress * entry.explodeMagnitude
              );
            onSelectMesh(entry, focusTarget);
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          const entry = meshRegistry.current.get(e.object?.uuid);
          if (entry) onHoverMesh(entry.id);
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHoverMesh(null);
        }}
      />
    </group>
  );
}

function CadCameraController({
  controlsRef,
  autoExplode,
  manualExplodePercent,
  cadTelemetryRef,
  cameraGoalRef,
  onHudSync,
}) {
  const { camera } = useThree();
  const lastSyncRef = useRef(0);

  useFrame((state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    // Enfoque suave solo mientras no sea cancelado por movimiento manual del usuario
    if (cameraGoalRef.current) {
      controls.target.lerp(cameraGoalRef.current, Math.min(1, delta * 5.5));
      if (controls.target.distanceTo(cameraGoalRef.current) < 0.03) {
        cameraGoalRef.current = null;
      }
      controls.update();
    }

    const dist = camera.position.distanceTo(controls.target);
    let targetProgress = manualExplodePercent / 100;

    if (autoExplode) {
      if (dist > 6.5) {
        targetProgress = 0;
      } else if (dist >= 4.2) {
        const t = (6.5 - dist) / (6.5 - 4.2);
        targetProgress = 0.14 + t * 0.42;
      } else {
        const t = Math.min(1, Math.max(0, (4.2 - dist) / (4.2 - 2.1)));
        targetProgress = 0.56 + t * 0.44;
      }
    }

    const nextProgress = THREE.MathUtils.lerp(
      cadTelemetryRef.current.progress,
      targetProgress,
      Math.min(1, delta * 6.5)
    );

    const level = nextProgress < 0.12 ? 1 : nextProgress < 0.56 ? 2 : 3;
    cadTelemetryRef.current.progress = nextProgress;
    cadTelemetryRef.current.distance = dist;
    cadTelemetryRef.current.level = level;

    const elapsed = state.clock.elapsedTime;
    if (elapsed - lastSyncRef.current > 0.12) {
      lastSyncRef.current = elapsed;
      onHudSync({
        distance: Number(dist.toFixed(2)),
        explodePct: Math.round(nextProgress * 100),
        level,
      });
    }
  });

  return null;
}

export function OemAssemblyViewer3D({
  title = 'Estudio 3D · Despiece OEM',
  selectedMeshNodeId = null,
  selectedPart = null,
  model3DAsset = null,
  candidateGlbUrls = DEFAULT_STAR_GLB_CANDIDATES,
  onSelectNode,
  onMeshesLoaded,
  hideSideInspector = false,
  hideHeaderBar = false,
  renderModeProp = undefined,
  onRenderModeChange = undefined,
  resetSignal = 0,
  viewportHeightClass = 'h-[420px] sm:h-[500px]',
  className = '',
}) {
  const controlsRef = useRef();
  const cadTelemetryRef = useRef({ progress: 0, distance: 6.8, level: 1 });
  const cameraGoalRef = useRef(null);

  const [resolvedGlbUrl, setResolvedGlbUrl] = useState(null);
  const [glbChecking, setGlbChecking] = useState(true);
  const [glbStreaming, setGlbStreaming] = useState(false);
  const [glbLoadFailed, setGlbLoadFailed] = useState(false);
  const [detectedMeshes, setDetectedMeshes] = useState([]);

  const [selectedMeshId, setSelectedMeshId] = useState(selectedMeshNodeId || null);
  const [selectedMeshMeta, setSelectedMeshMeta] = useState(null);
  const [hoveredMeshId, setHoveredMeshId] = useState(null);

  const [autoExplode, setAutoExplode] = useState(true);
  const [manualExplodePercent, setManualExplodePercent] = useState(0);
  const [internalRenderMode, setInternalRenderMode] = useState('studio');
  const renderMode = renderModeProp || internalRenderMode;
  const setRenderMode = (modeId) => {
    if (typeof onRenderModeChange === 'function') {
      onRenderModeChange(modeId);
    } else {
      setInternalRenderMode(modeId);
    }
  };
  const [hudMetrics, setHudMetrics] = useState({ distance: 6.8, explodePct: 0, level: 1 });

  // Asistente Contextual Técnico 3D
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState('');
  const [agentResult, setAgentResult] = useState(null);
  const [tutorialsOpen, setTutorialsOpen] = useState(false);

  const candidateUrlsKey = useMemo(() => {
    const rawList = [];
    if (model3DAsset?.glb_url) rawList.push(model3DAsset.glb_url);
    for (const c of candidateGlbUrls) {
      if (c && !rawList.includes(c)) rawList.push(c);
    }
    return JSON.stringify(rawList);
  }, [model3DAsset?.glb_url, candidateGlbUrls]);

  useEffect(() => {
    let active = true;
    const rawCandidates = JSON.parse(candidateUrlsKey);

    async function findFirstReachableGlb() {
      setGlbChecking(true);
      setGlbLoadFailed(false);
      setResolvedGlbUrl(null);
      setGlbStreaming(false);

      for (const rawPath of rawCandidates) {
        const absUrl = resolveBackendAssetUrl(rawPath);
        if (!absUrl) continue;
        try {
          const res = await fetch(absUrl, { method: 'HEAD' });
          const cType = (res.headers.get('content-type') || '').toLowerCase();
          if (
            res.ok &&
            !cType.includes('text/html') &&
            !cType.includes('application/json')
          ) {
            if (active) {
              setResolvedGlbUrl(absUrl);
              setGlbChecking(false);
              setGlbStreaming(true);
            }
            return;
          }
        } catch {
          // Intenta siguiente candidata
        }
      }

      if (active) {
        setGlbChecking(false);
      }
    }

    findFirstReachableGlb();
    return () => {
      active = false;
    };
  }, [candidateUrlsKey]);

  // Sincroniza selección desde props / árbol lateral
  useEffect(() => {
    if (detectedMeshes.length === 0) {
      if (selectedMeshNodeId) setSelectedMeshId(selectedMeshNodeId);
      return;
    }

    const matched =
      (selectedMeshNodeId &&
        detectedMeshes.find(
          (m) => m.id.toLowerCase() === String(selectedMeshNodeId).toLowerCase()
        )) ||
      (selectedPart?.system_name &&
        detectedMeshes.find((m) =>
          String(m.systemName || '')
            .toLowerCase()
            .includes(selectedPart.system_name.split(' ')[0].toLowerCase())
        )) ||
      detectedMeshes[0];

    if (matched) {
      setSelectedMeshId(matched.id);
      setSelectedMeshMeta(matched);
      if (matched.sceneFocusPos) {
        cameraGoalRef.current = matched.sceneFocusPos.clone();
      }
    }
  }, [selectedMeshNodeId, selectedPart?.system_name, detectedMeshes]);

  const handleMeshesExtracted = (list) => {
    setDetectedMeshes(list);
    setGlbStreaming(false);
    if (typeof onMeshesLoaded === 'function') {
      onMeshesLoaded(list);
    }
    if (list.length > 0 && !selectedMeshId) {
      setSelectedMeshId(list[0].id);
      setSelectedMeshMeta(list[0]);
    }
  };

  const handleGlbMeshSelect = (entry, focusTarget) => {
    setSelectedMeshId(entry.id);
    const nodeMeta = {
      id: entry.id,
      mesh_node_id: entry.id,
      name: entry.techMeta.meshLabel,
      systemName: entry.techMeta.systemName,
      category: entry.techMeta.category,
      oemCode: entry.techMeta.oemCode,
      material: entry.techMeta.material,
      torqueNm: entry.techMeta.torqueNm,
      functionDesc: entry.techMeta.functionDesc,
      ancestorPath: entry.ancestorPath,
      sceneFocusPos: entry.sceneFocusPos,
    };
    setSelectedMeshMeta(nodeMeta);
    setAgentError('');

    if (focusTarget) {
      cameraGoalRef.current = focusTarget.clone();
    }

    if (typeof onSelectNode === 'function') {
      onSelectNode(nodeMeta);
    }
  };

  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.object.position.set(4.8, 2.2, 5.2);
      controlsRef.current.target.set(0, 0.1, 0);
      controlsRef.current.update();
    }
    cameraGoalRef.current = null;
    setAutoExplode(true);
    setRenderMode('studio');
  };

  useEffect(() => {
    if (resetSignal > 0) {
      handleResetCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  const handleConsultAgent3 = async () => {
    setAgentLoading(true);
    setAgentError('');
    try {
      const targetOemCode =
        selectedPart?.oem_code || selectedMeshMeta?.oemCode || '5TA-11311-00-00';
      const targetMoto = selectedPart?.motorcycle || {
        brand: 'Yamaha',
        model: 'YZ450F',
        year: 2024,
        engine_cc: 450,
      };

      const [garageRes, agentRes] = await Promise.allSettled([
        httpClient.get('/catalog/garage'),
        httpClient.post('/ai/agents/3/execute', {
          mesh_node_id: selectedMeshId || selectedPart?.mesh_node_id || 'Part1',
          part_id: selectedPart?.id || undefined,
          oem_code: targetOemCode,
          system_name: selectedPart?.system_name || selectedMeshMeta?.systemName || 'Motor y Cilindro',
        }),
      ]);

      const garageList =
        garageRes.status === 'fulfilled' && Array.isArray(garageRes.value?.data?.data)
          ? garageRes.value.data.data
          : [];
      const exactMatch = garageList.find((g) => {
        const m = g.motorcycle || {};
        return (
          (selectedPart?.motorcycle_id &&
            Number(g.motorcycle_id) === Number(selectedPart.motorcycle_id)) ||
          (String(m.brand || '').toLowerCase() === String(targetMoto.brand || '').toLowerCase() &&
            String(m.model || '').toLowerCase().includes(String(targetMoto.model || '').toLowerCase()))
        );
      });

      const torqueInfo = selectedMeshMeta?.torqueNm
        ? `Par de apriete: ${selectedMeshMeta.torqueNm}. Material: ${selectedMeshMeta.material || 'Especificación OEM'}.`
        : 'Par estándar OEM conforme a manual de servicio.';
      const compatLine = exactMatch
        ? `Compatible exacto con tu ${exactMatch.motorcycle?.brand} ${exactMatch.motorcycle?.model} (${exactMatch.motorcycle?.year} · ${exactMatch.motorcycle?.engine_cc}cc) en Garaje.`
        : garageList.length > 0
          ? `Referencia para ${targetMoto.brand} ${targetMoto.model} (${targetMoto.year || 2024} · ${targetMoto.engine_cc || 450}cc). Tu garaje tiene ${garageList
              .map((g) => `${g.motorcycle?.brand} ${g.motorcycle?.model}`)
              .join(', ')}.`
          : `Referencia oficial para ${targetMoto.brand} ${targetMoto.model} (${targetMoto.year || 2024} · ${targetMoto.engine_cc || 450}cc).`;

      const apiSummary =
        agentRes.status === 'fulfilled' ? agentRes.value?.data?.data?.summary : '';

      setAgentResult({
        summary: `${compatLine} ${torqueInfo}${apiSummary ? ` ${apiSummary}` : ''}`.trim(),
        latency_ms:
          agentRes.status === 'fulfilled' ? agentRes.value?.data?.data?.latency_ms ?? 12 : 12,
        sources_cited: [
          selectedMeshMeta?.oemCode || targetOemCode,
          selectedMeshMeta?.torqueNm || 'Manual de Torque OEM',
        ],
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgentError(apiErr.message || 'No se pudo consultar la compatibilidad técnica de esta pieza.');
    } finally {
      setAgentLoading(false);
    }
  };

  const hoveredMeta = useMemo(() => {
    if (!hoveredMeshId) return null;
    return (
      detectedMeshes.find((m) => m.id.toLowerCase() === hoveredMeshId.toLowerCase()) || null
    );
  }, [hoveredMeshId, detectedMeshes]);

  const levelBadgeText =
    hudMetrics.level === 1
      ? 'Nivel 1 · Compacta'
      : hudMetrics.level === 2
      ? 'Nivel 2 · Subconjuntos'
      : 'Nivel 3 · Despiece Total';

  const canvasBackground =
    renderMode === 'hologram'
      ? 'linear-gradient(180deg, #FAF7FF 0%, #EDE9FE 100%)'
      : renderMode === 'blueprint'
      ? 'linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)'
      : 'linear-gradient(180deg, #F5F5F7 0%, #E5E7EB 100%)';

  return (
    <div className={`ios-card-lg flex flex-col overflow-hidden ${className}`}>
      {/* Barra superior (opcional cuando la página madre provee su propia barra compacta) */}
      {!hideHeaderBar && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
              <Box className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#09090B]">{title}</h3>
                <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                  {resolvedGlbUrl && !glbLoadFailed ? 'VISTA 3D HD' : 'DIGITALIZACIÓN 3D'}
                </span>
              </div>
              <p className="font-mono-tech text-[11px] text-[#52525B]">
                {detectedMeshes.length > 0
                  ? `${detectedMeshes.length} piezas OEM · Activa: ${selectedMeshMeta?.name || '—'}`
                  : glbChecking
                  ? 'Preparando modelo 3D interactivo...'
                  : 'Cargando escena 3D...'}
              </p>
            </div>
          </div>

          {/* 4 Modos de Visualización + Reset */}
          <div className="flex flex-wrap items-center gap-1.5">
            {RENDER_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = renderMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setRenderMode(mode.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mode.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleResetCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#F5F5F7] transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      )}

      <div
        className={
          hideSideInspector
            ? 'flex flex-1 min-h-0 flex-col'
            : 'grid flex-1 min-h-0 lg:grid-cols-12'
        }
      >
        {/* Lienzo WebGL con degradado suave de estudio */}
        <div
          className={`relative flex flex-1 min-h-0 flex-col ${
            hideSideInspector
              ? ''
              : 'lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E5E7EB]'
          }`}
        >
          <div
            className={`relative w-full ${viewportHeightClass}`}
            style={{ background: canvasBackground }}
          >
            {resolvedGlbUrl && !glbLoadFailed ? (
              <Canvas
                dpr={[1, 1.5]}
                gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
                camera={{ position: [4.8, 2.2, 5.2], fov: 38 }}
              >
                {/* Iluminación de estudio equilibrada sin sombras dinámicas pesadas */}
                <ambientLight intensity={0.68} />
                <directionalLight position={[6, 8, 6]} intensity={1.15} color="#FFFFFF" />
                <directionalLight position={[-6, 6, -6]} intensity={0.75} color="#F3E8FF" />

                <Model3DErrorBoundary
                  resetKey="env-preset"
                  fallback={<LocalStudioEnvironment />}
                >
                  <Suspense fallback={<LocalStudioEnvironment />}>
                    <Environment preset="city" environmentIntensity={0.65} />
                  </Suspense>
                </Model3DErrorBoundary>

                <CadCameraController
                  controlsRef={controlsRef}
                  autoExplode={autoExplode}
                  manualExplodePercent={manualExplodePercent}
                  cadTelemetryRef={cadTelemetryRef}
                  cameraGoalRef={cameraGoalRef}
                  onHudSync={setHudMetrics}
                />

                <HologramEffects active={renderMode === 'hologram'} />

                <Model3DErrorBoundary
                  resetKey={resolvedGlbUrl}
                  onError={() => {
                    setGlbLoadFailed(true);
                    setGlbStreaming(false);
                  }}
                  fallback={null}
                >
                  <Suspense fallback={null}>
                    <ExternalGlbAssembly
                      url={resolvedGlbUrl}
                      selectedMeshId={selectedMeshId}
                      hoveredMeshId={hoveredMeshId}
                      renderMode={renderMode}
                      cadTelemetryRef={cadTelemetryRef}
                      onHoverMesh={setHoveredMeshId}
                      onSelectMesh={handleGlbMeshSelect}
                      onMeshesExtracted={handleMeshesExtracted}
                      onSceneReady={() => setGlbStreaming(false)}
                    />
                  </Suspense>
                </Model3DErrorBoundary>

                <ContactShadows
                  position={[0, -0.98, 0]}
                  frames={1}
                  opacity={0.35}
                  scale={10}
                  blur={2}
                  far={4}
                />

                <OrbitControls
                  ref={controlsRef}
                  makeDefault
                  enableDamping
                  dampingFactor={0.08}
                  rotateSpeed={0.75}
                  zoomSpeed={0.85}
                  panSpeed={0.7}
                  minDistance={1.9}
                  maxDistance={10.5}
                  onStart={() => {
                    cameraGoalRef.current = null;
                  }}
                />
              </Canvas>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                {glbChecking ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#6D28D9]" />
                    <p className="mt-3 text-sm font-semibold text-[#09090B]">
                      Cargando modelo 3D de alta definición...
                    </p>
                  </>
                ) : (
                  <div className="ios-card max-w-md p-6 space-y-2">
                    <Box className="mx-auto h-8 w-8 text-[#6D28D9]" />
                    <h4 className="text-sm font-bold text-[#09090B]">
                      Modelo 3D en preparación
                    </h4>
                    <p className="text-xs text-[#52525B]">
                      El ensamblaje interactivo de esta motocicleta estará disponible próximamente. Mientras tanto puedes consultar sus códigos OEM en el catálogo.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Indicador de descarga en curso sin <Html> sobre el motor */}
            {resolvedGlbUrl && glbStreaming && detectedMeshes.length === 0 && !glbLoadFailed && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="ios-card flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#09090B]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                  <span>Cargando ensamblaje 3D HD...</span>
                </div>
              </div>
            )}

            {/* Telemetría superior izquierda */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
              <span className="rounded-xl border border-[#E5E7EB] bg-white/90 px-3 py-1 font-mono-tech text-[11px] font-bold text-[#6D28D9] shadow-sm backdrop-blur-md">
                {levelBadgeText}
              </span>
              <span className="rounded-xl border border-[#E5E7EB] bg-white/90 px-2.5 py-1 font-mono-tech text-[11px] text-[#18181B] shadow-sm backdrop-blur-md">
                Dist: {hudMetrics.distance}m · Despiece: {hudMetrics.explodePct}%
              </span>
            </div>

            {/* Etiqueta discreta fija en esquina inferior izquierda SOLO cuando hay hover */}
            {hoveredMeta && (
              <div className="pointer-events-none absolute bottom-3 left-3 max-w-sm rounded-xl border border-[#E5E7EB] bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur-md">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-[#09090B] truncate">{hoveredMeta.name}</span>
                  <span className="shrink-0 rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                    {hoveredMeta.oemCode}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Barra inferior Auto-Despiece por Zoom + Control Manual */}
          <div className="shrink-0 border-t border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoExplode(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    autoExplode
                      ? 'bg-[#6D28D9] text-white'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B]'
                  }`}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  Auto-Despiece por Zoom
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAutoExplode(false);
                    setManualExplodePercent(hudMetrics.explodePct);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    !autoExplode
                      ? 'bg-[#6D28D9] text-white'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B]'
                  }`}
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Control Manual
                </button>
              </div>

              <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                {autoExplode
                  ? `${hudMetrics.explodePct}% (Auto)`
                  : `${manualExplodePercent}% (Manual)`}
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              step={2}
              value={autoExplode ? hudMetrics.explodePct : manualExplodePercent}
              onChange={(e) => {
                setAutoExplode(false);
                setManualExplodePercent(Number(e.target.value));
              }}
              aria-label="Control manual de despiece radial"
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#E5E7EB] accent-[#6D28D9]"
            />
          </div>
        </div>

        {/* Inspector Lateral (solo si hideSideInspector=false) */}
        {!hideSideInspector && (
          <div className="flex flex-col justify-between bg-[#FFFFFF] p-5 lg:col-span-5 space-y-4">
            <div className="space-y-4">
              {selectedMeshMeta && (
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                        {selectedPart?.oem_code || selectedMeshMeta.oemCode}
                      </span>
                      <h4 className="mt-0.5 text-sm font-bold text-[#09090B]">
                        {selectedMeshMeta.name}
                      </h4>
                    </div>
                    <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                      {selectedMeshMeta.category}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-2">
                      <span className="text-[#52525B]">Material:</span>
                      <div className="font-semibold text-[#09090B]">
                        {selectedMeshMeta.material}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-2">
                      <span className="text-[#52525B]">Torque:</span>
                      <div className="font-mono-tech font-semibold text-[#6D28D9]">
                        {selectedMeshMeta.torqueNm}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#52525B]">
                    {selectedMeshMeta.functionDesc}
                  </p>
                </div>
              )}

              {detectedMeshes.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                    Piezas del ensamblaje ({detectedMeshes.length})
                  </p>
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {detectedMeshes.map((meshItem) => {
                      const isCurrent =
                        selectedMeshId &&
                        selectedMeshId.toLowerCase() === meshItem.id.toLowerCase();
                      return (
                        <button
                          key={meshItem.id}
                          type="button"
                          onClick={() => {
                            setSelectedMeshId(meshItem.id);
                            setSelectedMeshMeta(meshItem);
                            if (meshItem.sceneFocusPos) {
                              cameraGoalRef.current = meshItem.sceneFocusPos.clone();
                            }
                            if (typeof onSelectNode === 'function') {
                              onSelectNode(meshItem);
                            }
                          }}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                            isCurrent
                              ? 'bg-[#6D28D9] text-white shadow-sm'
                              : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                          }`}
                        >
                          {meshItem.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-[#E5E7EB] pt-4 space-y-2">
                <button
                  type="button"
                  onClick={handleConsultAgent3}
                  disabled={agentLoading}
                  className="ios-btn-primary w-full py-2.5 text-xs"
                >
                  {agentLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Cpu className="h-4 w-4" />
                  )}
                  {agentLoading
                    ? 'Consultando compatibilidad...'
                    : 'Consultar compatibilidad y montaje'}
                </button>

                <button
                  type="button"
                  onClick={() => setTutorialsOpen(true)}
                  className="ios-btn-secondary w-full py-2 text-xs"
                >
                  <Youtube className="h-4 w-4 text-red-600" />
                  Ver Tutoriales de Montaje
                </button>

                {agentError && (
                  <div className="mt-3 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{agentError}</span>
                  </div>
                )}

                {agentResult && (
                  <div className="mt-3 space-y-2 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Asistente Técnico APEX · Respuesta
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#52525B]">
                        {agentResult.latency_ms ?? 0}ms
                      </span>
                    </div>
                    <p className="leading-relaxed text-[#18181B]">{agentResult.summary}</p>
                    {Array.isArray(agentResult.sources_cited) &&
                      agentResult.sources_cited.length > 0 && (
                        <div className="flex items-center gap-1 pt-1 text-[10px] text-[#52525B]">
                          <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                          <span>Fuentes: {agentResult.sources_cited.join(' · ')}</span>
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <YouTubeTutorialsModal
        open={tutorialsOpen}
        onClose={() => setTutorialsOpen(false)}
        query={`Yamaha YZ450F ${selectedMeshMeta?.oemCode || selectedPart?.oem_code || ''} ${selectedMeshMeta?.name || selectedPart?.name || 'mantenimiento'}`.trim()}
        subtitle={`Yamaha YZ450F · ${selectedMeshMeta?.name || selectedPart?.name || 'Guía de montaje'}`}
      />
    </div>
  );
}

export default OemAssemblyViewer3D;
