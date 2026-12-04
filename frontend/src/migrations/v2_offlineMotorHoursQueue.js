/**
 * Migración v2: inicializa y sanea la cola persistente `apex_motor_hours_queue`
 * para almacenar lecturas de horómetros BLE/ESP32/Manuales cuando el piloto está sin conexión.
 */
export const migrationId = 'v2_offlineMotorHoursQueue';
export const targetVersion = 2;
export const MOTOR_HOURS_QUEUE_KEY = 'apex_motor_hours_queue';

export function up(storage = globalThis?.localStorage) {
  if (!storage) return { migrated: false, reason: 'storage_unavailable' };

  let normalizedQueue = [];
  try {
    const raw = storage.getItem(MOTOR_HOURS_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      normalizedQueue = parsed
        .filter((item) => item && typeof item === 'object' && item.motorcycle_id)
        .map((item, idx) => ({
          id: item.id || `mq_${Date.now()}_${idx}`,
          motorcycle_id: Number(item.motorcycle_id),
          capture_method: item.capture_method || 'manual',
          reading_hours: Number(item.reading_hours || 0),
          device_serial: item.device_serial || null,
          idempotency_key:
            item.idempotency_key ||
            `offline_${item.motorcycle_id}_${Date.now()}_${idx}`,
          queued_at: item.queued_at || new Date().toISOString(),
          retries: Number(item.retries || 0),
          payload: item.payload || item,
        }));
    }
  } catch {
    normalizedQueue = [];
  }

  storage.setItem(MOTOR_HOURS_QUEUE_KEY, JSON.stringify(normalizedQueue));
  return { migrated: true, version: targetVersion, queuedItems: normalizedQueue.length };
}
