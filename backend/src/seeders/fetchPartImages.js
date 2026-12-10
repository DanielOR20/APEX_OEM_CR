import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Op } from 'sequelize';
import { connectDatabase, sequelize } from '../config/database.js';
import { MotorcycleCatalog, OemPart } from '../models/index.js';
import {
  FRONTEND_IMAGES_DIR,
  MOTOS_IMAGES_DIR,
  PARTS_IMAGES_DIR,
  getMotoImageUrl,
  getPartImageUrl,
  resolveMotoSlug,
  resolvePartSlug,
} from './imageManifest.js';
import { CURATED_EXACT_PART_IMAGES, resolveExactPartImage } from '../utils/partImageMapper.js';

const CURATED_PART_SUBFOLDER_REGEX =
  /^\/images\/parts\/[a-z0-9-]+\/[a-z0-9._/-]+\.(jpg|jpeg|png|webp)$/i;

const WIKIMEDIA_API = 'https://commons.wikimedia.org/w/api.php';
const FETCH_TIMEOUT_MS = 6000;

const MOTO_ASSET_SPECS = [
  {
    slug: 'yamaha-yz450f',
    title: 'Yamaha YZ450F',
    subtitle: '4T DOHC · Culata Invertida',
    accent: '#1D4ED8',
    searchQueries: ['Yamaha YZ450F motorcycle', 'Yamaha YZ motocross'],
  },
  {
    slug: 'honda-crf450r',
    title: 'Honda CRF450R',
    subtitle: '4T Unicam HRC · Motocross',
    accent: '#DC2626',
    searchQueries: ['Honda CRF450R motorcycle', 'Honda CRF motocross'],
  },
  {
    slug: 'ktm-300-exc',
    title: 'KTM 300 EXC TPI',
    subtitle: '2T Inyección Electrónica Enduro',
    accent: '#EA580C',
    searchQueries: ['KTM 300 EXC enduro motorcycle', 'KTM EXC motocross'],
  },
  {
    slug: 'kawasaki-kx250',
    title: 'Kawasaki KX250',
    subtitle: '4T Dual-Injector · Motocross',
    accent: '#16A34A',
    searchQueries: ['Kawasaki KX250 motocross', 'Kawasaki KX450F'],
  },
  {
    slug: 'husqvarna-fe350',
    title: 'Husqvarna FE 350',
    subtitle: '4T Enduro Pro · WP XPLOR',
    accent: '#1E3A8A',
    searchQueries: [
      'Husqvarna FE',
      'Husqvarna TE 300',
      'Husqvarna enduro',
      'Husqvarna motocross',
      'Husqvarna motorcycle dirt',
    ],
  },
  {
    slug: 'gasgas-ec300',
    title: 'GasGas EC 300',
    subtitle: '2T Enduro · Chasis Cromoly',
    accent: '#B91C1C',
    searchQueries: ['GasGas EC 300 motorcycle', 'Gas Gas enduro motorcycle'],
  },
  {
    slug: 'suzuki-rmz450',
    title: 'Suzuki RM-Z450',
    subtitle: '4T DOHC · Doble Viga Aluminio',
    accent: '#EAB308',
    searchQueries: ['Suzuki RM-Z450', 'Suzuki RM-Z motocross'],
  },
  {
    slug: 'beta-rr300',
    title: 'Beta RR 300 Racing',
    subtitle: '2T Enduro · Suspensión Kayaba AOS',
    accent: '#DC2626',
    searchQueries: ['Beta RR 300', 'Beta enduro motorcycle'],
  },
  {
    slug: 'sherco-300se',
    title: 'Sherco 300 SE Factory',
    subtitle: '2T Válvula Electrónica + Brembo',
    accent: '#1D4ED8',
    searchQueries: ['Sherco 300 SE', 'Sherco enduro'],
  },
];

const PART_ASSET_SPECS = [
  {
    slug: 'piston-kit',
    title: 'Kit de Pistón Forjado OEM',
    codeHint: 'STD · DLC PIN · RINGS',
    shape: 'piston',
    searchQueries: ['motorcycle piston rings', 'engine forged piston'],
  },
  {
    slug: 'cylinder-head',
    title: 'Cilindro Nikasil y Cárter',
    codeHint: 'NIKASIL · CNC BLOCK',
    shape: 'cylinder',
    searchQueries: ['motorcycle cylinder block', 'single cylinder engine block'],
  },
  {
    slug: 'valves-camshaft',
    title: 'Culata, Válvulas y Levas',
    codeHint: 'DOHC 4V TITANIUM',
    shape: 'camshaft',
    searchQueries: ['motorcycle camshaft valves', 'engine cylinder head valves'],
  },
  {
    slug: 'crankshaft-rod',
    title: 'Cigüeñal, Biela y Balanceador',
    codeHint: 'FORGED CRANKSHAFT',
    shape: 'crank',
    searchQueries: ['motorcycle crankshaft connecting rod', 'engine crankshaft'],
  },
  {
    slug: 'clutch-transmission',
    title: 'Embrague y Transmisión',
    codeHint: 'CLUTCH PACK & GEARS',
    shape: 'clutch',
    searchQueries: ['motorcycle clutch plates basket', 'motorcycle gearbox gears'],
  },
  {
    slug: 'intake-injector',
    title: 'Admisión, TPS e Inyector EFI',
    codeHint: 'THROTTLE BODY 44MM',
    shape: 'intake',
    searchQueries: ['motorcycle throttle body injector', 'motorcycle air filter'],
  },
  {
    slug: 'oil-filter-pump',
    title: 'Lubricación y Filtro OEM',
    codeHint: 'OIL PUMP & FILTER',
    shape: 'oil',
    searchQueries: ['motorcycle oil filter', 'engine oil pump'],
  },
  {
    slug: 'radiator-cooling',
    title: 'Radiadores y Refrigeración',
    codeHint: 'HIGH-FLOW ALUMINUM',
    shape: 'radiator',
    searchQueries: ['motorcycle aluminum radiator', 'motorcycle radiator hose'],
  },
  {
    slug: 'exhaust-titanium',
    title: 'Escape y Silenciador Racing',
    codeHint: 'TITANIUM SYSTEM',
    shape: 'exhaust',
    searchQueries: ['motorcycle titanium exhaust muffler', 'motocross exhaust pipe'],
  },
  {
    slug: 'front-fork',
    title: 'Horquilla Invertida KYB / WP',
    codeHint: 'USD 48MM CARTRIDGE',
    shape: 'fork',
    searchQueries: ['motorcycle inverted front fork', 'upside down motorcycle forks'],
  },
  {
    slug: 'rear-shock',
    title: 'Monoshock Trasero y Bieletas',
    codeHint: 'PIGGYBACK SHOCK',
    shape: 'shock',
    searchQueries: ['motorcycle rear shock absorber coil', 'coilover shock absorber'],
  },
  {
    slug: 'brake-disc-pads',
    title: 'Frenos, Discos y Cáliper',
    codeHint: 'WAVE ROTOR 270MM',
    shape: 'brake',
    searchQueries: ['motorcycle brake disc caliper', 'motorcycle brake rotor pads'],
  },
  {
    slug: 'wheel-hub-spokes',
    title: 'Ruedas, Aros y Radios',
    codeHint: '21" / 19" 7050 ALLOY',
    shape: 'wheel',
    searchQueries: ['motocross spoked wheel hub', 'motorcycle wheel rim spokes'],
  },
  {
    slug: 'plastics-seat',
    title: 'Chasis, Plásticos y Asiento',
    codeHint: 'CHASSIS & BODY KIT',
    shape: 'plastics',
    searchQueries: ['motocross fuel tank seat', 'motorcycle seat fairing'],
  },
  {
    slug: 'stator-spark',
    title: 'Estator, ECU y Encendido',
    codeHint: 'IGNITION STATOR 12V',
    shape: 'stator',
    searchQueries: ['motorcycle stator magneto coil', 'iridium spark plug'],
  },
  {
    slug: 'oring-seal',
    title: 'O-Rings, Retenes y Empaques OEM',
    codeHint: 'VITON / NBR · DIN 3771',
    shape: 'oring',
    searchQueries: ['rubber o-ring seals oil seal gasket', 'motorcycle gasket seal kit'],
  },
];

function renderMotoSvg({ accent }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09090B"/>
      <stop offset="55%" stop-color="#18181B"/>
      <stop offset="100%" stop-color="#27272A"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.55">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#6D28D9" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="400" fill="url(#bg)"/>
  <rect width="640" height="400" fill="url(#glow)"/>
  <ellipse cx="320" cy="356" rx="280" ry="26" fill="#000000" fill-opacity="0.45"/>
  <circle cx="515" cy="260" r="98" fill="none" stroke="#3F3F46" stroke-width="24"/>
  <circle cx="515" cy="260" r="70" fill="none" stroke="#E4E4E7" stroke-width="6"/>
  <circle cx="515" cy="260" r="24" fill="${accent}"/>
  <circle cx="125" cy="264" r="92" fill="none" stroke="#3F3F46" stroke-width="26"/>
  <circle cx="125" cy="264" r="64" fill="none" stroke="#E4E4E7" stroke-width="6"/>
  <circle cx="125" cy="264" r="26" fill="${accent}"/>
  <g stroke="#71717A" stroke-width="3">
    <line x1="515" y1="190" x2="515" y2="330"/>
    <line x1="445" y1="260" x2="585" y2="260"/>
    <line x1="466" y1="211" x2="564" y2="309"/>
    <line x1="564" y1="211" x2="466" y2="309"/>
    <line x1="125" y1="200" x2="125" y2="328"/>
    <line x1="61" y1="264" x2="189" y2="264"/>
    <line x1="80" y1="219" x2="170" y2="309"/>
    <line x1="170" y1="219" x2="80" y2="309"/>
  </g>
  <path d="M125 264 L290 242 L352 150 L226 132 Z" fill="none" stroke="#A1A1AA" stroke-width="14" stroke-linejoin="round"/>
  <path d="M290 242 L408 108" stroke="#E4E4E7" stroke-width="18" stroke-linecap="round"/>
  <path d="M408 108 L515 260" stroke="#71717A" stroke-width="20" stroke-linecap="round"/>
  <path d="M420 108 L504 226" stroke="${accent}" stroke-width="12" stroke-linecap="round"/>
  <rect x="256" y="162" width="104" height="84" rx="16" fill="#27272A" stroke="#71717A" stroke-width="4"/>
  <rect x="274" y="176" width="46" height="44" rx="8" fill="#52525B"/>
  <path d="M188 112 L344 114 L404 78 L210 82 Z" fill="${accent}"/>
  <path d="M52 130 L192 104 L220 124 L94 142 Z" fill="${accent}" fill-opacity="0.95"/>
  <path d="M452 132 Q528 116 592 146 L522 154 Z" fill="${accent}"/>
  <path d="M90 152 L208 134 L256 160 L146 178 Z" fill="#27272A"/>
</svg>`;
}

function renderPartVectorShape(shape) {
  switch (shape) {
    case 'piston':
      return `<rect x="175" y="48" width="290" height="304" rx="34" fill="#27272A" stroke="#E4E4E7" stroke-width="10"/>
        <line x1="175" y1="98" x2="465" y2="98" stroke="#9D00FF" stroke-width="9"/>
        <line x1="175" y1="132" x2="465" y2="132" stroke="#A1A1AA" stroke-width="7"/>
        <circle cx="320" cy="236" r="54" fill="#09090B" stroke="#E4E4E7" stroke-width="10"/>
        <circle cx="320" cy="236" r="28" fill="#6D28D9" fill-opacity="0.35" stroke="#9D00FF" stroke-width="5"/>`;
    case 'brake':
      return `<circle cx="320" cy="200" r="158" fill="none" stroke="#E4E4E7" stroke-width="26"/>
        <circle cx="320" cy="200" r="110" fill="none" stroke="#71717A" stroke-width="12" stroke-dasharray="22 14"/>
        <circle cx="320" cy="200" r="64" fill="#18181B" stroke="#9D00FF" stroke-width="8"/>
        <path d="M402 64 L504 114 L490 236 L402 208 Z" fill="#6D28D9"/>`;
    case 'fork':
      return `<rect x="206" y="18" width="52" height="364" rx="12" fill="#D4D4D8" stroke="#18181B" stroke-width="6"/>
        <rect x="382" y="18" width="52" height="364" rx="12" fill="#D4D4D8" stroke="#18181B" stroke-width="6"/>
        <rect x="216" y="188" width="32" height="194" rx="6" fill="#71717A" stroke="#E4E4E7" stroke-width="4"/>
        <rect x="392" y="188" width="32" height="194" rx="6" fill="#71717A" stroke="#E4E4E7" stroke-width="4"/>
        <rect x="176" y="64" width="288" height="38" rx="12" fill="#6D28D9"/>`;
    case 'shock':
      return `<rect x="278" y="20" width="84" height="360" rx="20" fill="#27272A" stroke="#E4E4E7" stroke-width="8"/>
        <path d="M248 94 L392 118 M248 142 L392 166 M248 190 L392 214 M248 238 L392 262 M248 286 L392 310" stroke="#9D00FF" stroke-width="16" stroke-linecap="round"/>
        <rect x="384" y="42" width="48" height="128" rx="16" fill="#52525B" stroke="#E4E4E7" stroke-width="5"/>`;
    case 'exhaust':
      return `<path d="M48 310 Q154 94 316 196 T572 142" fill="none" stroke="#A1A1AA" stroke-width="34" stroke-linecap="round"/>
        <rect x="348" y="106" width="246" height="92" rx="28" fill="#27272A" stroke="#E4E4E7" stroke-width="9"/>
        <rect x="550" y="110" width="44" height="84" rx="12" fill="#6D28D9"/>`;
    case 'wheel':
      return `<circle cx="320" cy="200" r="164" fill="none" stroke="#E4E4E7" stroke-width="26"/>
        <circle cx="320" cy="200" r="134" fill="none" stroke="#71717A" stroke-width="8"/>
        <circle cx="320" cy="200" r="44" fill="#6D28D9" stroke="#FFFFFF" stroke-width="5"/>
        <g stroke="#A1A1AA" stroke-width="4">
          <line x1="320" y1="66" x2="320" y2="334"/>
          <line x1="186" y1="200" x2="454" y2="200"/>
          <line x1="226" y1="106" x2="414" y2="294"/>
          <line x1="414" y1="106" x2="226" y2="294"/>
        </g>`;
    case 'clutch':
      return `<circle cx="320" cy="200" r="158" fill="#27272A" stroke="#E4E4E7" stroke-width="12"/>
        <circle cx="320" cy="200" r="112" fill="#18181B" stroke="#9D00FF" stroke-width="10" stroke-dasharray="34 12"/>
        <circle cx="320" cy="200" r="42" fill="#E4E4E7"/>`;
    case 'radiator':
      return `<rect x="140" y="48" width="360" height="304" rx="22" fill="#27272A" stroke="#E4E4E7" stroke-width="10"/>
        <g stroke="#71717A" stroke-width="5">
          <line x1="172" y1="88" x2="468" y2="88"/>
          <line x1="172" y1="132" x2="468" y2="132"/>
          <line x1="172" y1="176" x2="468" y2="176"/>
          <line x1="172" y1="220" x2="468" y2="220"/>
          <line x1="172" y1="264" x2="468" y2="264"/>
          <line x1="172" y1="308" x2="468" y2="308"/>
        </g>
        <rect x="282" y="18" width="76" height="32" rx="8" fill="#6D28D9"/>`;
    case 'stator':
      return `<circle cx="320" cy="200" r="148" fill="#18181B" stroke="#E4E4E7" stroke-width="10"/>
        <circle cx="320" cy="200" r="102" fill="none" stroke="#9D00FF" stroke-width="40" stroke-dasharray="28 14"/>
        <circle cx="320" cy="200" r="52" fill="#27272A" stroke="#E4E4E7" stroke-width="8"/>`;
    case 'oring':
      return `<circle cx="230" cy="200" r="126" fill="none" stroke="#09090B" stroke-width="42"/>
        <circle cx="230" cy="200" r="126" fill="none" stroke="#52525B" stroke-width="6" stroke-dasharray="32 280"/>
        <circle cx="430" cy="148" r="88" fill="#18181B" stroke="#9D00FF" stroke-width="16"/>
        <circle cx="438" cy="284" r="54" fill="none" stroke="#D97706" stroke-width="18"/>`;
    default:
      return `<rect x="136" y="54" width="368" height="292" rx="34" fill="#27272A" stroke="#E4E4E7" stroke-width="10"/>
        <circle cx="320" cy="200" r="82" fill="#09090B" stroke="#9D00FF" stroke-width="10"/>
        <circle cx="196" cy="112" r="14" fill="#E4E4E7"/>
        <circle cx="444" cy="112" r="14" fill="#E4E4E7"/>
        <circle cx="196" cy="288" r="14" fill="#E4E4E7"/>
        <circle cx="444" cy="288" r="14" fill="#E4E4E7"/>`;
  }
}

function renderPartSvg({ shape }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="partBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09090B"/>
      <stop offset="60%" stop-color="#18181B"/>
      <stop offset="100%" stop-color="#27272A"/>
    </linearGradient>
    <radialGradient id="partGlow" cx="0.5" cy="0.5" r="0.6">
      <stop offset="0%" stop-color="#6D28D9" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#09090B" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="400" fill="url(#partBg)"/>
  <rect width="640" height="400" fill="url(#partGlow)"/>
  <g stroke="#27272A" stroke-width="1.5">
    <line x1="0" y1="80" x2="640" y2="80"/>
    <line x1="0" y1="160" x2="640" y2="160"/>
    <line x1="0" y1="240" x2="640" y2="240"/>
    <line x1="0" y1="320" x2="640" y2="320"/>
    <line x1="160" y1="0" x2="160" y2="400"/>
    <line x1="320" y1="0" x2="320" y2="400"/>
    <line x1="480" y1="0" x2="480" y2="400"/>
  </g>
  ${renderPartVectorShape(shape)}
</svg>`;
}

function hasValidImageMagicBytes(buf, mime) {
  if (!buf || buf.length < 12) return false;
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  return false;
}

async function fetchWithTimeout(url, accept = 'application/json') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: {
        'User-Agent': 'APEX-OEM-CR-CatalogBot/1.0 (https://apexcr.com; catalog@apexcr.com)',
        Accept: accept,
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function tryDownloadWikimediaPhoto(targetDir, slug, searchQueries = []) {
  for (const existingExt of ['.jpg', '.png']) {
    if (fs.existsSync(path.join(targetDir, `${slug}${existingExt}`))) {
      return { downloaded: true, cached: true, file: `${slug}${existingExt}` };
    }
  }

  for (const query of searchQueries) {
    try {
      const apiUrl = `${WIKIMEDIA_API}?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
        query
      )}&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640&format=json`;
      const metaRes = await fetchWithTimeout(apiUrl, 'application/json');
      if (!metaRes.ok) continue;

      const json = await metaRes.json();
      const pages = Object.values(json?.query?.pages || {});
      for (const page of pages) {
        const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
        if (!info) continue;
        const mime = String(info.mime || '').toLowerCase();
        if (mime !== 'image/jpeg' && mime !== 'image/png') continue;
        if (Number(info.size || 0) > 4 * 1024 * 1024) continue;

        const downloadUrl = info.thumburl || info.url;
        if (!downloadUrl) continue;

        const imgRes = await fetchWithTimeout(downloadUrl, 'image/jpeg,image/png');
        if (!imgRes.ok) continue;

        const buffer = Buffer.from(await imgRes.arrayBuffer());
        if (!hasValidImageMagicBytes(buffer, mime)) continue;

        const ext = mime === 'image/png' ? '.png' : '.jpg';
        fs.writeFileSync(path.join(targetDir, `${slug}${ext}`), buffer);
        return { downloaded: true, cached: false, file: `${slug}${ext}` };
      }
    } catch {
      // Silencioso: mantiene el SVG técnico local generado como respaldo garantizado
    }
  }

  return { downloaded: false, file: `${slug}.svg` };
}

function hasFrontendImagesDirectory() {
  return fs.existsSync(FRONTEND_IMAGES_DIR);
}

function resolveCatalogMotoTargetUrl(moto, frontendDirAvailable) {
  if (frontendDirAvailable) {
    return getMotoImageUrl(moto.brand, moto.model);
  }
  const slug = resolveMotoSlug(moto.brand, moto.model);
  return `/images/motos/${slug}.jpg`;
}

export function resolveCatalogPartTargetUrl(part, frontendDirAvailable) {
  const existing = String(part.image_url || '').trim();
  if (existing.startsWith('/uploads/')) {
    return existing;
  }

  const upperCode = String(part.oem_code || '').trim().toUpperCase();
  if (upperCode && CURATED_EXACT_PART_IMAGES[upperCode]) {
    const exactCuratedUrl = resolveExactPartImage({
      oem_code: part.oem_code,
      name: part.name,
      system: part.system_name,
    });
    if (exactCuratedUrl) {
      return exactCuratedUrl;
    }
  }

  if (CURATED_PART_SUBFOLDER_REGEX.test(existing)) {
    return existing;
  }

  const curatedUrl = resolveExactPartImage({
    oem_code: part.oem_code,
    name: part.name,
    system: part.system_name,
  });
  if (curatedUrl) {
    return curatedUrl;
  }

  if (frontendDirAvailable) {
    return getPartImageUrl(part.system_name, part.name);
  }
  const slug = resolvePartSlug(part.system_name, part.name);
  return slug ? `/images/parts/${slug}.jpg` : null;
}

export async function generateAndSyncCatalogImages({
  skipRemote = false,
  syncDb = true,
  syncSchema = false,
} = {}) {
  const frontendDirAvailable = hasFrontendImagesDirectory();
  const canWriteDiskAssets = frontendDirAvailable || !skipRemote;
  const motoResults = [];
  const partResults = [];

  if (canWriteDiskAssets) {
    fs.mkdirSync(MOTOS_IMAGES_DIR, { recursive: true });
    fs.mkdirSync(PARTS_IMAGES_DIR, { recursive: true });

    for (const moto of MOTO_ASSET_SPECS) {
      fs.writeFileSync(path.join(MOTOS_IMAGES_DIR, `${moto.slug}.svg`), renderMotoSvg(moto), 'utf8');
      const remote = skipRemote
        ? { downloaded: false, file: `${moto.slug}.svg` }
        : await tryDownloadWikimediaPhoto(MOTOS_IMAGES_DIR, moto.slug, moto.searchQueries);
      motoResults.push({ slug: moto.slug, ...remote });
    }

    for (const part of PART_ASSET_SPECS) {
      fs.writeFileSync(path.join(PARTS_IMAGES_DIR, `${part.slug}.svg`), renderPartSvg(part), 'utf8');
      const remote = skipRemote
        ? { downloaded: false, file: `${part.slug}.svg` }
        : await tryDownloadWikimediaPhoto(PARTS_IMAGES_DIR, part.slug, part.searchQueries);
      partResults.push({ slug: part.slug, ...remote });
    }
  } else {
    for (const moto of MOTO_ASSET_SPECS) {
      motoResults.push({ slug: moto.slug, downloaded: false, skippedDiskWrite: true, file: `${moto.slug}.jpg` });
    }
    for (const part of PART_ASSET_SPECS) {
      partResults.push({ slug: part.slug, downloaded: false, skippedDiskWrite: true, file: `${part.slug}.jpg` });
    }
  }

  let updatedMotos = 0;
  let updatedParts = 0;

  if (syncDb) {
    await connectDatabase({ sync: Boolean(syncSchema) });

    const allMotos = await MotorcycleCatalog.findAll();
    for (const moto of allMotos) {
      const targetUrl = resolveCatalogMotoTargetUrl(moto, frontendDirAvailable);
      if (targetUrl && moto.image_url !== targetUrl) {
        await moto.update({ image_url: targetUrl });
        updatedMotos += 1;
      }
    }

    const allParts = await OemPart.findAll({
      attributes: ['id', 'oem_code', 'system_name', 'name', 'image_url'],
      raw: true,
    });

    const idsByTargetUrl = new Map();
    for (const part of allParts) {
      const targetUrl = resolveCatalogPartTargetUrl(part, frontendDirAvailable);
      if (!targetUrl) continue;
      if (part.image_url === targetUrl) continue;
      if (!idsByTargetUrl.has(targetUrl)) idsByTargetUrl.set(targetUrl, []);
      idsByTargetUrl.get(targetUrl).push(part.id);
    }

    for (const [targetUrl, ids] of idsByTargetUrl.entries()) {
      for (let offset = 0; offset < ids.length; offset += 500) {
        const batchIds = ids.slice(offset, offset + 500);
        const [affected] = await OemPart.update(
          { image_url: targetUrl },
          { where: { id: { [Op.in]: batchIds } } }
        );
        updatedParts += Number(affected || 0);
      }
    }
  }

  return {
    diskSyncSkipped: !canWriteDiskAssets,
    motosAssets: motoResults,
    partsAssets: partResults,
    updatedMotos,
    updatedParts,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  generateAndSyncCatalogImages({ skipRemote: false, syncDb: true })
    .then(async (summary) => {
      const remoteMotos = summary.motosAssets.filter((m) => m.downloaded).length;
      const remoteParts = summary.partsAssets.filter((p) => p.downloaded).length;
      console.log(
        '[Images] Galería generada/sincronizada en frontend/public/images/:',
        JSON.stringify(
          {
            motosSvgTotal: summary.motosAssets.length,
            motosPhotosDownloaded: remoteMotos,
            partsSvgTotal: summary.partsAssets.length,
            partsPhotosDownloaded: remoteParts,
            updatedMotos: summary.updatedMotos,
            updatedParts: summary.updatedParts,
          },
          null,
          2
        )
      );
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[Images] Error ejecutando fetchPartImages:', error.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar
      }
      process.exit(1);
    });
}
