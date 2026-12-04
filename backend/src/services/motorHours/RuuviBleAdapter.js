import { AppError } from '../../middlewares/errorHandler.js';
import { buildNormalizedTelemetryContract } from './telemetryContract.js';

/**
 * Decodifica tramas abiertas BLE de vibración / movimiento (formato RuuviTag Pro Data Format 5
 * o carga hex/JSON proveniente de Web Bluetooth API navigator.bluetooth).
 */
export function decodeRuuviBleFrame(raw = {}) {
  if (typeof raw.reading_hours === 'number' || typeof raw.hours === 'number') {
    const val = raw.reading_hours ?? raw.hours;
    return { hours: Number(val), movementCounter: Number(raw.movement_counter || 0), batteryMv: Number(raw.battery_mv || 3000) };
  }

  // Trama hexadecimal Ruuvi (ejemplo Data Format 5: 0x05 ... bytes de movimiento + segundos acumulados)
  const hex = String(raw.raw_frame || raw.ble_hex || '').replace(/[^0-9a-fA-F]/g, '');
  if (hex.length >= 16) {
    const buf = Buffer.from(hex, 'hex');
    const formatByte = buf[0];
    if (formatByte === 0x05 && buf.length >= 24) {
      const movementCounter = buf[15];
      const measurementSeq = buf.readUInt16BE(16);
      const batteryInfo = buf.readUInt16BE(13);
      const batteryMv = (batteryInfo >> 5) + 1600;
      const estimatedHours =
        raw.runtime_seconds !== undefined
          ? Number(raw.runtime_seconds) / 3600
          : Number(((movementCounter * 0.15) + (measurementSeq * 0.01)).toFixed(2));
      return { hours: estimatedHours, movementCounter, batteryMv };
    }

    // Trama compacta de 8+ bytes: 4 bytes uint32 BE segundos de vibración activa
    const engineSeconds = buf.readUInt32BE(0);
    return {
      hours: Number((engineSeconds / 3600).toFixed(2)),
      movementCounter: buf[4] ?? 0,
      batteryMv: buf.length >= 7 ? buf.readUInt16BE(5) : 3000,
    };
  }

  if (raw.runtime_seconds !== undefined) {
    return {
      hours: Number((Number(raw.runtime_seconds) / 3600).toFixed(2)),
      movementCounter: Number(raw.movement_counter || 0),
      batteryMv: Number(raw.battery_mv || 3000),
    };
  }

  throw new AppError(
    'La trama BLE Ruuvi no contiene horas válidas ni payload hexadecimal decodificable.',
    400,
    'INVALID_RUUVI_BLE_FRAME'
  );
}

export const RuuviBleAdapter = {
  protocolName: 'Ruuvi Open BLE Broadcast',
  parse(rawInput = {}) {
    const decoded = decodeRuuviBleFrame(rawInput);
    const serial =
      rawInput.device_serial ||
      rawInput.mac_address ||
      `RUUVI-${String(rawInput.motorcycle_id || '0').padStart(4, '0')}`;

    return buildNormalizedTelemetryContract({
      motorcycle_id: rawInput.motorcycle_id,
      device_serial: serial,
      manufacturer: rawInput.manufacturer || 'Ruuvi Innovations',
      model: rawInput.model || 'RuuviTag Pro MX Beacon',
      reading_hours: decoded.hours,
      capture_method: 'automatic_ble',
      connection_type: rawInput.connection_type || 'ble_gatt_open',
      idempotency_key: rawInput.idempotency_key,
      recorded_at: rawInput.recorded_at,
      notes:
        rawInput.notes ||
        `Lectura BLE decodificada (${decoded.movementCounter} eventos vibración, ${decoded.batteryMv} mV).`,
      raw_metadata: decoded,
    });
  },
};

export default RuuviBleAdapter;
