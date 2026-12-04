import { AppError } from '../../middlewares/errorHandler.js';
import { assertSafeEvidenceOrExternalUrl } from '../../utils/ssrfGuard.js';
import { buildNormalizedTelemetryContract } from './telemetryContract.js';

export const ManualEntryAdapter = {
  protocolName: 'Manual Pilot Hour Meter Entry',
  parse(rawInput = {}) {
    const rawHours = rawInput.reading_hours ?? rawInput.hours ?? rawInput.hours_recorded;
    if (rawHours === undefined || rawHours === null || rawHours === '') {
      throw new AppError(
        'Debes ingresar la lectura actual de horas del motor.',
        400,
        'MANUAL_HOURS_REQUIRED'
      );
    }

    const safeEvidence = rawInput.evidence_url
      ? assertSafeEvidenceOrExternalUrl(rawInput.evidence_url)
      : null;

    return buildNormalizedTelemetryContract({
      motorcycle_id: rawInput.motorcycle_id,
      device_serial: rawInput.device_serial || null,
      manufacturer: rawInput.manufacturer || 'Registro Manual de Piloto',
      model: rawInput.model || 'Horómetro Estándar',
      reading_hours: Number(rawHours),
      capture_method: 'manual',
      connection_type: 'manual_entry',
      idempotency_key: rawInput.idempotency_key,
      recorded_at: rawInput.recorded_at,
      evidence_url: safeEvidence,
      notes: rawInput.notes || 'Lectura registrada manualmente por el propietario.',
      raw_metadata: { has_evidence_photo: Boolean(safeEvidence) },
    });
  },
};

export default ManualEntryAdapter;
