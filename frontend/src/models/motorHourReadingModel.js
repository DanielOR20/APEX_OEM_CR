export function normalizeHourReading(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const hoursRecorded = Number(raw.hours_recorded ?? raw.reading_hours ?? raw.hours ?? 0);
  const rawHours =
    raw.raw_reading_hours !== undefined && raw.raw_reading_hours !== null
      ? Number(raw.raw_reading_hours)
      : hoursRecorded;

  return {
    ...raw,
    id: raw.id || null,
    motorcycle_id: Number(raw.motorcycle_id || 0),
    device_serial: raw.device_serial || null,
    manufacturer: raw.manufacturer || 'Registro APEX',
    model: raw.model || 'Horómetro',
    hours_recorded: Number.isFinite(hoursRecorded) ? Number(hoursRecorded.toFixed(2)) : 0,
    raw_reading_hours: Number.isFinite(rawHours) ? Number(rawHours.toFixed(2)) : 0,
    hours_offset_applied: Number(raw.hours_offset_applied || 0),
    capture_method: raw.capture_method || 'manual',
    connection_type: raw.connection_type || 'manual_entry',
    origin_label:
      raw.origin_label ||
      (raw.capture_method === 'automatic_ble'
        ? 'Automática BLE'
        : raw.capture_method === 'adapter_esp32'
        ? 'Adaptador ESP32'
        : 'Manual'),
    status: raw.status || 'verified',
    recorded_at: raw.recorded_at || new Date().toISOString(),
  };
}

export function normalizeMaintenancePlan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const progressPct = Math.min(100, Math.max(0, Number(raw.progress_pct || 0)));
  const alertLevel =
    raw.alert_level || (progressPct >= 95 ? 'red' : progressPct >= 75 ? 'amber' : 'green');

  return {
    ...raw,
    id: Number(raw.id),
    motorcycle_id: Number(raw.motorcycle_id || 0),
    task_title: String(raw.task_title || 'Mantenimiento Preventivo').trim(),
    system_name: String(raw.system_name || 'Motor, Cilindro y Pistón').trim(),
    interval_hours: Number(raw.interval_hours || 10),
    last_service_hours: Number(raw.last_service_hours || 0),
    hours_used: Number(raw.hours_used || 0),
    hours_remaining: Number(raw.hours_remaining || 0),
    overdue_hours: Number(raw.overdue_hours || 0),
    progress_pct: progressPct,
    alert_level: alertLevel,
    recommended_oem_codes: Array.isArray(raw.recommended_oem_codes)
      ? raw.recommended_oem_codes
      : [],
  };
}

export function normalizeMotorHoursTelemetry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const plans = Array.isArray(raw.maintenance_plans)
    ? raw.maintenance_plans.map(normalizeMaintenancePlan).filter(Boolean)
    : [];
  const history = Array.isArray(raw.readings_history)
    ? raw.readings_history.map(normalizeHourReading).filter(Boolean)
    : [];
  const alerts = Array.isArray(raw.alerts) ? raw.alerts : [];

  return {
    ...raw,
    motorcycle_id: Number(raw.motorcycle_id || 0),
    total_engine_hours: Number(raw.total_engine_hours || 0),
    hours_offset: Number(raw.hours_offset || 0),
    active_device: raw.active_device || null,
    maintenance_plans: plans,
    alerts,
    readings_history: history,
  };
}
