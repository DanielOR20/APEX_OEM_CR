import { AppError } from '../../middlewares/errorHandler.js';
import { buildNormalizedTelemetryContract } from './telemetryContract.js';

/**
 * Interpreta telemetría por pulsos inductivos de bujía / encendido desde módulo APEX ESP32.
 */
export function decodeEsp32InductivePayload(raw = {}) {
  const voltageMv = raw.voltage_mv !== undefined ? Number(raw.voltage_mv) : 3300;
  if (!Number.isFinite(voltageMv) || voltageMv < 0 || voltageMv > 24000) {
    throw new AppError('Lectura de voltaje ESP32 fuera de rango eléctrico.', 400, 'INVALID_ESP32_VOLTAGE');
  }

  let computedHours = null;
  if (raw.reading_hours !== undefined || raw.hours !== undefined) {
    computedHours = Number(raw.reading_hours ?? raw.hours);
  } else if (raw.engine_minutes !== undefined) {
    computedHours = Number(raw.engine_minutes) / 60;
  } else if (raw.pulse_count !== undefined) {
    // 1 pulso cada 2 giros en 4T @ ~2000 RPM promedio ≈ 60,000 pulsos/hora (calibrable vía pulses_per_hour)
    const pulsesPerHour = Number(raw.pulses_per_hour) > 0 ? Number(raw.pulses_per_hour) : 60000;
    computedHours = Number(raw.pulse_count) / pulsesPerHour;
  }

  if (computedHours === null || !Number.isFinite(computedHours)) {
    throw new AppError(
      'El paquete ESP32 debe incluir reading_hours, engine_minutes o pulse_count.',
      400,
      'INVALID_ESP32_PAYLOAD'
    );
  }

  return {
    hours: Number(computedHours.toFixed(2)),
    pulseCount: Number(raw.pulse_count || 0),
    rpmAvg: Number(raw.rpm_avg || 0),
    voltageMv,
    firmwareVersion: raw.firmware_version || 'apex-esp32-v2.4',
  };
}

export const ApexEsp32Adapter = {
  protocolName: 'APEX Inductive Pulse ESP32',
  parse(rawInput = {}) {
    const decoded = decodeEsp32InductivePayload(rawInput);
    const serial = String(rawInput.device_serial || '').trim();
    if (!serial || serial.length < 4) {
      throw new AppError(
        'Debes indicar el número de serie del módulo adaptador ESP32 (ej. ESP32-APEX-9042).',
        400,
        'ESP32_SERIAL_REQUIRED'
      );
    }

    return buildNormalizedTelemetryContract({
      motorcycle_id: rawInput.motorcycle_id,
      device_serial: serial,
      manufacturer: rawInput.manufacturer || 'APEX Telemetry CR',
      model: rawInput.model || 'APEX Inductive Link ESP32',
      reading_hours: decoded.hours,
      capture_method: 'adapter_esp32',
      connection_type: rawInput.connection_type || 'inductive_esp32_ble',
      idempotency_key: rawInput.idempotency_key,
      recorded_at: rawInput.recorded_at,
      notes:
        rawInput.notes ||
        `Pulso inductivo ESP32 (${decoded.firmwareVersion}${decoded.rpmAvg ? `, ${decoded.rpmAvg} RPM` : ''}).`,
      raw_metadata: decoded,
    });
  },
};

export default ApexEsp32Adapter;
