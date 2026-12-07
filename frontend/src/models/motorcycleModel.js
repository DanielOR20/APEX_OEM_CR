export function normalizeMotorcycle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const brand = String(raw.brand || raw.make || '').trim();
  const model = String(raw.model || '').trim();
  const year = raw.year ? Number(raw.year) : null;
  const engineCc =
    raw.engine_cc !== undefined && raw.engine_cc !== null
      ? Number(raw.engine_cc)
      : raw.displacement_cc !== undefined && raw.displacement_cc !== null
      ? Number(raw.displacement_cc)
      : null;

  return {
    ...raw,
    id: raw.id !== undefined ? Number(raw.id) : null,
    brand,
    model,
    year,
    version: raw.version || 'Standard',
    engine_cc: Number.isFinite(engineCc) ? engineCc : null,
    category: raw.category || 'Motocicleta OEM',
    image_url: raw.image_url ? String(raw.image_url).trim() : '',
    display_label: [brand, model, year].filter(Boolean).join(' '),
  };
}

export function normalizeGarageEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const motorcycle = normalizeMotorcycle(raw.motorcycle);
  const photoUrl = String(raw.photo_url || motorcycle?.image_url || '').trim();
  return {
    ...raw,
    id: Number(raw.id),
    user_id: raw.user_id !== undefined ? Number(raw.user_id) : null,
    motorcycle_id: Number(raw.motorcycle_id || motorcycle?.id || 0),
    nickname: raw.nickname ? String(raw.nickname).trim() : '',
    vin: raw.vin ? String(raw.vin).trim().toUpperCase() : '',
    photo_url: photoUrl,
    total_engine_hours: Number(raw.total_engine_hours || 0),
    hours_offset: Number(raw.hours_offset || 0),
    motorcycle,
  };
}

export const MX_ENDURO_BRAND_ORDER = [
  'Yamaha',
  'Honda',
  'KTM',
  'Kayo',
  'GasGas',
  'Husqvarna',
  'Suzuki',
  'Kawasaki',
  'Beta',
  'Sherco',
];

export const MOTO_YEAR_RANGE_MIN = 1988;
export const MOTO_YEAR_RANGE_MAX = 2027;
export const MOTO_YEAR_OPTIONS = Array.from(
  { length: MOTO_YEAR_RANGE_MAX - MOTO_YEAR_RANGE_MIN + 1 },
  (_, idx) => MOTO_YEAR_RANGE_MAX - idx
);

export function groupVehiclesByBrand(vehicles = [], { brandFilter = '', yearFilter = '' } = {}) {
  const safeList = Array.isArray(vehicles) ? vehicles : [];
  const brandNeedle = String(brandFilter || '').trim().toLowerCase();
  const yearNum = yearFilter ? Number(yearFilter) : 0;

  const fullBrandYears = new Map();
  const availableYearsSet = new Set();

  for (const v of safeList) {
    if (!v?.brand) continue;
    const bKey = String(v.brand).trim();
    const yr = Number(v.year || 0);
    if (yr > 0) {
      availableYearsSet.add(yr);
      const prev = fullBrandYears.get(bKey) || { min: yr, max: yr };
      fullBrandYears.set(bKey, {
        min: Math.min(prev.min, yr),
        max: Math.max(prev.max, yr),
      });
    }
  }

  const grouped = new Map();
  for (const v of safeList) {
    if (!v?.brand) continue;
    const brandName = String(v.brand).trim();
    const yr = Number(v.year || 0);
    if (brandNeedle && brandName.toLowerCase() !== brandNeedle) continue;
    if (yearNum > 0 && yr !== yearNum) continue;

    if (!grouped.has(brandName)) grouped.set(brandName, []);
    grouped.get(brandName).push(v);
  }

  const orderIdx = (brandName) => {
    const idx = MX_ENDURO_BRAND_ORDER.findIndex(
      (b) => b.toLowerCase() === String(brandName).toLowerCase()
    );
    return idx >= 0 ? idx : MX_ENDURO_BRAND_ORDER.length + 1;
  };

  const brandGroups = Array.from(grouped.entries())
    .sort(([a], [b]) => {
      const diff = orderIdx(a) - orderIdx(b);
      return diff !== 0 ? diff : a.localeCompare(b, 'es');
    })
    .map(([brandName, items]) => {
      const span = fullBrandYears.get(brandName);
      const yearSpanLabel = span
        ? span.min === span.max
          ? `${span.min}`
          : `${span.min}–${span.max}`
        : '1990–2027';
      const sortedItems = [...items].sort((a, b) => {
        const mCmp = String(a.model || '').localeCompare(String(b.model || ''), 'es');
        if (mCmp !== 0) return mCmp;
        return Number(b.year || 0) - Number(a.year || 0);
      });
      return {
        brand: brandName,
        yearSpanLabel,
        label: `${brandName} (${yearSpanLabel})`,
        items: sortedItems,
      };
    });

  const allBrands = Array.from(fullBrandYears.keys()).sort((a, b) => {
    const diff = orderIdx(a) - orderIdx(b);
    return diff !== 0 ? diff : a.localeCompare(b, 'es');
  });

  const allYears = Array.from(availableYearsSet).sort((a, b) => b - a);

  return {
    brandGroups,
    allBrands,
    allYears,
  };
}

export function formatMotorcycleTitle(moto) {
  if (!moto) return 'Motocicleta OEM';
  return [moto.brand || moto.make, moto.model, moto.year ? `(${moto.year})` : null]
    .filter(Boolean)
    .join(' ');
}
