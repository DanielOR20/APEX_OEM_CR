import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Op } from 'sequelize';
import { connectDatabase, sequelize } from '../config/database.js';
import { MotorcycleCatalog, OemPart } from '../models/index.js';
import {
  MOTOS_IMAGES_DIR,
  PARTS_IMAGES_DIR,
  getMotoImageUrl,
  getPartImageUrl,
  resolvePartSlug,
} from './imageManifest.js';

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
];

function renderMotoSvg({ title, subtitle, accent }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F5F5F7"/>
      <stop offset="100%" stop-color="#FFFFFF"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#6D28D9" stop-opacity="0.06"/>
    </linearGradient>
  </defs>
  <rect width="640" height="400" fill="url(#bg)"/>
  <ellipse cx="320" cy="316" rx="220" ry="22" fill="#09090B" fill-opacity="0.08"/>
  <circle cx="485" cy="245" r="78" fill="none" stroke="#18181B" stroke-width="18"/>
  <circle cx="485" cy="245" r="56" fill="none" stroke="#D4D4D8" stroke-width="5"/>
  <circle cx="485" cy="245" r="18" fill="${accent}"/>
  <circle cx="155" cy="248" r="72" fill="none" stroke="#18181B" stroke-width="20"/>
  <circle cx="155" cy="248" r="50" fill="none" stroke="#D4D4D8" stroke-width="5"/>
  <circle cx="155" cy="248" r="20" fill="${accent}"/>
  <g stroke="#9CA3AF" stroke-width="2.5">
    <line x1="485" y1="189" x2="485" y2="301"/>
    <line x1="429" y1="245" x2="541" y2="245"/>
    <line x1="445" y1="205" x2="525" y2="285"/>
    <line x1="525" y1="205" x2="445" y2="285"/>
    <line x1="155" y1="198" x2="155" y2="298"/>
    <line x1="105" y1="248" x2="205" y2="248"/>
    <line x1="120" y1="213" x2="190" y2="283"/>
    <line x1="190" y1="213" x2="120" y2="283"/>
  </g>
  <path d="M155 248 L295 232 L345 162 L238 148 Z" fill="none" stroke="#52525B" stroke-width="11" stroke-linejoin="round"/>
  <path d="M295 232 L392 128" stroke="#18181B" stroke-width="14" stroke-linecap="round"/>
  <path d="M392 128 L485 245" stroke="#D4D4D8" stroke-width="16" stroke-linecap="round"/>
  <path d="M402 128 L475 215" stroke="#18181B" stroke-width="10" stroke-linecap="round"/>
  <rect x="268" y="170" width="84" height="68" rx="12" fill="#27272A"/>
  <rect x="282" y="182" width="38" height="36" rx="6" fill="#71717A"/>
  <path d="M210 132 L338 134 L388 106 L230 108 Z" fill="${accent}"/>
  <path d="M98 146 L212 126 L236 142 L134 156 Z" fill="${accent}" fill-opacity="0.9"/>
  <path d="M430 144 Q492 132 544 154 L490 162 Z" fill="${accent}"/>
  <path d="M126 164 L224 148 L264 170 L172 184 Z" fill="#18181B"/>
  <rect x="24" y="22" width="142" height="28" rx="14" fill="url(#accentGrad)" stroke="${accent}" stroke-opacity="0.35"/>
  <text x="95" y="40" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="11" font-weight="700" fill="${accent}">OEM STUDIO SERIES</text>
  <text x="320" y="362" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="20" font-weight="800" fill="#09090B">${title}</text>
  <text x="320" y="384" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="11" font-weight="600" fill="#52525B">${subtitle}</text>
</svg>`;
}

function renderPartVectorShape(shape) {
  switch (shape) {
    case 'piston':
      return `<rect x="235" y="102" width="170" height="145" rx="20" fill="#E4E4E7" stroke="#18181B" stroke-width="7"/>
        <line x1="235" y1="128" x2="405" y2="128" stroke="#6D28D9" stroke-width="5"/>
        <line x1="235" y1="148" x2="405" y2="148" stroke="#18181B" stroke-width="4"/>
        <circle cx="320" cy="196" r="28" fill="#FFFFFF" stroke="#18181B" stroke-width="6"/>
        <circle cx="320" cy="196" r="14" fill="#6D28D9" fill-opacity="0.25" stroke="#6D28D9" stroke-width="3"/>`;
    case 'brake':
      return `<circle cx="320" cy="176" r="92" fill="none" stroke="#18181B" stroke-width="18"/>
        <circle cx="320" cy="176" r="64" fill="none" stroke="#71717A" stroke-width="8" stroke-dasharray="14 10"/>
        <circle cx="320" cy="176" r="36" fill="#F3E8FF" stroke="#6D28D9" stroke-width="5"/>
        <path d="M368 96 L422 126 L414 198 L368 182 Z" fill="#18181B"/>`;
    case 'fork':
      return `<rect x="255" y="76" width="28" height="196" rx="8" fill="#71717A" stroke="#18181B" stroke-width="5"/>
        <rect x="357" y="76" width="28" height="196" rx="8" fill="#71717A" stroke="#18181B" stroke-width="5"/>
        <rect x="260" y="168" width="18" height="106" rx="4" fill="#E4E4E7" stroke="#52525B" stroke-width="3"/>
        <rect x="362" y="168" width="18" height="106" rx="4" fill="#E4E4E7" stroke="#52525B" stroke-width="3"/>
        <rect x="242" y="96" width="156" height="22" rx="8" fill="#6D28D9"/>`;
    case 'shock':
      return `<rect x="298" y="74" width="44" height="198" rx="14" fill="#E4E4E7" stroke="#18181B" stroke-width="5"/>
        <path d="M286 122 L354 134 M286 146 L354 158 M286 170 L354 182 M286 194 L354 206 M286 218 L354 230" stroke="#6D28D9" stroke-width="9" stroke-linecap="round"/>
        <rect x="352" y="88" width="26" height="72" rx="10" fill="#18181B"/>`;
    case 'exhaust':
      return `<path d="M168 232 Q226 112 318 168 T456 138" fill="none" stroke="#71717A" stroke-width="22" stroke-linecap="round"/>
        <rect x="356" y="114" width="138" height="52" rx="18" fill="#E4E4E7" stroke="#18181B" stroke-width="6"/>
        <rect x="470" y="116" width="26" height="48" rx="8" fill="#6D28D9"/>`;
    case 'wheel':
      return `<circle cx="320" cy="176" r="94" fill="none" stroke="#18181B" stroke-width="18"/>
        <circle cx="320" cy="176" r="76" fill="none" stroke="#D4D4D8" stroke-width="5"/>
        <circle cx="320" cy="176" r="24" fill="#6D28D9"/>
        <g stroke="#71717A" stroke-width="2.5">
          <line x1="320" y1="100" x2="320" y2="252"/>
          <line x1="244" y1="176" x2="396" y2="176"/>
          <line x1="266" y1="122" x2="374" y2="230"/>
          <line x1="374" y1="122" x2="266" y2="230"/>
        </g>`;
    case 'clutch':
      return `<circle cx="320" cy="176" r="88" fill="#E4E4E7" stroke="#18181B" stroke-width="8"/>
        <circle cx="320" cy="176" r="62" fill="#FFFFFF" stroke="#6D28D9" stroke-width="6" stroke-dasharray="22 8"/>
        <circle cx="320" cy="176" r="22" fill="#18181B"/>`;
    case 'radiator':
      return `<rect x="220" y="92" width="200" height="168" rx="14" fill="#E4E4E7" stroke="#18181B" stroke-width="6"/>
        <g stroke="#52525B" stroke-width="3">
          <line x1="240" y1="114" x2="400" y2="114"/>
          <line x1="240" y1="138" x2="400" y2="138"/>
          <line x1="240" y1="162" x2="400" y2="162"/>
          <line x1="240" y1="186" x2="400" y2="186"/>
          <line x1="240" y1="210" x2="400" y2="210"/>
          <line x1="240" y1="234" x2="400" y2="234"/>
        </g>
        <rect x="298" y="72" width="44" height="20" rx="6" fill="#6D28D9"/>`;
    case 'stator':
      return `<circle cx="320" cy="176" r="82" fill="#FFFFFF" stroke="#18181B" stroke-width="7"/>
        <circle cx="320" cy="176" r="56" fill="none" stroke="#6D28D9" stroke-width="24" stroke-dasharray="18 10"/>
        <circle cx="320" cy="176" r="28" fill="#E4E4E7" stroke="#18181B" stroke-width="5"/>`;
    default:
      return `<rect x="220" y="96" width="200" height="160" rx="22" fill="#E4E4E7" stroke="#18181B" stroke-width="6"/>
        <circle cx="320" cy="176" r="46" fill="#FFFFFF" stroke="#6D28D9" stroke-width="6"/>
        <circle cx="255" cy="128" r="8" fill="#18181B"/>
        <circle cx="385" cy="128" r="8" fill="#18181B"/>
        <circle cx="255" cy="224" r="8" fill="#18181B"/>
        <circle cx="385" cy="224" r="8" fill="#18181B"/>`;
  }
}

function renderPartSvg({ title, codeHint, shape }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400">
  <defs>
    <linearGradient id="partBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F5F5F7"/>
      <stop offset="100%" stop-color="#FFFFFF"/>
    </linearGradient>
  </defs>
  <rect width="640" height="400" fill="url(#partBg)"/>
  <g stroke="#E5E7EB" stroke-width="1">
    <line x1="0" y1="80" x2="640" y2="80"/>
    <line x1="0" y1="160" x2="640" y2="160"/>
    <line x1="0" y1="240" x2="640" y2="240"/>
    <line x1="160" y1="0" x2="160" y2="400"/>
    <line x1="320" y1="0" x2="320" y2="400"/>
    <line x1="480" y1="0" x2="480" y2="400"/>
  </g>
  ${renderPartVectorShape(shape)}
  <rect x="24" y="22" width="166" height="26" rx="13" fill="#F3E8FF"/>
  <text x="107" y="39" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="10.5" font-weight="700" fill="#6D28D9">PRECISION OEM PART</text>
  <text x="320" y="326" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="19" font-weight="800" fill="#09090B">${title}</text>
  <text x="320" y="352" text-anchor="middle" font-family="JetBrains Mono,Consolas,monospace" font-size="11.5" font-weight="600" fill="#52525B">${codeHint}</text>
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

export async function generateAndSyncCatalogImages({ skipRemote = false, syncDb = true } = {}) {
  fs.mkdirSync(MOTOS_IMAGES_DIR, { recursive: true });
  fs.mkdirSync(PARTS_IMAGES_DIR, { recursive: true });

  const motoResults = [];
  for (const moto of MOTO_ASSET_SPECS) {
    fs.writeFileSync(path.join(MOTOS_IMAGES_DIR, `${moto.slug}.svg`), renderMotoSvg(moto), 'utf8');
    const remote = skipRemote
      ? { downloaded: false, file: `${moto.slug}.svg` }
      : await tryDownloadWikimediaPhoto(MOTOS_IMAGES_DIR, moto.slug, moto.searchQueries);
    motoResults.push({ slug: moto.slug, ...remote });
  }

  const partResults = [];
  for (const part of PART_ASSET_SPECS) {
    fs.writeFileSync(path.join(PARTS_IMAGES_DIR, `${part.slug}.svg`), renderPartSvg(part), 'utf8');
    const remote = skipRemote
      ? { downloaded: false, file: `${part.slug}.svg` }
      : await tryDownloadWikimediaPhoto(PARTS_IMAGES_DIR, part.slug, part.searchQueries);
    partResults.push({ slug: part.slug, ...remote });
  }

  let updatedMotos = 0;
  let updatedParts = 0;

  if (syncDb) {
    await connectDatabase({ sync: true });

    const allMotos = await MotorcycleCatalog.findAll();
    for (const moto of allMotos) {
      const targetUrl = getMotoImageUrl(moto.brand, moto.model);
      if (moto.image_url !== targetUrl) {
        await moto.update({ image_url: targetUrl });
        updatedMotos += 1;
      }
    }

    const allParts = await OemPart.findAll({
      attributes: ['id', 'system_name', 'name', 'image_url'],
      raw: true,
    });

    const idsByTargetUrl = new Map();
    for (const part of allParts) {
      const slug = resolvePartSlug(part.system_name, part.name);
      const targetUrl = getPartImageUrl(part.system_name, part.name);
      if (!targetUrl || !slug) continue;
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
