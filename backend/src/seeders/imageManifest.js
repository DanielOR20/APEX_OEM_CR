import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const FRONTEND_IMAGES_DIR = path.resolve(__dirname, '../../../frontend/public/images');
export const MOTOS_IMAGES_DIR = path.join(FRONTEND_IMAGES_DIR, 'motos');
export const PARTS_IMAGES_DIR = path.join(FRONTEND_IMAGES_DIR, 'parts');

export const MOTO_IMAGE_SLUGS = [
  'yamaha-yz450f',
  'honda-crf450r',
  'ktm-300-exc',
  'kawasaki-kx250',
  'husqvarna-fe350',
  'gasgas-ec300',
  'suzuki-rmz450',
  'beta-rr300',
  'sherco-300se',
];

export const PART_IMAGE_SLUGS = [
  'piston-kit',
  'cylinder-head',
  'valves-camshaft',
  'crankshaft-rod',
  'clutch-transmission',
  'intake-injector',
  'oil-filter-pump',
  'radiator-cooling',
  'exhaust-titanium',
  'front-fork',
  'rear-shock',
  'brake-disc-pads',
  'wheel-hub-spokes',
  'plastics-seat',
  'stator-spark',
  'oring-seal',
];

export function resolveMotoSlug(brand = '', model = '') {
  const b = String(brand || '').toLowerCase();
  const m = String(model || '').toLowerCase();

  if (b.includes('honda') || m.includes('crf')) return 'honda-crf450r';
  if (b.includes('ktm') || m.includes('exc')) return 'ktm-300-exc';
  if (b.includes('kawasaki') || m.includes('kx')) return 'kawasaki-kx250';
  if (b.includes('husqvarna') || m.includes('fe')) return 'husqvarna-fe350';
  if (b.includes('gasgas') || b.includes('gas gas') || m.includes('ec 300') || m.includes('ec300')) {
    return 'gasgas-ec300';
  }
  if (b.includes('suzuki') || m.includes('rm-z') || m.includes('rmz')) {
    return 'suzuki-rmz450';
  }
  if (b.includes('beta') || m.includes('rr 300') || m.includes('rr300')) {
    return 'beta-rr300';
  }
  if (b.includes('sherco') || m.includes('300 se') || m.includes('300se')) {
    return 'sherco-300se';
  }
  return 'yamaha-yz450f';
}

export function resolvePartSlug(systemName = '', partName = '') {
  const sys = String(systemName || '').toLowerCase();
  const name = String(partName || '').toLowerCase();
  const combined = `${sys} ${name}`;

  if (/o-?ring|ret[eé]n|empaque|junta|sello|viton|\bnbr\b|t[oó]rica|empaquetadura/.test(combined)) {
    return 'oring-seal';
  }

  if (sys.includes('culata') || /válvula|valvula|leva|distribuci|taqué|balancín|descompresor/.test(name)) {
    return 'valves-camshaft';
  }
  if (sys.includes('cigüeñal') || sys.includes('biela') || /cigüeñal|biela|balanceador|muñón/.test(name)) {
    return 'crankshaft-rod';
  }
  if (/pist[oó]n|anillo|pasador|bul[oó]n|circlip/.test(name)) {
    return 'piston-kit';
  }
  if (sys.includes('embrague') || sys.includes('transmisi') || /embrague|fricción|campana|piñón|cadena|corona/.test(name)) {
    return 'clutch-transmission';
  }
  if (sys.includes('admisi') || sys.includes('inyecci') || /inyector|tps|mariposa|filtro de aire|reed|lámina|tobera|bomba de combustible/.test(name)) {
    return 'intake-injector';
  }
  if (sys.includes('lubricaci') || /filtro de aceite|bomba de aceite|aceite|coladora/.test(name)) {
    return 'oil-filter-pump';
  }
  if (sys.includes('refrigeraci') || /radiador|bomba de agua|termostato|ventilador|manguera/.test(name)) {
    return 'radiator-cooling';
  }
  if (sys.includes('escape') || /escape|silenciador|cabezal|pipa|mofle/.test(name)) {
    return 'exhaust-titanium';
  }
  if (sys.includes('suspensión delantera') || (/horquilla|tija|barra interna|cartucho/.test(combined) && !sys.includes('trasera'))) {
    return 'front-fork';
  }
  if (sys.includes('suspensión trasera') || sys.includes('basculante') || /amortiguador|monoshock|bieleta|basculante|suspensión/.test(combined)) {
    return 'rear-shock';
  }
  if (sys.includes('freno') || /freno|disco|pastilla|cáliper|caliper|mordaza|latiguillo/.test(combined)) {
    return 'brake-disc-pads';
  }
  if (sys.includes('rueda') || /rueda|aro|llanta|buje|maza|radio|neumático|mousse/.test(combined)) {
    return 'wheel-hub-spokes';
  }
  if (sys.includes('chasis') || sys.includes('plástico') || /chasis|subchasis|asiento|plástico|guardabarros|tanque|estribera|funda/.test(combined)) {
    return 'plastics-seat';
  }
  if (sys.includes('eléctrico') || /estator|bujía|bobina|ecu|cdi|arranque|regulador|batería|manillar|cable/.test(combined)) {
    return 'stator-spark';
  }
  return 'cylinder-head';
}

function resolveBestLocalImagePath(folder, dirPath, slug) {
  for (const ext of ['.jpg', '.png', '.webp']) {
    if (fs.existsSync(path.join(dirPath, `${slug}${ext}`))) {
      return `/images/${folder}/${slug}${ext}`;
    }
  }
  return `/images/${folder}/${slug}.svg`;
}

export function getMotoImageUrl(brand, model) {
  const slug = resolveMotoSlug(brand, model);
  return resolveBestLocalImagePath('motos', MOTOS_IMAGES_DIR, slug);
}

export function getPartImageUrl(systemName, partName) {
  const slug = resolvePartSlug(systemName, partName);
  return resolveBestLocalImagePath('parts', PARTS_IMAGES_DIR, slug);
}
