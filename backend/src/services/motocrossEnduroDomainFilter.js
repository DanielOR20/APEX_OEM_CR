const STREET_SCOOTER_AUTO_BLACKLIST = [
  { term: 'gn125', regex: /\bgn[\s-]?125\b/i, label: 'Suzuki GN125 (calle)' },
  { term: 'pulsar', regex: /\bpulsar\b/i, label: 'Bajaj Pulsar (calle)' },
  { term: 'navi', regex: /\bnavi\b/i, label: 'Honda Navi (scooter/calle)' },
  { term: 'fz', regex: /\bfz[\s-]?(?:16|25|150|250|07|09|1|6|8|10)?\b/i, label: 'Yamaha FZ (calle)' },
  { term: 'mt-03', regex: /\bmt[\s-]?(?:03|07|09|10|15|125)\b/i, label: 'Yamaha MT (naked/calle)' },
  { term: 'cbr', regex: /\bcbr[\s-]?\d*\b/i, label: 'Honda CBR (deportiva calle)' },
  { term: 'ninja', regex: /\bninja\b/i, label: 'Kawasaki Ninja (deportiva calle)' },
  { term: 'harley', regex: /\bharley(?:[\s-]?davidson)?\b/i, label: 'Harley-Davidson (cruiser)' },
  { term: 'automovil', regex: /\bautom[oó]vil(?:es)?\b|\bcarro\b|\bveh[ií]culo ligero\b/i, label: 'Automóvil' },
  { term: 'sedan', regex: /\bsed[aá]n\b|\bhatchback\b|\bsuv\b|\bpickup\b|\bcamioneta\b|\bcr-v\b|\bhr-v\b/i, label: 'Automóvil / SUV' },
  { term: 'scooter', regex: /\bscooter\b|\bmotoneta\b|\bvespa\b|\bpcx\b|\bnmax\b|\bbws\b|\bgy6\b|\bactiva\b|\bdio\b/i, label: 'Scooter / Motoneta' },
  { term: 'bajaj', regex: /\bbajaj\b|\bboxer\b|\bdiscover\b|\bdominar\b|\bplatina\b/i, label: 'Motocicleta urbana Bajaj' },
  { term: 'superbike', regex: /\byzf[\s-]?r\d+\b|\bs1000rr\b|\bzx[\s-]?\d+r+\b|\bgsx[\s-]?r\b|\bpanigale\b|\bhayabusa\b|\bgoldwing\b/i, label: 'Superbike / Carretera' },
  { term: 'street_naked', regex: /\bduke[\s-]?(?:125|200|250|390|690|790|890|1290)\b|\bgixxer\b|\bapache[\s-]?(?:160|180|200)\b|\bversys\b|\bv-strom\b/i, label: 'Motocicleta de calle / touring' },
  { term: 'atv_marine', regex: /\bcuadraciclo\b|\batv\b|\butv\b|\bjet[\s-]?ski\b|\bside[\s-]?by[\s-]?side\b/i, label: 'ATV / Cuadraciclo / Náutico' },
];

const MX_ENDURO_SERIES_RULES = [
  { series: 'YZF / YZ', discipline: 'Motocross', regex: /\byz(?:f)?[\s-]?(?:50|65|80|85|125|250|400|426|450|490)(?:fx|f|x)?\b|\byzf\b|\byz\b(?=.*\b(?:yamaha|motocross|enduro|mx)\b)/i },
  { series: 'WR', discipline: 'Enduro', regex: /\bwr[\s-]?(?:250|400|426|450)f?\b|\bwr\b(?=.*\b(?:yamaha|enduro|mx)\b)/i },
  { series: 'CRF / CR', discipline: 'Motocross / Enduro', regex: /\bcrf[\s-]?(?:50|70|80|100|110|125|150|230|250|300|450)[lrxf]*\b|\bcrf\b|\bcr[\s-]?(?:60|80|85|125|250|480|500)r?\b/i },
  { series: 'EXC / SX / SX-F / XC-W', discipline: 'Motocross / Enduro', regex: /\bexc(?:-?f)?\b|\bsx(?:-?f)?\b|\bxc-?w\b|\bxc-?f\b|\b(?:125|150|200|250|300|350|450|500)\s?(?:exc|sx|sxf|xcw)\b/i },
  { series: 'FE / TE / FC / TC', discipline: 'Motocross / Enduro', regex: /\b(?:fe|te|fc|tc|tx|fx)[\s-]?(?:50|65|85|125|150|250|300|350|450|501)\b|\b(?:fe|te|fc|tc)\b(?=.*\b(?:husqvarna|husky|enduro|motocross|mx)\b)/i },
  { series: 'KX / KXF / KLX', discipline: 'Motocross / Enduro', regex: /\bkx(?:f)?[\s-]?(?:60|65|80|85|100|112|125|250|450|500)f?\b|\bkxf\b|\bklx[\s-]?(?:110|140|150|230|250|300|450)r?\b|\bklx\b/i },
  { series: 'EC / MC', discipline: 'Motocross / Enduro', regex: /\b(?:ec|mc)[\s-]?(?:50|65|85|125|250|300|350|450)f?\b|\b(?:ec|mc)\b(?=.*\b(?:gas[\s-]?gas|enduro|motocross|mx)\b)/i },
  { series: 'RM-Z / RM', discipline: 'Motocross', regex: /\brm-?z[\s-]?(?:250|450)?\b|\brm[\s-]?(?:65|80|85|125|250)\b/i },
  { series: 'RR / Xtrainer', discipline: 'Enduro', regex: /\bxtrainer(?:\s*(?:250|300))?\b|\brr[\s-]?(?:125|200|250|300|350|390|430|480|500)\b|\brr\b(?=.*\b(?:beta|racing|enduro)\b)/i },
  { series: 'SE / SEF', discipline: 'Enduro', regex: /\bsef?[\s-]?(?:125|250|300|450|500)(?:r|f)?\b|\bsef\b|\bse[\s-]?(?:125|250|300)\s?(?:factory|racing)\b|\bse\b(?=.*\b(?:sherco|enduro|factory)\b)/i },
];

const SPECIALIZED_OFFROAD_BRANDS = new Set(['ktm', 'husqvarna', 'gasgas', 'gas gas', 'beta', 'sherco']);
const OFFROAD_MULTI_BRANDS = new Set(['yamaha', 'honda', 'kawasaki', 'suzuki']);
const OFFROAD_CONTEXT_REGEX = /\b(motocross|enduro|cross|hard[\s-]?enduro|mx|wp[\s-]?xplor|kyb[\s-]?aos|showa[\s-]?(?:49|sff)|2t|tpi)\b/i;

function extractEngineCc(text, explicitCc) {
  if (explicitCc !== undefined && explicitCc !== null && Number.isFinite(Number(explicitCc)) && Number(explicitCc) > 0) {
    return Math.round(Number(explicitCc));
  }
  const match = String(text || '').match(/\b(\d{2,4})\s?(?:cc|cm3)\b/i);
  if (match) {
    return Number.parseInt(match[1], 10);
  }
  return null;
}

/**
 * Motor de filtrado estricto de dominio Motocross & Enduro.
 * Acepta ÚNICAMENTE repuestos compatibles con líneas MX / Enduro y descarta calles, scooters y autos.
 */
export function evaluateMotocrossEnduroFit({
  title = '',
  description = '',
  brand = '',
  model = '',
  category = '',
  engine_cc = null,
} = {}) {
  const combined = [title, description, brand, model, category].filter(Boolean).join(' ').trim();
  if (!combined) {
    return {
      accepted: false,
      reason: 'Sin título, marca o modelo verificable para validar compatibilidad MX/Enduro.',
      matchedSeries: [],
      rejectedTerms: ['EMPTY_METADATA'],
      discipline: null,
      engine_cc: null,
    };
  }

  const rejectedTerms = [];
  for (const rule of STREET_SCOOTER_AUTO_BLACKLIST) {
    if (rule.regex.test(combined)) {
      rejectedTerms.push(rule.label);
    }
  }

  if (rejectedTerms.length > 0) {
    return {
      accepted: false,
      reason: `Descartado por pertenecer a segmento no off-road (${rejectedTerms.join(', ')}).`,
      matchedSeries: [],
      rejectedTerms,
      discipline: null,
      engine_cc: extractEngineCc(combined, engine_cc),
    };
  }

  const parsedCc = extractEngineCc(combined, engine_cc);
  if (parsedCc !== null && (parsedCc < 45 || parsedCc > 700)) {
    return {
      accepted: false,
      reason: `Cilindraje ${parsedCc}cc fuera del rango técnico de Motocross / Enduro (50cc–690cc).`,
      matchedSeries: [],
      rejectedTerms: [`DISPLACEMENT_OUT_OF_RANGE_${parsedCc}CC`],
      discipline: null,
      engine_cc: parsedCc,
    };
  }

  const matchedSeries = [];
  let discipline = null;

  for (const rule of MX_ENDURO_SERIES_RULES) {
    if (rule.regex.test(combined)) {
      matchedSeries.push(rule.series);
      discipline = discipline && discipline !== rule.discipline ? 'Motocross / Enduro' : rule.discipline;
    }
  }

  const normalizedBrand = String(brand || '').trim().toLowerCase();
  const hasOffroadContext = OFFROAD_CONTEXT_REGEX.test(combined);

  if (matchedSeries.length === 0) {
    if (SPECIALIZED_OFFROAD_BRANDS.has(normalizedBrand) || (OFFROAD_MULTI_BRANDS.has(normalizedBrand) && hasOffroadContext)) {
      matchedSeries.push(`${brand.trim()} Off-Road`);
      discipline = 'Motocross / Enduro';
    } else if (hasOffroadContext) {
      matchedSeries.push('Especializada MX / Enduro');
      discipline = 'Motocross / Enduro';
    }
  }

  if (matchedSeries.length === 0) {
    return {
      accepted: false,
      reason: 'No coincide con ninguna serie verificada de Motocross ni Enduro (YZ, YZF, WR, CRF, CR, EXC, SX, SX-F, XC-W, FE, TE, FC, TC, KX, KXF, KLX, EC, MC, RM-Z, RM, RR, Xtrainer, SE, SEF).',
      matchedSeries: [],
      rejectedTerms: ['NO_MX_ENDURO_SERIES_MATCH'],
      discipline: null,
      engine_cc: parsedCc,
    };
  }

  return {
    accepted: true,
    reason: `Compatible con dominio estricto ${discipline} (${matchedSeries.join(', ')}).`,
    matchedSeries,
    rejectedTerms: [],
    discipline,
    engine_cc: parsedCc,
  };
}

export function filterMotocrossEnduroItems(items = [], { enforceStrict = true } = {}) {
  const acceptedItems = [];
  const rejectedSamples = [];

  for (const item of Array.isArray(items) ? items : []) {
    const verdict = evaluateMotocrossEnduroFit({
      title: item.title || item.name || '',
      description: item.description || '',
      brand: item.brand || item.motorcycle?.brand || '',
      model: item.model || item.compatible_models || item.motorcycle?.model || '',
      category: item.category || item.system_name || '',
      engine_cc: item.engine_cc ?? item.motorcycle?.engine_cc ?? null,
    });

    if (!enforceStrict || verdict.accepted) {
      acceptedItems.push({
        ...item,
        mx_enduro_filter: verdict,
        mx_enduro_badge: verdict.discipline || 'MX / Enduro',
      });
    } else if (rejectedSamples.length < 10) {
      rejectedSamples.push({
        title: item.title || item.name || 'Sin título',
        source: item.source_key || item.source || 'external',
        reason: verdict.reason,
      });
    }
  }

  return {
    acceptedItems,
    rejectedCount: Math.max(0, (Array.isArray(items) ? items.length : 0) - acceptedItems.length),
    rejectedSamples,
  };
}

export default {
  evaluateMotocrossEnduroFit,
  filterMotocrossEnduroItems,
};
