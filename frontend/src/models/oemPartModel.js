import { normalizeMotorcycle } from './motorcycleModel.js';

export function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function normalizeWorkshopOffer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    ...raw,
    id: Number(raw.id),
    workshop_id: Number(raw.workshop_id || raw.workshop?.id || 0),
    price_usd: Number(raw.price_usd || 0),
    price_crc: raw.price_crc ? Number(raw.price_crc) : 0,
    stock_qty: Number(raw.stock_qty || 0),
    delivery_days: Number(raw.delivery_days || 0),
    warranty_days: Number(raw.warranty_days || 30),
    workshop: raw.workshop || null,
  };
}

export function normalizeOemPart(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const offers = Array.isArray(raw.workshopOffers)
    ? raw.workshopOffers.map(normalizeWorkshopOffer).filter(Boolean)
    : [];
  const refUsd = Number(raw.reference_usd || 0);
  const refCrc = Number(raw.reference_crc || 0);

  return {
    ...raw,
    id: Number(raw.id),
    motorcycle_id: raw.motorcycle_id ? Number(raw.motorcycle_id) : null,
    oem_code: String(raw.oem_code || '').trim(),
    name: String(raw.name || 'Repuesto OEM').trim(),
    system_name: String(raw.system_name || 'Sistema OEM').trim(),
    verification_level: raw.verification_level || 'verificado',
    reference_usd: Number.isFinite(refUsd) ? refUsd : 0,
    reference_crc: Number.isFinite(refCrc) ? refCrc : 0,
    approved_offers_count: Number(raw.approved_offers_count ?? offers.length ?? 0),
    image_url: raw.image_url ? String(raw.image_url).trim() : '',
    motorcycle: raw.motorcycle ? normalizeMotorcycle(raw.motorcycle) : null,
    workshopOffers: offers,
  };
}

export function normalizeCompatibleHardware(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    ...raw,
    id: raw.id !== undefined ? Number(raw.id) : null,
    sku: String(raw.sku || '').trim(),
    name: String(raw.name || 'Equipo de Telemetría').trim(),
    category: String(raw.category || 'Hardware Compatible').trim(),
    brand: String(raw.brand || raw.manufacturer || 'APEX Telemetry CR').trim(),
    protocol: String(raw.protocol || 'BLE 5.0 / Inductivo').trim(),
    certification_level: String(raw.certification_level || 'Protocolo Abierto').trim(),
    supported_os: Array.isArray(raw.supported_os) ? raw.supported_os : [],
    price_usd: Number(raw.price_usd || 0),
    price_crc: Number(raw.price_crc || 0),
    image_url: raw.image_url ? String(raw.image_url).trim() : '',
    test_report: raw.test_report ? String(raw.test_report).trim() : '',
  };
}
