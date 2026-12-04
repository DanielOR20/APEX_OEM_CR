import { Op } from 'sequelize';
import { models } from '../models/index.js';
import { RuuviBleAdapter, decodeRuuviBleFrame } from '../services/motorHours/RuuviBleAdapter.js';
import {
  ApexEsp32Adapter,
  decodeEsp32InductivePayload,
} from '../services/motorHours/ApexEsp32Adapter.js';
import { ManualEntryAdapter } from '../services/motorHours/ManualEntryAdapter.js';
import {
  createMotorHoursValidationService,
  evaluateMaintenancePlansWear,
  normalizeTelemetryPayload,
} from '../services/motorHours/motorHoursValidationService.js';
import { createMotorHoursController } from '../controllers/motorHoursController.js';
import motorHoursRoutes from '../routes/motorHoursRoutes.js';
import hardwareRoutes from '../routes/hardwareRoutes.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function wrapRecord(store, record) {
  return Object.assign(record, {
    toJSON() {
      const clone = {};
      for (const [k, v] of Object.entries(this)) {
        if (typeof v !== 'function') clone[k] = v;
      }
      return clone;
    },
    async update(fields = {}) {
      Object.assign(record, fields, { updated_at: new Date() });
      return record;
    },
  });
}

function matchesWhere(row, where = {}) {
  for (const symbol of Object.getOwnPropertySymbols(where)) {
    if (symbol === Op.or) {
      const clauses = where[Op.or] || [];
      const anyMatch = clauses.some((clause) => matchesWhere(row, clause));
      if (!anyMatch) return false;
    }
  }

  for (const [key, expected] of Object.entries(where)) {
    const val = row[key];
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if (expected[Op.like] !== undefined) {
        const pattern = String(expected[Op.like]).replace(/^%|%$/g, '').toLowerCase();
        if (!String(val || '').toLowerCase().includes(pattern)) return false;
        continue;
      }
    }
    if (expected === null) {
      if (val !== null && val !== undefined) return false;
    } else if (val !== expected) {
      return false;
    }
  }
  return true;
}

function createMemoryTelemetryEnv() {
  const motos = [
    {
      id: 1,
      brand: 'Yamaha',
      model: 'YZ450F',
      year: 2024,
      engine_cc: 450,
    },
  ];
  const garages = [
    wrapRecord([], {
      id: 10,
      user_id: 7,
      motorcycle_id: 1,
      nickname: 'YZ450F #42',
      total_engine_hours: 25.0,
      hours_offset: 0,
      motorcycle: motos[0],
    }),
  ];
  const devices = [];
  const readings = [];
  const plans = [
    wrapRecord([], {
      id: 101,
      motorcycle_id: 1,
      user_id: null,
      service_key: 'cambio_aceite',
      interval_hours: 10.0,
      last_service_hours: 0,
      warning_threshold_pct: 80,
      task_title: 'Cambio de Aceite y Filtro Motor',
      system_name: 'Sistema de Lubricación y Bomba de Aceite',
      recommended_oem_codes: ['5TA-13440-00-00'],
      priority: 'alta',
      is_active: true,
    }),
    wrapRecord([], {
      id: 102,
      motorcycle_id: 1,
      user_id: null,
      service_key: 'valvulas',
      interval_hours: 30.0,
      last_service_hours: 0,
      warning_threshold_pct: 85,
      task_title: 'Inspección y Calibración de Válvulas',
      system_name: 'Culata, Válvulas y Distribución',
      recommended_oem_codes: ['BR8-12111-00-00'],
      priority: 'alta',
      is_active: true,
    }),
  ];
  const hardwareItems = [
    {
      id: 1,
      sku: 'HW-APEX-ESP32-01',
      name: 'APEX Inductive Link ESP32',
      brand: 'APEX Telemetry CR',
      protocol: 'Pulso Inductivo + BLE 5.0 / WiFi',
      certification_level: 'Certificado en Laboratorio',
      supported_os: ['Android Chrome 80+', 'Windows / macOS Chrome'],
      price_usd: 48.0,
      price_crc: 24614.0,
      test_report: 'Ensayo de banco 500 h',
      is_active: true,
    },
    {
      id: 2,
      sku: 'HW-RUUVI-PRO-MX',
      name: 'RuuviTag Pro MX Vibration Beacon',
      brand: 'Ruuvi Innovations',
      protocol: 'BLE 5.0 Protocolo Abierto (Data Format 5)',
      certification_level: 'Protocolo Abierto',
      supported_os: ['Android Chrome / Edge'],
      price_usd: 59.0,
      price_crc: 30255.0,
      test_report: 'Validado bajo protocolo abierto Ruuvi RAWv2',
      is_active: true,
    },
    {
      id: 3,
      sku: 'HW-KIT-IND-IP68',
      name: 'Kit Sensor Inductivo + Carcasa IP68',
      brand: 'APEX Telemetry CR',
      protocol: 'Señal Inductiva Encapsulada (2 hilos)',
      certification_level: 'Requiere Adaptador',
      supported_os: ['Compatible con APEX Inductive Link ESP32'],
      price_usd: 34.5,
      price_crc: 17692.0,
      test_report: 'Prueba de inmersión 2 m por 4 horas',
      is_active: true,
    },
  ];
  const auditLogs = [];

  let nextDeviceId = 1;
  let nextReadingId = 1;
  let nextPlanId = 200;

  const garageModel = {
    async findOne({ where }) {
      return garages.find((g) => matchesWhere(g, where)) || null;
    },
  };
  const motoModel = {};
  const deviceModel = {
    async findOne({ where }) {
      const matched = devices.filter((d) => matchesWhere(d, where));
      return matched.length > 0 ? matched[matched.length - 1] : null;
    },
    async create(fields) {
      const rec = wrapRecord(devices, {
        id: nextDeviceId++,
        created_at: new Date(),
        updated_at: new Date(),
        ...fields,
      });
      devices.push(rec);
      return rec;
    },
  };
  const readingModel = {
    async findOne({ where }) {
      return readings.find((r) => matchesWhere(r, where)) || null;
    },
    async findAll({ where, limit }) {
      const matched = readings
        .filter((r) => matchesWhere(r, where))
        .sort((a, b) => b.id - a.id);
      return limit ? matched.slice(0, limit) : matched;
    },
    async create(fields) {
      const rec = wrapRecord(readings, {
        id: nextReadingId++,
        created_at: new Date(),
        ...fields,
      });
      readings.push(rec);
      return rec;
    },
  };
  const planModel = {
    async findOne({ where }) {
      return plans.find((p) => matchesWhere(p, where)) || null;
    },
    async findAll({ where }) {
      return plans
        .filter((p) => matchesWhere(p, where))
        .sort((a, b) => Number(a.interval_hours) - Number(b.interval_hours));
    },
    async create(fields) {
      const rec = wrapRecord(plans, {
        id: nextPlanId++,
        created_at: new Date(),
        updated_at: new Date(),
        ...fields,
      });
      plans.push(rec);
      return rec;
    },
  };
  const hardwareModel = {
    async findAll({ where }) {
      return hardwareItems.filter((h) => matchesWhere(h, where));
    },
  };
  const auditModel = {
    async create(entry) {
      auditLogs.push(entry);
      return entry;
    },
  };

  const service = createMotorHoursValidationService({
    garageModel,
    motoModel,
    deviceModel,
    readingModel,
    planModel,
    hardwareModel,
    auditModel,
    runInTransaction: async (cb) => cb({ id: 'mem-tx' }),
  });

  return { service, garages, devices, readings, plans, auditLogs };
}

describe('Motor Hours Integration Adapters, Anti-Anomaly Engine & Compatible Hardware', () => {
  test('Sequelize telemetry models expose required hours_offset, idempotency_key, and certification_level attributes', () => {
    expect(models.UserGarage.rawAttributes).toHaveProperty('total_engine_hours');
    expect(models.UserGarage.rawAttributes).toHaveProperty('hours_offset');
    expect(models.HourMeterDevice.rawAttributes).toHaveProperty('hours_offset');
    expect(models.MotorHourReading.rawAttributes).toHaveProperty('idempotency_key');
    expect(models.MotorHourReading.rawAttributes).toHaveProperty('status');
    expect(models.CompatibleHardwareItem.rawAttributes).toHaveProperty('certification_level');
    expect(models.CompatibleHardwareItem.rawAttributes).toHaveProperty('supported_os');
  });

  test('RuuviBleAdapter decodes Format 5 frames, compact hex uint32 seconds, JSON runtime, and rejects empty payloads', () => {
    // 24-byte Ruuvi RAWv2 Format 5 payload (byte[0]=0x05, battery=3000mV at 13..14, move=20 at 15, seq=400 at 16..17)
    const fmt5 = Buffer.alloc(24, 0);
    fmt5[0] = 0x05;
    fmt5.writeUInt16BE((3000 - 1600) << 5, 13);
    fmt5[15] = 20;
    fmt5.writeUInt16BE(400, 16);

    const decoded5 = decodeRuuviBleFrame({ raw_frame: fmt5.toString('hex') });
    expect(decoded5.movementCounter).toBe(20);
    expect(decoded5.batteryMv).toBe(3000);
    expect(decoded5.hours).toBeCloseTo(7.0, 2);

    // Compact 8-byte payload: 5400 seconds = 1.50 hours
    const compact = Buffer.alloc(8, 0);
    compact.writeUInt32BE(5400, 0);
    compact[4] = 9;
    compact.writeUInt16BE(2950, 5);
    const decodedCompact = decodeRuuviBleFrame({ ble_hex: compact.toString('hex') });
    expect(decodedCompact.hours).toBe(1.5);
    expect(decodedCompact.movementCounter).toBe(9);
    expect(decodedCompact.batteryMv).toBe(2950);

    const contract = RuuviBleAdapter.parse({
      motorcycle_id: 1,
      device_serial: 'RUUVI-AA-BB',
      reading_hours: 29.4,
    });
    expect(contract.capture_method).toBe('automatic_ble');
    expect(contract.connection_type).toBe('ble_gatt_open');
    expect(contract.reading_hours).toBe(29.4);
    expect(contract.idempotency_key).toBeTruthy();

    expect(() => decodeRuuviBleFrame({})).toThrow(/INVALID_RUUVI_BLE_FRAME|trama BLE/i);
  });

  test('ApexEsp32Adapter normalizes minutes and inductive pulses and validates voltage and serial', () => {
    expect(decodeEsp32InductivePayload({ engine_minutes: 150, voltage_mv: 3300 }).hours).toBe(2.5);
    expect(
      decodeEsp32InductivePayload({ pulse_count: 90000, pulses_per_hour: 60000 }).hours
    ).toBe(1.5);

    const parsed = ApexEsp32Adapter.parse({
      motorcycle_id: 1,
      device_serial: 'ESP32-APEX-9042',
      engine_minutes: 1860,
      rpm_avg: 4200,
    });
    expect(parsed.capture_method).toBe('adapter_esp32');
    expect(parsed.connection_type).toBe('inductive_esp32_ble');
    expect(parsed.reading_hours).toBe(31.0);

    expect(() =>
      decodeEsp32InductivePayload({ reading_hours: 10, voltage_mv: 99999 })
    ).toThrow(/voltaje/i);
    expect(() =>
      ApexEsp32Adapter.parse({ motorcycle_id: 1, reading_hours: 10 })
    ).toThrow(/serie/i);
  });

  test('ManualEntryAdapter validates hours, blocks SSRF URLs, and normalizes safe evidence URLs', () => {
    const valid = ManualEntryAdapter.parse({
      motorcycle_id: 1,
      reading_hours: 28.5,
      evidence_url: 'https://cdn.apex-oem.cr/evidence/meter-28.jpg',
    });
    expect(valid.capture_method).toBe('manual');
    expect(valid.connection_type).toBe('manual_entry');
    expect(valid.evidence_url).toBe('https://cdn.apex-oem.cr/evidence/meter-28.jpg');

    expect(() =>
      normalizeTelemetryPayload({ capture_method: 'manual', motorcycle_id: 1 })
    ).toThrow(/lectura actual/i);

    expect(() =>
      ManualEntryAdapter.parse({
        motorcycle_id: 1,
        reading_hours: 28.5,
        evidence_url: 'http://127.0.0.1:8080/internal-admin',
      })
    ).toThrow();
  });

  test('Validation engine deduplicates idempotency_key, flags downward anomalies, handles meter replacement offsets, and resets services', async () => {
    const env = createMemoryTelemetryEnv();

    // 1. Initial telemetry lookup clones user plans and calculates overdue oil change @ 25.0 h
    const initial = await env.service.getMotorcycleTelemetry(7, 1);
    expect(initial.total_engine_hours).toBe(25.0);
    expect(initial.maintenance_plans.length).toBe(2);
    expect(initial.alerts[0].alert_level).toBe('red'); // 25h / 10h = overdue

    // 2. Normal monotonic BLE sync increases hours cleanly and deduplicates repeated key
    const sync1 = await env.service.syncReading(7, {
      motorcycle_id: 1,
      capture_method: 'automatic_ble',
      device_serial: 'RUUVI-001',
      reading_hours: 28.6,
      idempotency_key: 'ble-key-28-6',
    });
    expect(sync1.accepted).toBe(true);
    expect(sync1.deduplicated).toBe(false);
    expect(sync1.state.total_engine_hours).toBe(28.6);
    expect(env.devices).toHaveLength(1);
    expect(env.readings).toHaveLength(1);

    const dupSync = await env.service.syncReading(7, {
      motorcycle_id: 1,
      capture_method: 'automatic_ble',
      device_serial: 'RUUVI-001',
      reading_hours: 28.6,
      idempotency_key: 'ble-key-28-6',
    });
    expect(dupSync.deduplicated).toBe(true);
    expect(env.readings).toHaveLength(1);

    // 3. Lower reading without confirmation is blocked as flagged_anomaly without mutating garage hours
    const anomaly = await env.service.syncReading(7, {
      motorcycle_id: 1,
      capture_method: 'adapter_esp32',
      device_serial: 'ESP32-NEW-01',
      reading_hours: 1.4,
      idempotency_key: 'esp32-anom-1-4',
    });
    expect(anomaly.accepted).toBe(false);
    expect(anomaly.anomaly_detected).toBe(true);
    expect(anomaly.status).toBe('flagged_anomaly');
    expect(anomaly.suggested_offset).toBe(28.6);
    expect(env.garages[0].total_engine_hours).toBe(28.6);

    // 4. Meter replacement applies +28.6h cumulative offset -> 28.6 + 1.4 = 30.0h
    const replaced = await env.service.syncReading(7, {
      motorcycle_id: 1,
      capture_method: 'adapter_esp32',
      device_serial: 'ESP32-NEW-01',
      reading_hours: 1.4,
      anomaly_resolution: 'meter_replacement',
      idempotency_key: 'esp32-replace-1-4',
    });
    expect(replaced.accepted).toBe(true);
    expect(replaced.state.total_engine_hours).toBe(30.0);
    expect(replaced.state.hours_offset).toBe(28.6);

    // 5. Audited correction requires note >= 5 chars and overrides total hours when confirmed
    await expect(
      env.service.syncReading(7, {
        motorcycle_id: 1,
        capture_method: 'manual',
        reading_hours: 22.0,
        anomaly_resolution: 'audited_correction',
        notes: 'ok',
      })
    ).rejects.toThrow(/justificación auditada/i);

    const corrected = await env.service.syncReading(7, {
      motorcycle_id: 1,
      capture_method: 'manual',
      reading_hours: 22.0,
      anomaly_resolution: 'audited_correction',
      notes: 'Cambio completo de bloque de motor y ajuste de reloj.',
    });
    expect(corrected.accepted).toBe(true);
    expect(corrected.status).toBe('corrected');
    expect(corrected.state.total_engine_hours).toBe(22.0);
    expect(corrected.state.hours_offset).toBe(0);

    // 6. Custom interval update + service execution reset drops wear back to 0% green
    const oilPlan = corrected.state.maintenance_plans.find((p) => p.service_key === 'cambio_aceite');
    await env.service.upsertMaintenancePlan(7, {
      motorcycle_id: 1,
      plan_id: oilPlan.id,
      task_title: 'Cambio de Aceite Racing 10W-50',
      system_name: oilPlan.system_name,
      interval_hours: 12,
    });
    const resetResult = await env.service.recordExecutedService(7, {
      motorcycle_id: 1,
      plan_id: oilPlan.id,
    });
    const resetOil = resetResult.state.maintenance_plans.find(
      (p) => p.id === oilPlan.id
    );
    expect(resetOil.last_service_hours).toBe(22.0);
    expect(resetOil.progress_pct).toBe(0);
    expect(resetOil.alert_level).toBe('green');
    expect(evaluateMaintenancePlansWear([oilPlan], 22.0).plans[0].hours_used).toBeGreaterThanOrEqual(0);
  });

  test('Controller returns HTTP 409 on anomaly and HTTP 200 on valid sync / hardware catalog queries', async () => {
    const env = createMemoryTelemetryEnv();
    const controller = createMotorHoursController({ service: env.service });

    const reqAnomaly = {
      user: { id: 7 },
      body: {
        motorcycle_id: 1,
        capture_method: 'manual',
        reading_hours: 5.0,
      },
    };
    const resAnomaly = createMockRes();
    await controller.syncMotorHours(reqAnomaly, resAnomaly, (e) => {
      throw e;
    });
    expect(resAnomaly.statusCode).toBe(409);
    expect(resAnomaly.body.anomaly_detected).toBe(true);
    expect(resAnomaly.body.error.code).toBe('MOTOR_HOURS_ANOMALY');

    const reqHardware = { query: { certification_level: 'Protocolo Abierto' } };
    const resHardware = createMockRes();
    await controller.listCompatibleHardware(reqHardware, resHardware, (e) => {
      throw e;
    });
    expect(resHardware.statusCode).toBe(200);
    expect(resHardware.body.data).toHaveLength(1);
    expect(resHardware.body.data[0].sku).toBe('HW-RUUVI-PRO-MX');

    // Router paths check
    const motorPaths = motorHoursRoutes.stack
      .filter((layer) => layer.route)
      .map((layer) => layer.route.path);
    expect(motorPaths).toEqual(
      expect.arrayContaining(['/sync', '/motorcycle/:id', '/maintenance-plans', '/services'])
    );
    const hwPaths = hardwareRoutes.stack
      .filter((layer) => layer.route)
      .map((layer) => layer.route.path);
    expect(hwPaths).toContain('/compatible');
  });
});
