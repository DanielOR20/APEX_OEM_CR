import crypto from 'node:crypto';
import { AppError } from '../../middlewares/errorHandler.js';

export function buildNormalizedTelemetryContract({
  motorcycle_id,
  device_serial = null,
  manufacturer,
  model,
  reading_hours,
  capture_method,
  connection_type,
  idempotency_key = null,
  recorded_at = null,
  evidence_url = null,
  notes = null,
  raw_metadata = null,
}) {
  const cleanMotoId = Number(motorcycle_id);
  if (!Number.isInteger(cleanMotoId) || cleanMotoId <= 0) {
    throw new AppError(
      'El campo motorcycle_id es obligatorio para asociar la lectura del horómetro.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const parsedHours = Number(reading_hours);
  if (!Number.isFinite(parsedHours) || parsedHours < 0 || parsedHours > 20000) {
    throw new AppError(
      'La lectura de horas debe estar entre 0.0 y 20,000.0 horas.',
      400,
      'INVALID_READING_HOURS'
    );
  }

  const roundedHours = Math.round((parsedHours + Number.EPSILON) * 100) / 100;
  const isoTimestamp = recorded_at ? new Date(recorded_at) : new Date();
  if (Number.isNaN(isoTimestamp.getTime())) {
    throw new AppError('La fecha recorded_at es inválida.', 400, 'INVALID_RECORDED_AT');
  }

  const cleanKey =
    idempotency_key && String(idempotency_key).trim()
      ? String(idempotency_key).trim().slice(0, 120)
      : `mh_${capture_method}_${cleanMotoId}_${crypto.randomUUID().slice(0, 12)}`;

  return {
    motorcycle_id: cleanMotoId,
    device_serial: device_serial ? String(device_serial).trim().slice(0, 80) : null,
    manufacturer: String(manufacturer || 'APEX').trim().slice(0, 80),
    model: String(model || 'Standard').trim().slice(0, 80),
    reading_hours: roundedHours,
    capture_method,
    connection_type: String(connection_type || capture_method).trim().slice(0, 60),
    idempotency_key: cleanKey,
    recorded_at: isoTimestamp,
    evidence_url: evidence_url ? String(evidence_url).trim().slice(0, 500) : null,
    notes: notes ? String(notes).trim().slice(0, 1000) : null,
    raw_metadata,
  };
}
