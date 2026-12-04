import { useCallback } from 'react';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { catalogService } from '../services/catalogService.js';
import { integrationService } from '../services/integrationService.js';

export const STUDIO_MOTORCYCLE_SPECS = [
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
  {
    slug: 'suzuki-rmz450',
    brand: 'Suzuki',
    model: 'RM-Z450',
    year: 2024,
    engine_cc: 450,
    category: 'Motocross 4T',
    subtitle: '4T DOHC · Chasis Doble Viga Aluminio',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('suzuki'),
  },
  {
    slug: 'beta-rr300',
    brand: 'Beta',
    model: 'RR 300 Racing',
    year: 2024,
    engine_cc: 300,
    category: 'Enduro 2T',
    subtitle: '2T Enduro · Suspensión Kayaba AOS',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('beta'),
  },
  {
    slug: 'sherco-300se',
    brand: 'Sherco',
    model: '300 SE Factory',
    year: 2024,
    engine_cc: 300,
    category: 'Enduro 2T',
    subtitle: '2T Válvula Electrónica + Brembo',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('sherco'),
  },
];

export function mergeStudioShowcaseBikes(vehicles = []) {
  const safeList = Array.isArray(vehicles) ? vehicles : [];

  return STUDIO_MOTORCYCLE_SPECS.map((spec) => {
    const matched =
      safeList.find(spec.matchVehicle) ||
      (spec.fallbackMatch ? safeList.find(spec.fallbackMatch) : null);

    const dbImage = matched?.image_url ? String(matched.image_url).trim() : '';
    const photoSrc =
      dbImage.endsWith('.jpg') || dbImage.endsWith('.png')
        ? dbImage
        : `/images/motos/${spec.slug}.jpg`;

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
}

export const studio3dController = {
  extractError(error) {
    return extractApiError(error);
  },

  mergeStudioShowcaseBikes,

  async loadStudioVehicles() {
    const res = await catalogService.listVehicles({ limit: 50 });
    return Array.isArray(res?.items) ? res.items : [];
  },

  async loadBikeTechnicalParts(params = {}) {
    const res = await catalogService.listParts(params);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async consult3DNodeCompatibility({ mesh_node_id, part_id, oem_code, system_name }) {
    return integrationService.consultAgent(3, {
      mesh_node_id: mesh_node_id || 'engine_block',
      part_id: part_id || undefined,
      oem_code,
      system_name,
    });
  },

  async searchYoutubeRepairTutorials(query, maxResults = 6) {
    return integrationService.searchYoutubeTutorials(query, maxResults);
  },
};

export function useStudio3DController() {
  const loadStudioVehicles = useCallback(studio3dController.loadStudioVehicles, []);
  const loadBikeTechnicalParts = useCallback(studio3dController.loadBikeTechnicalParts, []);
  const consult3DNodeCompatibility = useCallback(
    studio3dController.consult3DNodeCompatibility,
    []
  );
  const searchYoutubeRepairTutorials = useCallback(
    studio3dController.searchYoutubeRepairTutorials,
    []
  );

  return {
    ...studio3dController,
    loadStudioVehicles,
    loadBikeTechnicalParts,
    consult3DNodeCompatibility,
    searchYoutubeRepairTutorials,
  };
}

export default studio3dController;
