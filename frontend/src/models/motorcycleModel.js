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

export function formatMotorcycleTitle(moto) {
  if (!moto) return 'Motocicleta OEM';
  return [moto.brand || moto.make, moto.model, moto.year ? `(${moto.year})` : null]
    .filter(Boolean)
    .join(' ');
}
