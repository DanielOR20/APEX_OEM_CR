import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Html,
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
} from 'lucide-react';
import { API_BASE_URL, extractApiError, httpClient } from '../api/httpClient';

const RENDER_MODES = [
  { id: 'studio', label: 'Studio PBR', icon: Layers },
  { id: 'hologram', label: 'Holograma CAD', icon: Scan },
  { id: 'xray', label: 'Rayos X', icon: Eye },
  { id: 'blueprint', label: 'Blueprint', icon: Grid },
];

export const DEFAULT_STAR_GLB_CANDIDATES = [
  '/uploads/models3d/yamaha_yz450f.glb',
  '/uploads/models3d/Yamaha%20YZ%20450F.glb',
];

export function resolveBackendAssetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return rawUrl.startsWith('/') ? `${backendOrigin}${rawUrl}` : `${backendOrigin}/${rawUrl}`;
}

/**
 * Clasifica inteligentemente cada sub-malla del .glb real por nombre, jerarquía ancestral,
 * centroide normalizado respecto al centro del modelo y propiedades PBR originales.
 */
function inferGlbMeshTechnicalMetadata({
  nodeName,
  ancestorPath,
  normCentroid,
  meshSize,
  origMaterial,
  index,
}) {
  const lower = `${ancestorPath} ${nodeName}`.toLowerCase();
  const matName = String(origMaterial?.name || '').trim();
  const roughness = Number(origMaterial?.roughness ?? 0.45);
  const metalness = Number(origMaterial?.metalness ?? 0.4);

  const colorObj = origMaterial?.color;
  const lum = colorObj ? colorObj.r * 0.299 + colorObj.g * 0.587 + colorObj.b * 0.114 : 0.5;
  const isBluePlastic =
    colorObj && colorObj.b > 0.35 && colorObj.b > colorObj.r * 1.35 && metalness < 0.4;

  // Coordenadas normalizadas aproximadas [-1, 1] tras centrar el modelo
  const { x: nx, y: ny, z: nz } = normCentroid;
  const maxExt = Math.max(meshSize.x, meshSize.y, meshSize.z);
  const minExt = Math.min(meshSize.x, meshSize.y, meshSize.z);

  if (lower.includes('fox_helmet') || lower.includes('helmet') || /^part1[4-8]/.test(nodeName.toLowerCase())) {
    return {
      systemName: 'Equipamiento Piloto',
      category: 'Accesorio MX',
      oemCode: `FOX-V3-${14 + (index % 5)}`,
      material: metalness > 0.5 ? 'Policarbonato / Fijación Inox' : 'Compuesto Fibra Carbono / EPS',
      torqueNm: 'Visera 3 Nm',
      functionDesc: 'Elemento de protección craneal Fox Racing incluido en la escena de estudio.',
      meshLabel: `Casco Fox · ${nodeName}`,
    };
  }

  if (lower.includes('disc') || lower.includes('rotor')) {
    return {
      systemName: 'Frenos y Discos',
      category: 'Frenos',
      oemCode: '5XC-2581T-G0-00',
      material: 'Acero Inoxidable SUS420',
      torqueNm: '14 Nm + Loctite 243',
      functionDesc: 'Disco de freno ventilado de alta disipación térmica.',
      meshLabel: `Disco de Freno (${nodeName})`,
    };
  }

  if (lower.includes('caliper') || lower.includes('brake')) {
    return {
      systemName: 'Frenos y Discos',
      category: 'Frenos',
      oemCode: '5XC-2580T-G0-00',
      material: 'Aluminio Monobloque 6082-T6',
      torqueNm: 'Pernos anclaje 25 Nm',
      functionDesc: 'Mordaza hidráulica de doble pistón flotante OEM Nissin/Yamaha.',
      meshLabel: `Caliper / Sistema Freno (${nodeName})`,
    };
  }

  if (lower.includes('bolt') || lower.includes('screw') || lower.includes('nut') || maxExt < 0.14) {
    return {
      systemName: 'Fijaciones OEM',
      category: 'Tornillería / Micro',
      oemCode: `90105-08${140 + (index % 50)}-00`,
      material: 'Acero Cromoly Grado 10.9',
      torqueNm: '10 - 25 Nm (según M6/M8)',
      functionDesc: 'Elemento de fijación estructural de precisión OEM.',
      meshLabel: `Micro-Componente / Fijación (${nodeName})`,
    };
  }

  // Heurística geométrica/espacial + material para las sub-mallas Part1..Part13 de YZ450F
  if (lum < 0.16 && roughness > 0.55 && (Math.abs(nz) > 0.32 || Math.abs(nx) > 0.32)) {
    return {
      systemName: 'Ruedas y Neumáticos',
      category: 'Neumático / Hule',
      oemCode: nz > 0 ? 'YZF-TIRE-FR-21' : 'YZF-TIRE-RR-19',
      material: 'Hule Vulcanizado Compuesto NBR',
      torqueNm: 'Presión 12 - 14 PSI · Eje 105 Nm',
      functionDesc: 'Neumático off-road MX con carcasa reforzada y tacos direccionales.',
      meshLabel: `Neumático / Hule (${nodeName})`,
    };
  }

  if (metalness > 0.55 && minExt < 0.08 && Math.abs(ny) < 0.25 && (Math.abs(nz) > 0.25 || Math.abs(nx) > 0.25)) {
    return {
      systemName: 'Frenos y Discos',
      category: 'Disco / Rotor',
      oemCode: '5XC-2581T-G0-00',
      material: 'Acero Inoxidable SUS420',
      torqueNm: '14 Nm + Loctite 243',
      functionDesc: 'Rotor metálico de frenado con perforaciones de autolimpieza.',
      meshLabel: `Disco / Aro Metálico (${nodeName})`,
    };
  }

  if (ny > 0.22 && isBluePlastic) {
    return {
      systemName: 'Chasis y Carrocería',
      category: 'Plásticos Racing',
      oemCode: 'B2W-21511-00-00',
      material: 'Polipropileno Yamaha Racing Flex',
      torqueNm: 'Tornillos M6 · 7 Nm',
      functionDesc: 'Careta / guardabarros aerodinámico Yamaha YZ Racing Blue.',
      meshLabel: `Careta Racing Blue (${nodeName})`,
    };
  }

  if (Math.abs(nx) < 0.28 && Math.abs(nz) < 0.28 && ny < 0.25 && ny > -0.45) {
    return {
      systemName: 'Motor y Cilindro',
      category: 'Motor DOHC 4T',
      oemCode: index % 2 === 0 ? '5TA-11311-00-00' : '1SL-11631-00-00',
      material: metalness > 0.5 ? 'Aluminio 7075-T6 + Nikasil' : 'Aleación Magnesio / Cárter',
      torqueNm: 'Culata 35 Nm / Tapa Embrague 10 Nm',
      functionDesc: 'Conjunto motriz 4T DOHC de culata invertida y alta eficiencia volumétrica.',
      meshLabel: `Núcleo Motor DOHC (${nodeName})`,
    };
  }

  if (ny > -0.1 && (nz > 0.18 || nx > 0.18) && metalness > 0.45) {
    return {
      systemName: 'Suspensión WP/KYB',
      category: 'Horquilla KYB',
      oemCode: 'B2W-23102-00-00',
      material: 'Aluminio Hard-Anodized + Retén NBR',
      torqueNm: 'Tija sup. 17 Nm / inf. 12 Nm',
      functionDesc: 'Conjunto telescópico invertido KYB con cartucho hidráulico presurizado.',
      meshLabel: `Suspensión Delantera KYB (${nodeName})`,
    };
  }

  if (metalness > 0.5 && ny > -0.25 && (nz < -0.15 || nx < -0.15)) {
    return {
      systemName: 'Escape / Transmisión',
      category: 'Escape / Basculante',
      oemCode: 'B2W-14610-00-00',
      material: 'Titanio Grado 5 / Aluminio 7003',
      torqueNm: 'Brida 12 Nm / Pivote 100 Nm',
      functionDesc: 'Subconjunto trasero de escape invertido / transmisión y basculante.',
      meshLabel: `Subconjunto Trasero (${nodeName})`,
    };
  }

  return {
    systemName: 'Chasis y Subconjuntos',
    category: matName || 'Componente OEM',
    oemCode: `B2W-OEM-${String(index).padStart(3, '0')}`,
    material: metalness > 0.55 ? 'Aluminio Billet / Acero Inox' : lum < 0.2 ? 'Polímero Técnico / NBR' : 'Compuesto Polimérico',
    torqueNm: '10 - 22 Nm (según manual servicio)',
    functionDesc: `Sub-malla geométrica "${nodeName}" extraída directamente del archivo .glb fotorrealista.`,
    meshLabel: `${nodeName}${matName ? ` (${matName})` : ''}`,
  };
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

function HologramEffects({ active }) {
  const ringRef = useRef();

  useFrame(({ clock }) => {
    if (!ringRef.current || !active) return;
    const t = clock.getElapsedTime();
    ringRef.current.position.y = Math.sin(t * 1.3) * 1.0 + 0.15;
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
}) {
  const gltf = useGLTF(url);
  const outerGroupRef = useRef();
  const meshRegistry = useRef(new Map());

  const { clonedScene, normScale, centerOffset, detectedNodesList } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.updateMatrixWorld(true);

    // Excluye temporalmente Fox_Helmet al calcular centro principal de la moto si está presente,
    // o usa la escena completa si no hay casco
    const bikeNode = clone.getObjectByName('Yamaha_YZ_450F');
    const centerBox = new THREE.Box3().setFromObject(bikeNode || clone);
    const fullBox = new THREE.Box3().setFromObject(clone);

    const refBox = centerBox.isEmpty() ? fullBox : centerBox;
    const refCenter = refBox.getCenter(new THREE.Vector3());
    const refSize = refBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(refSize.x, refSize.y, refSize.z, 0.001);
    const scale = 3.85 / maxDim;

    meshRegistry.current.clear();
    const extractedList = [];
    let idx = 0;

    clone.traverse((child) => {
      if (!child.isMesh) return;
      idx += 1;

      const nodeId = child.name || `glb_mesh_${idx}`;
      // Construye ruta de ancestros para distinguir subconjuntos (ej. Yamaha_YZ_450F vs Fox_Helmet)
      const ancestors = [];
      let p = child.parent;
      while (p && p !== clone) {
        if (p.name) ancestors.push(p.name);
        p = p.parent;
      }
      const ancestorPath = ancestors.reverse().join(' / ');

      // Bounding box real de esta sub-malla en coordenadas de la escena sin normalizar
      const meshBox = new THREE.Box3().setFromObject(child);
      const meshWorldCenter = meshBox.getCenter(new THREE.Vector3());
      const meshSize = meshBox.getSize(new THREE.Vector3()).multiplyScalar(scale);

      const relVec = meshWorldCenter.clone().sub(refCenter);
      const normCentroid = {
        x: relVec.x / Math.max(refSize.x * 0.5, 0.001),
        y: relVec.y / Math.max(refSize.y * 0.5, 0.001),
        z: relVec.z / Math.max(refSize.z * 0.5, 0.001),
      };

      // Vector radial desde el centro de gravedad de la moto hacia afuera
      const radialDir = relVec.clone();
      if (radialDir.lengthSq() < 0.0001) {
        radialDir.set((idx % 3) - 1, 0.6, ((idx + 1) % 3) - 1);
      }
      radialDir.normalize();

      // Desplazamiento compensado en el espacio local de child.parent (compensa scale 0.01 & rotaciones Blender)
      let localRadialStep = radialDir.clone();
      if (child.parent) {
        child.parent.updateMatrixWorld(true);
        const worldDelta = radialDir.clone().divideScalar(scale);
        const pOrigin = child.parent.worldToLocal(refCenter.clone());
        const pMoved = child.parent.worldToLocal(refCenter.clone().add(worldDelta));
        localRadialStep = pMoved.sub(pOrigin);
      }

      // Clona material PBR HD original para resaltado individual sin afectar otras piezas
      const rawMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const clonedOrigMat = rawMat ? rawMat.clone() : new THREE.MeshStandardMaterial({ color: '#D4D4D8' });

      const techMeta = inferGlbMeshTechnicalMetadata({
        nodeName: nodeId,
        ancestorPath,
        normCentroid,
        meshSize,
        origMaterial: clonedOrigMat,
        index: idx,
      });

      // Posición final esperada en escena para auto-focus de cámara
      const sceneFocusPos = meshWorldCenter
        .clone()
        .sub(refCenter)
        .multiplyScalar(scale)
        .add(new THREE.Vector3(0, 0.1, 0));

      const entry = {
        id: nodeId,
        uuid: child.uuid,
        ancestorPath,
        origLocalPos: child.position.clone(),
        localRadialStep,
        radialDir,
        sceneFocusPos,
        clonedOrigMat,
        techMeta,
        explodeMagnitude: ancestorPath.includes('Fox_Helmet') ? 1.55 : 0.95,
      };

      meshRegistry.current.set(child.uuid, entry);
      child.material = clonedOrigMat;
      child.castShadow = true;
      child.receiveShadow = true;

      extractedList.push({
        id: nodeId,
        mesh_node_id: nodeId,
        name: techMeta.meshLabel,
        systemName: techMeta.systemName,
        category: techMeta.category,
        oemCode: techMeta.oemCode,
        material: techMeta.material,
        torqueNm: techMeta.torqueNm,
        functionDesc: techMeta.functionDesc,
        ancestorPath,
        sceneFocusPos,
      });
    });

    const offset = refCenter.clone().multiplyScalar(-scale).add(new THREE.Vector3(0, 0.1, 0));
    return {
      clonedScene: clone,
      normScale: scale,
      centerOffset: offset,
      detectedNodesList: extractedList,
    };
  }, [gltf]);

  useEffect(() => {
    if (typeof onMeshesExtracted === 'function') {
      onMeshesExtracted(detectedNodesList);
    }
  }, [detectedNodesList, onMeshesExtracted]);

  // Aplica los 4 modos de renderizado CAD preservando texturas PBR HD en studio
  useEffect(() => {
    const modeMaterialsToDispose = [];

    clonedScene.traverse((child) => {
      if (!child.isMesh) return;
      const entry = meshRegistry.current.get(child.uuid);
      if (!entry) return;

      const isSelected =
        selectedMeshId && entry.id.toLowerCase() === selectedMeshId.toLowerCase();
      const isHovered =
        hoveredMeshId && entry.id.toLowerCase() === hoveredMeshId.toLowerCase();

      if (renderMode === 'studio') {
        const mat = entry.clonedOrigMat;
        if (mat.emissive) {
          mat.emissive.set(isSelected ? '#9D00FF' : isHovered ? '#6D28D9' : '#000000');
          mat.emissiveIntensity = isSelected ? 0.55 : isHovered ? 0.25 : 0;
        }
        mat.transparent = false;
        mat.opacity = 1;
        mat.wireframe = false;
        child.material = mat;
      } else if (renderMode === 'hologram') {
        const holoMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#FFFFFF' : isHovered ? '#E9D5FF' : '#9D00FF',
          emissive: '#6D28D9',
          emissiveIntensity: isSelected ? 0.95 : isHovered ? 0.7 : 0.45,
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
          color: isSelected ? '#9D00FF' : entry.clonedOrigMat.color || '#94A3B8',
          emissive: isSelected ? '#6D28D9' : '#000000',
          emissiveIntensity: isSelected ? 0.5 : 0,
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
          emissive: isSelected ? '#9D00FF' : '#000000',
          emissiveIntensity: isSelected ? 0.35 : 0,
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

  // Despiece radial automático por zoom usando vector local compensado
  useFrame(() => {
    const p = cadTelemetryRef.current.progress;
    clonedScene.traverse((child) => {
      if (!child.isMesh) return;
      const entry = meshRegistry.current.get(child.uuid);
      if (!entry) return;
      child.position
        .copy(entry.origLocalPos)
        .addScaledVector(entry.localRadialStep, p * entry.explodeMagnitude);
    });
  });

  const hoveredEntry = useMemo(() => {
    if (!hoveredMeshId) return null;
    for (const entry of meshRegistry.current.values()) {
      if (entry.id.toLowerCase() === hoveredMeshId.toLowerCase()) return entry;
    }
    return null;
  }, [hoveredMeshId]);

  const selectedEntry = useMemo(() => {
    if (!selectedMeshId) return null;
    for (const entry of meshRegistry.current.values()) {
      if (entry.id.toLowerCase() === selectedMeshId.toLowerCase()) return entry;
    }
    return null;
  }, [selectedMeshId]);

  const badgeEntry = hoveredEntry || selectedEntry;

  return (
    <group ref={outerGroupRef} position={centerOffset} scale={[normScale, normScale, normScale]}>
      <primitive
        object={clonedScene}
        onClick={(e) => {
          e.stopPropagation();
          const entry = meshRegistry.current.get(e.object?.uuid);
          if (entry) {
            const wp = new THREE.Vector3();
            e.object.getWorldPosition(wp);
            const focusTarget = entry.sceneFocusPos
              .clone()
              .addScaledVector(entry.radialDir, cadTelemetryRef.current.progress * entry.explodeMagnitude);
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

      {badgeEntry && (
        <Html
          position={[
            badgeEntry.sceneFocusPos.x / normScale - centerOffset.x / normScale,
            (badgeEntry.sceneFocusPos.y + 0.45) / normScale - centerOffset.y / normScale,
            badgeEntry.sceneFocusPos.z / normScale - centerOffset.z / normScale,
          ]}
          center
          distanceFactor={7}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded-2xl border border-[#9D00FF]/45 bg-white/95 px-3 py-1.5 shadow-ios-island backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                {badgeEntry.techMeta.oemCode}
              </span>
              <span className="rounded-full bg-[#F3E8FF] px-1.5 py-0.5 text-[9px] font-semibold text-[#6D28D9]">
                {badgeEntry.techMeta.material}
              </span>
            </div>
            <div className="text-[11px] font-bold text-[#09090B]">
              {badgeEntry.techMeta.meshLabel}
            </div>
          </div>
        </Html>
      )}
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

    if (cameraGoalRef.current?.active) {
      controls.target.lerp(cameraGoalRef.current.target, Math.min(1, delta * 5.5));
      if (controls.target.distanceTo(cameraGoalRef.current.target) < 0.03) {
        cameraGoalRef.current.active = false;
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

function GlbLoadingHud() {
  return (
    <Html center>
      <div className="ios-card flex items-center gap-2.5 whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-[#09090B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
        <span>Cargando modelo 3D HD (.glb) e indexando sub-mallas...</span>
      </div>
    </Html>
  );
}

export function OemAssemblyViewer3D({
  title = 'Estudio 3D CAD · Modelo Real .GLB',
  selectedMeshNodeId = null,
  selectedPart = null,
  model3DAsset = null,
  candidateGlbUrls = DEFAULT_STAR_GLB_CANDIDATES,
  onSelectNode,
  onMeshesLoaded,
  hideSideInspector = false,
  viewportHeightClass = 'h-[420px] sm:h-[500px]',
  className = '',
}) {
  const controlsRef = useRef();
  const cadTelemetryRef = useRef({ progress: 0, distance: 6.8, level: 1 });
  const cameraGoalRef = useRef({ target: new THREE.Vector3(0, 0.1, 0), active: false });

  const [resolvedGlbUrl, setResolvedGlbUrl] = useState(null);
  const [glbChecking, setGlbChecking] = useState(true);
  const [glbLoadFailed, setGlbLoadFailed] = useState(false);
  const [detectedMeshes, setDetectedMeshes] = useState([]);

  const [selectedMeshId, setSelectedMeshId] = useState(selectedMeshNodeId || null);
  const [selectedMeshMeta, setSelectedMeshMeta] = useState(null);
  const [hoveredMeshId, setHoveredMeshId] = useState(null);

  const [autoExplode, setAutoExplode] = useState(true);
  const [manualExplodePercent, setManualExplodePercent] = useState(0);
  const [renderMode, setRenderMode] = useState('studio');
  const [hudMetrics, setHudMetrics] = useState({ distance: 6.8, explodePct: 0, level: 1 });

  // Agente 03 Contextual 3D
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState('');
  const [agentResult, setAgentResult] = useState(null);

  // Construye lista priorizada de URLs candidatas a verificar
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
            }
            return;
          }
        } catch {
          // Intenta siguiente URL candidata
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

  // Sincroniza selección externa (por ejemplo al hacer clic en el árbol jerárquico o prop)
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
        detectedMeshes.find(
          (m) =>
            !String(m.ancestorPath || '').includes('Fox_Helmet') &&
            String(m.systemName || '')
              .toLowerCase()
              .includes(selectedPart.system_name.split(' ')[0].toLowerCase())
        )) ||
      detectedMeshes.find((m) => !String(m.ancestorPath || '').includes('Fox_Helmet')) ||
      detectedMeshes[0];

    if (matched) {
      setSelectedMeshId(matched.id);
      setSelectedMeshMeta(matched);
      if (matched.sceneFocusPos) {
        cameraGoalRef.current = {
          target: matched.sceneFocusPos.clone(),
          active: true,
        };
      }
    }
  }, [selectedMeshNodeId, selectedPart?.system_name, detectedMeshes]);

  const handleMeshesExtracted = (list) => {
    setDetectedMeshes(list);
    if (typeof onMeshesLoaded === 'function') {
      onMeshesLoaded(list);
    }
    if (list.length > 0 && !selectedMeshId) {
      const firstBikeMesh =
        list.find((m) => !m.ancestorPath.includes('Fox_Helmet')) || list[0];
      setSelectedMeshId(firstBikeMesh.id);
      setSelectedMeshMeta(firstBikeMesh);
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
      cameraGoalRef.current = {
        target: focusTarget.clone(),
        active: true,
      };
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
    cameraGoalRef.current.active = false;
    setAutoExplode(true);
    setRenderMode('studio');
  };

  const handleConsultAgent3 = async () => {
    setAgentLoading(true);
    setAgentError('');
    try {
      const { data } = await httpClient.post('/ai/agents/3/execute', {
        mesh_node_id: selectedMeshId || selectedPart?.mesh_node_id || 'Part1',
        part_id: selectedPart?.id || undefined,
        oem_code: selectedPart?.oem_code || selectedMeshMeta?.oemCode || '5TA-11311-00-00',
        system_name: selectedPart?.system_name || selectedMeshMeta?.systemName || 'Motor y Cilindro',
      });
      setAgentResult(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgentError(apiErr.message || 'No se pudo consultar al Asistente Contextual 3D (Agente 03).');
    } finally {
      setAgentLoading(false);
    }
  };

  const levelBadgeText =
    hudMetrics.level === 1
      ? 'Nivel 1 · Compacta'
      : hudMetrics.level === 2
      ? 'Nivel 2 · Subconjuntos'
      : 'Nivel 3 · God’s Eye Despiece Total';

  return (
    <div className={`ios-card-lg overflow-hidden ${className}`}>
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#FFFFFF] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
            <Box className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#09090B]">{title}</h3>
              <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                {resolvedGlbUrl && !glbLoadFailed ? 'GLB FULL HD' : 'DIGITALIZACIÓN 3D'}
              </span>
            </div>
            <p className="font-mono-tech text-[11px] text-[#52525B]">
              {detectedMeshes.length > 0
                ? `${detectedMeshes.length} sub-mallas detectadas · Activa: ${selectedMeshId || '—'}`
                : glbChecking
                ? 'Verificando archivo .glb en el servidor...'
                : 'Modelo .glb no detectado aún'}
            </p>
          </div>
        </div>

        {/* 4 Modos CAD + Reset */}
        <div className="flex flex-wrap items-center gap-1.5">
          {RENDER_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = renderMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setRenderMode(mode.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#F5F5F7] transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className={hideSideInspector ? 'flex flex-col' : 'grid lg:grid-cols-12'}>
        {/* Canvas WebGL */}
        <div
          className={`relative flex flex-col bg-[#F5F5F7] ${
            hideSideInspector ? '' : 'lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E5E7EB]'
          }`}
        >
          <div className={`relative w-full ${viewportHeightClass}`}>
            {resolvedGlbUrl && !glbLoadFailed ? (
              <Canvas shadows camera={{ position: [4.8, 2.2, 5.2], fov: 38 }} dpr={[1, 2]}>
                <color
                  attach="background"
                  args={[
                    renderMode === 'hologram'
                      ? '#FAF7FF'
                      : renderMode === 'blueprint'
                      ? '#F8FAFC'
                      : '#F5F5F7',
                  ]}
                />
                <ambientLight intensity={0.78} />
                <directionalLight
                  position={[6, 9, 6]}
                  intensity={1.55}
                  castShadow
                  shadow-mapSize-width={1024}
                  shadow-mapSize-height={1024}
                />
                <directionalLight position={[-6, 5, -5]} intensity={0.65} color="#E9D5FF" />

                {/* Iluminación multipanel Apple Studio 100% local */}
                <Environment resolution={256}>
                  <group rotation={[-Math.PI / 3, 0, 1]}>
                    <Lightformer
                      form="rect"
                      intensity={2.6}
                      position={[0, 6, -5]}
                      scale={[12, 4, 1]}
                      color="#FFFFFF"
                    />
                    <Lightformer
                      form="circle"
                      intensity={1.5}
                      position={[-6, 3, 5]}
                      scale={4.5}
                      color="#F3E8FF"
                    />
                    <Lightformer
                      form="rect"
                      intensity={1.8}
                      position={[6, 2, 4]}
                      scale={[7, 3, 1]}
                      color="#FFFFFF"
                    />
                  </group>
                </Environment>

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
                  onError={() => setGlbLoadFailed(true)}
                  fallback={null}
                >
                  <Suspense fallback={<GlbLoadingHud />}>
                    <ExternalGlbAssembly
                      url={resolvedGlbUrl}
                      selectedMeshId={selectedMeshId}
                      hoveredMeshId={hoveredMeshId}
                      renderMode={renderMode}
                      cadTelemetryRef={cadTelemetryRef}
                      onHoverMesh={setHoveredMeshId}
                      onSelectMesh={handleGlbMeshSelect}
                      onMeshesExtracted={handleMeshesExtracted}
                    />
                  </Suspense>
                </Model3DErrorBoundary>

                <ContactShadows
                  position={[0, -0.98, 0]}
                  opacity={0.34}
                  scale={10}
                  blur={2.4}
                  far={4}
                />

                <OrbitControls
                  ref={controlsRef}
                  makeDefault
                  enableDamping
                  dampingFactor={0.08}
                  minDistance={1.9}
                  maxDistance={10.5}
                  onStart={() => {
                    cameraGoalRef.current.active = false;
                  }}
                />
              </Canvas>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                {glbChecking ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#6D28D9]" />
                    <p className="mt-3 text-sm font-semibold text-[#09090B]">
                      Conectando con almacenamiento 3D (`/uploads/models3d/`)...
                    </p>
                  </>
                ) : (
                  <div className="ios-card max-w-md p-6 space-y-2">
                    <Box className="mx-auto h-8 w-8 text-[#6D28D9]" />
                    <h4 className="text-sm font-bold text-[#09090B]">
                      Digitalización 3D `.glb` en curso
                    </h4>
                    <p className="text-xs text-[#52525B]">
                      Asegúrate de que el backend esté en ejecución en port 4000 con el archivo{' '}
                      <span className="font-mono-tech">yamaha_yz450f.glb</span> o{' '}
                      <span className="font-mono-tech">Yamaha YZ 450F.glb</span> dentro de{' '}
                      <span className="font-mono-tech">/uploads/models3d/</span>.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Telemetría God's Eye */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
              <span className="rounded-xl border border-[#E5E7EB] bg-white/90 px-3 py-1 font-mono-tech text-[11px] font-bold text-[#6D28D9] shadow-sm backdrop-blur-md">
                {levelBadgeText}
              </span>
              <span className="rounded-xl border border-[#E5E7EB] bg-white/90 px-2.5 py-1 font-mono-tech text-[11px] text-[#18181B] shadow-sm backdrop-blur-md">
                Dist: {hudMetrics.distance}m · Despiece: {hudMetrics.explodePct}%
              </span>
            </div>
          </div>

          {/* Barra inferior Auto-Despiece God's Eye + Control Manual */}
          <div className="border-t border-[#E5E7EB] bg-[#FFFFFF] px-5 py-3.5 space-y-2.5">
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
                  Auto-Despiece por Zoom (God&apos;s Eye)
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

        {/* Inspector Lateral (cuando hideSideInspector=false) */}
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
                    Sub-mallas del `.glb` ({detectedMeshes.length})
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
                              cameraGoalRef.current = {
                                target: meshItem.sceneFocusPos.clone(),
                                active: true,
                              };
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
                          {meshItem.id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-[#E5E7EB] pt-4">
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
                    ? 'Consultando Agente 03...'
                    : 'Asistente Contextual 3D (Agente 03)'}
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
                        Agente 03 · Respuesta Técnica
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
    </div>
  );
}

export default OemAssemblyViewer3D;
