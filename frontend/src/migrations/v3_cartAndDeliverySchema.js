/**
 * Migración v3: normaliza selección de hardware compatible y metadatos de entrega/lealtad.
 */
export const migrationId = 'v3_cartAndDeliverySchema';
export const targetVersion = 3;
export const HARDWARE_CART_KEY = 'apex_hardware_cart';
export const DELIVERY_META_KEY = 'apex_delivery_metadata';

export function up(storage = globalThis?.localStorage) {
  if (!storage) return { migrated: false, reason: 'storage_unavailable' };

  let cleanCart = [];
  try {
    const rawCart = storage.getItem(HARDWARE_CART_KEY);
    const parsed = rawCart ? JSON.parse(rawCart) : [];
    if (Array.isArray(parsed)) {
      cleanCart = parsed
        .filter((item) => item && item.sku)
        .map((item) => ({
          id: item.id || null,
          sku: String(item.sku),
          name: String(item.name || 'Equipo de Telemetría'),
          price_usd: Number(item.price_usd || 0),
          price_crc: Number(item.price_crc || 0),
          added_at: item.added_at || new Date().toISOString(),
        }));
    }
  } catch {
    cleanCart = [];
  }
  storage.setItem(HARDWARE_CART_KEY, JSON.stringify(cleanCart));

  let deliveryMeta = {
    schema_version: targetVersion,
    trusted_customer_cache: false,
    last_zone: 'gam',
    updated_at: new Date().toISOString(),
  };
  try {
    const rawMeta = JSON.parse(storage.getItem(DELIVERY_META_KEY) || 'null');
    if (rawMeta && typeof rawMeta === 'object') {
      deliveryMeta = { ...deliveryMeta, ...rawMeta, schema_version: targetVersion };
    }
  } catch {
    // Mantiene defaults limpios
  }
  storage.setItem(DELIVERY_META_KEY, JSON.stringify(deliveryMeta));

  return { migrated: true, version: targetVersion, hardwareItems: cleanCart.length };
}
