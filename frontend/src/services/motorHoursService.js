import { apiClient } from './apiClient.js';
import { MOTOR_HOURS_QUEUE_KEY } from '../migrations/v2_offlineMotorHoursQueue.js';
import {
  normalizeCompatibleHardware,
  normalizeMotorHoursTelemetry,
} from '../models/index.js';

export function readOfflineMotorHoursQueue(storage = globalThis?.localStorage) {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(MOTOR_HOURS_QUEUE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMotorHoursReading(payload, storage = globalThis?.localStorage) {
  if (!storage || !payload?.motorcycle_id) return [];
  const queue = readOfflineMotorHoursQueue(storage);
  const idempotencyKey =
    payload.idempotency_key || `offline_${payload.motorcycle_id}_${Date.now()}`;
  const item = {
    id: `mq_${Date.now()}`,
    motorcycle_id: Number(payload.motorcycle_id),
    capture_method: payload.capture_method || 'manual',
    reading_hours: Number(payload.reading_hours || 0),
    device_serial: payload.device_serial || null,
    idempotency_key: idempotencyKey,
    queued_at: new Date().toISOString(),
    retries: 0,
    payload: { ...payload, idempotency_key: idempotencyKey },
  };
  const next = [...queue.filter((q) => q.idempotency_key !== idempotencyKey), item];
  storage.setItem(MOTOR_HOURS_QUEUE_KEY, JSON.stringify(next));
  return next;
}

export const motorHoursService = {
  async getMotorcycleTelemetry(motorcycleId) {
    const { data } = await apiClient.get(`/motor-hours/motorcycle/${motorcycleId}`);
    return normalizeMotorHoursTelemetry(data?.data || null);
  },

  async syncReading(payload) {
    try {
      const { data } = await apiClient.post('/motor-hours/sync', payload);
      const resData = data?.data || {};
      return {
        ...resData,
        state: normalizeMotorHoursTelemetry(resData.state),
      };
    } catch (error) {
      // Si es error de red (sin conexión), encola automáticamente en apex_motor_hours_queue
      if (!error?.response) {
        const queued = enqueueOfflineMotorHoursReading(payload);
        return {
          queuedOffline: true,
          queueLength: queued.length,
          message: 'Sin conexión de red. Lectura guardada localmente para sincronizar al reconectar.',
        };
      }
      throw error;
    }
  },

  async flushOfflineQueue(storage = globalThis?.localStorage) {
    const queue = readOfflineMotorHoursQueue(storage);
    if (queue.length === 0) return { flushed: 0, remaining: 0 };

    const remaining = [];
    let flushed = 0;
    for (const item of queue) {
      try {
        await apiClient.post('/motor-hours/sync', item.payload || item);
        flushed += 1;
      } catch (err) {
        if (!err?.response) {
          remaining.push({ ...item, retries: Number(item.retries || 0) + 1 });
        }
      }
    }
    if (storage) {
      storage.setItem(MOTOR_HOURS_QUEUE_KEY, JSON.stringify(remaining));
    }
    return { flushed, remaining: remaining.length };
  },

  async upsertMaintenancePlan(payload) {
    const { data } = await apiClient.post('/motor-hours/maintenance-plans', payload);
    const resData = data?.data || {};
    return {
      ...resData,
      state: normalizeMotorHoursTelemetry(resData.state),
    };
  },

  async recordExecutedService({ motorcycle_id, plan_id, service_hours, notes }) {
    const { data } = await apiClient.post('/motor-hours/services', {
      motorcycle_id,
      plan_id,
      service_hours,
      notes,
    });
    const resData = data?.data || {};
    return {
      ...resData,
      state: normalizeMotorHoursTelemetry(resData.state),
    };
  },

  async listCompatibleHardware(params = {}) {
    const { data } = await apiClient.get('/hardware/compatible', { params });
    const items = Array.isArray(data?.data) ? data.data : [];
    return items.map(normalizeCompatibleHardware).filter(Boolean);
  },
};

export default motorHoursService;
