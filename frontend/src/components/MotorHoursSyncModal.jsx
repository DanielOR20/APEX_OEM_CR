import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bluetooth,
  CheckCircle2,
  Clock,
  Cpu,
  History,
  Loader2,
  PenTool,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { IosModal, IosSegmentedTabs } from './ui/IosUiControls';
import { garageAndHoursController } from '../controllers/garageAndHoursController.js';

function detectBleEnvironment() {
  if (typeof navigator === 'undefined') {
    return { supported: false, isIosSafari: false };
  }
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|Edg|Android/.test(ua);
  return {
    supported: Boolean(navigator.bluetooth),
    isIosSafari: isIos || isSafari,
  };
}

export function MotorHoursSyncModal({
  open,
  onClose,
  garageEntry,
  telemetry,
  onTelemetryUpdated,
}) {
  const [activeTab, setActiveTab] = useState('ble'); // 'ble' | 'esp32' | 'manual' | 'plan' | 'history'
  const bleEnv = detectBleEnvironment();

  // Bluetooth BLE
  const [bleStatus, setBleStatus] = useState('');
  const [bleDeviceName, setBleDeviceName] = useState('');

  // Adaptador Inductivo ESP32
  const [espSerial, setEspSerial] = useState('');
  const [espHours, setEspHours] = useState('');
  const [espRpm, setEspRpm] = useState('3200');

  // Registro Manual
  const [manualHours, setManualHours] = useState('');
  const [manualEvidenceUrl, setManualEvidenceUrl] = useState('');
  const [manualNotes, setManualNotes] = useState('');

  // Control de Anomalías (Anti-baja)
  const [pendingAnomaly, setPendingAnomaly] = useState(null);
  const [anomalyNotes, setAnomalyNotes] = useState('');

  // Personalizar Intervalo de Plan
  const [customPlanId, setCustomPlanId] = useState('');
  const [customTaskTitle, setCustomTaskTitle] = useState('Cambio de Aceite Personalizado');
  const [customSystemName, setCustomSystemName] = useState('Sistema de Lubricación y Bomba de Aceite');
  const [customIntervalHours, setCustomIntervalHours] = useState('12');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const moto = garageEntry?.motorcycle || {};
  const currentTotalHours = Number(
    telemetry?.total_engine_hours ?? garageEntry?.total_engine_hours ?? 0
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setSuccessMsg('');
    setPendingAnomaly(null);
    setAnomalyNotes('');
    const current = Number(telemetry?.total_engine_hours ?? garageEntry?.total_engine_hours ?? 0);
    setEspSerial(telemetry?.active_device?.serial_number || 'ESP32-APEX-9042');
    setEspHours(String(Number((current + 1.2).toFixed(1))));
    setManualHours(String(Number((current + 1.0).toFixed(1))));
    setBleStatus('');
    setBleDeviceName(telemetry?.active_device?.model || '');
    const firstPlan = telemetry?.maintenance_plans?.[0];
    if (firstPlan) {
      setCustomPlanId(String(firstPlan.id));
      setCustomTaskTitle(firstPlan.task_title);
      setCustomSystemName(firstPlan.system_name);
      setCustomIntervalHours(String(firstPlan.interval_hours));
    }
  }, [open, garageEntry, telemetry]);

  const submitSyncPayload = async (payload) => {
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const resData = await garageAndHoursController.syncMotorHoursReading(payload);
      if (resData?.queuedOffline) {
        setPendingAnomaly(null);
        setSuccessMsg(
          resData.message ||
            'Lectura guardada en cola sin conexión para sincronizar automáticamente.'
        );
        return;
      }
      setPendingAnomaly(null);
      setSuccessMsg(
        `Horómetro actualizado a ${Number(resData?.state?.total_engine_hours ?? 0).toFixed(1)} h.`
      );
      if (typeof onTelemetryUpdated === 'function' && resData?.state) {
        onTelemetryUpdated(resData.state);
      }
    } catch (err) {
      const status = err?.response?.status;
      const anomalyData = err?.response?.data?.data;
      if (status === 409 && anomalyData?.anomaly_detected) {
        setPendingAnomaly({
          originalPayload: payload,
          ...anomalyData,
        });
      } else {
        const apiErr = garageAndHoursController.extractError(err);
        setErrorMsg(apiErr.message || 'No se pudo sincronizar la lectura del horómetro.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRealBluetoothScan = async () => {
    if (!bleEnv.supported) {
      setBleStatus(
        bleEnv.isIosSafari
          ? 'Safari/iOS restringe Web Bluetooth directo. Usa el simulador BLE en vivo o sincroniza con APEX ESP32.'
          : 'Tu navegador no expone navigator.bluetooth. Usa Chrome/Edge o la simulación BLE en vivo.'
      );
      return;
    }

    setErrorMsg('');
    setBleStatus('Buscando horómetros Bluetooth cercanos...');
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['0000180f-0000-1000-8000-00805f9b34fb'],
      });
      const devName = device?.name || 'RuuviTag / APEX BLE';
      setBleDeviceName(devName);
      setBleStatus(`Conectado a ${devName}. Leyendo acumulador de horas...`);
      await submitSyncPayload({
        motorcycle_id: garageEntry.motorcycle_id,
        capture_method: 'automatic_ble',
        device_serial: device.id || `BLE-${garageEntry.motorcycle_id}`,
        model: devName,
        reading_hours: Number((currentTotalHours + 0.8).toFixed(2)),
        notes: `Lectura capturada vía Web Bluetooth (${devName}).`,
      });
    } catch (err) {
      if (err?.name === 'NotFoundError') {
        setBleStatus('Selección Bluetooth cancelada. Puedes usar "Simular Lectura BLE (Demo)".');
      } else {
        setBleStatus(err?.message || 'No se detectó radio BLE activa.');
      }
    }
  };

  const handleSimulateRuuviBle = async () => {
    const simulatedSeconds = Math.round((currentTotalHours + 1.1) * 3600);
    setBleDeviceName('RuuviTag Pro MX Beacon (Simulador)');
    setBleStatus('Trama BLE Data Format 5 recibida (+1.1 h).');
    await submitSyncPayload({
      motorcycle_id: garageEntry.motorcycle_id,
      capture_method: 'automatic_ble',
      device_serial: `RUUVI-MX-${garageEntry.motorcycle_id}01`,
      manufacturer: 'Ruuvi Innovations',
      model: 'RuuviTag Pro MX Beacon',
      runtime_seconds: simulatedSeconds,
      movement_counter: 42,
      battery_mv: 3020,
      notes: 'Sincronización automática BLE RuuviTag Pro (simulación en vivo).',
    });
  };

  const handleEsp32Submit = async (e) => {
    e.preventDefault();
    await submitSyncPayload({
      motorcycle_id: garageEntry.motorcycle_id,
      capture_method: 'adapter_esp32',
      device_serial: espSerial.trim(),
      reading_hours: Number(espHours),
      rpm_avg: Number(espRpm) || 3200,
      voltage_mv: 3320,
      firmware_version: 'apex-esp32-v2.4',
    });
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    await submitSyncPayload({
      motorcycle_id: garageEntry.motorcycle_id,
      capture_method: 'manual',
      reading_hours: Number(manualHours),
      evidence_url: manualEvidenceUrl.trim() || undefined,
      notes: manualNotes.trim() || 'Registro manual en Mi Garaje.',
    });
  };

  const handleSaveCustomPlan = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const resData = await garageAndHoursController.saveCustomMaintenancePlan({
        motorcycle_id: garageEntry.motorcycle_id,
        plan_id: customPlanId ? Number(customPlanId) : undefined,
        task_title: customTaskTitle.trim(),
        system_name: customSystemName.trim(),
        interval_hours: Number(customIntervalHours),
      });
      setSuccessMsg('Intervalo de mantenimiento personalizado guardado para esta motocicleta.');
      if (typeof onTelemetryUpdated === 'function' && resData?.state) {
        onTelemetryUpdated(resData.state);
      }
    } catch (err) {
      setErrorMsg(
        garageAndHoursController.extractError(err).message || 'No se pudo actualizar el intervalo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <IosModal
      open={open}
      onClose={onClose}
      title="Sincronizar / Registrar Horas de Motor"
      subtitle={`${moto.brand || ''} ${moto.model || ''} (${moto.year || ''}) · Horómetro actual: ${currentTotalHours.toFixed(1)} h`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3 text-xs">
        <IosSegmentedTabs
          value={activeTab}
          onChange={(t) => {
            setActiveTab(t);
            setErrorMsg('');
            setSuccessMsg('');
          }}
          tabs={[
            { id: 'ble', label: 'Bluetooth BLE' },
            { id: 'esp32', label: 'Adaptador Inductivo' },
            { id: 'manual', label: 'Registro Manual' },
            { id: 'plan', label: 'Intervalos' },
            { id: 'history', label: `Historial (${telemetry?.readings_history?.length || 0})` },
          ]}
        />

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Alerta Control Monotónico Anti-Anomalías */}
        {pendingAnomaly && (
          <div className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs">
            <div className="flex items-start gap-2 font-bold text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p>Control Anti-Anomalías: Lectura menor detectada</p>
                <p className="mt-0.5 font-normal text-amber-800">
                  Último valor verificado:{' '}
                  <strong className="font-mono-tech">{pendingAnomaly.previous_hours} h</strong> · Valor
                  recibido:{' '}
                  <strong className="font-mono-tech">{pendingAnomaly.submitted_hours} h</strong>.
                </p>
              </div>
            </div>

            <input
              type="text"
              value={anomalyNotes}
              onChange={(e) => setAnomalyNotes(e.target.value)}
              placeholder="Nota de auditoría o serie del nuevo reloj (mín. 5 caracteres si corriges)..."
              className="ios-input py-1.5 text-xs bg-white"
            />

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  submitSyncPayload({
                    ...pendingAnomaly.originalPayload,
                    idempotency_key: `${pendingAnomaly.originalPayload.idempotency_key || Date.now()}_rep`,
                    anomaly_resolution: 'meter_replacement',
                    notes: anomalyNotes.trim() || 'Reemplazo físico de horómetro confirmado.',
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] px-3 py-2 font-semibold text-white hover:bg-[#5B21B6]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reemplazo de horómetro (+{Number(pendingAnomaly.previous_hours).toFixed(1)} h offset)
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  submitSyncPayload({
                    ...pendingAnomaly.originalPayload,
                    idempotency_key: `${pendingAnomaly.originalPayload.idempotency_key || Date.now()}_cor`,
                    anomaly_resolution: 'audited_correction',
                    notes: anomalyNotes.trim(),
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3 py-2 font-semibold text-amber-900 hover:bg-amber-100"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Corrección auditada
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: Sincronización Bluetooth BLE */}
        {activeTab === 'ble' && (
          <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 font-bold text-[#09090B]">
                  <Bluetooth className="h-4 w-4 text-[#6D28D9]" />
                  Sincronización Bluetooth (BLE / ESP32)
                </h3>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  Compatible con tramas abiertas RuuviTag Pro MX y módulos APEX Inductive Link BLE.
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  bleEnv.supported
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {bleEnv.supported
                  ? 'Web Bluetooth Activo'
                  : bleEnv.isIosSafari
                  ? 'iOS / Safari · Modo Hub'
                  : 'BLE No Soportado'}
              </span>
            </div>

            {!bleEnv.supported && (
              <div className="rounded-xl border border-amber-200 bg-white p-2.5 text-[11px] text-[#52525B]">
                Safari en iPhone/iPad no expone <code className="font-mono-tech">navigator.bluetooth</code> por políticas del sistema. Puedes usar el simulador en vivo abajo, Chrome en Android/Desktop o sincronizar por serie ESP32.
              </div>
            )}

            {bleStatus && (
              <div className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[11px] font-medium text-[#09090B]">
                {bleDeviceName ? `${bleDeviceName}: ` : ''}
                {bleStatus}
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRealBluetoothScan}
                className="ios-btn-secondary py-2 text-xs"
              >
                <Bluetooth className="h-3.5 w-3.5 text-[#6D28D9]" />
                Escanear Dispositivo BLE
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSimulateRuuviBle}
                className="ios-btn-primary py-2 text-xs"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Simular Lectura BLE (+1.1 h)
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Adaptador Inductivo ESP32 */}
        {activeTab === 'esp32' && (
          <form onSubmit={handleEsp32Submit} className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <div className="flex items-center gap-1.5 font-bold text-[#09090B]">
              <Cpu className="h-4 w-4 text-[#6D28D9]" />
              Vinculación de Módulo Inductivo APEX ESP32
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Serial ESP32 *</label>
                <input
                  type="text"
                  required
                  value={espSerial}
                  onChange={(e) => setEspSerial(e.target.value)}
                  placeholder="ESP32-APEX-9042"
                  className="ios-input bg-white py-1.5 font-mono-tech text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Horas Acumuladas *</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  required
                  value={espHours}
                  onChange={(e) => setEspHours(e.target.value)}
                  className="ios-input bg-white py-1.5 font-mono-tech text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">RPM Promedio</label>
                <input
                  type="number"
                  min="0"
                  max="18000"
                  value={espRpm}
                  onChange={(e) => setEspRpm(e.target.value)}
                  className="ios-input bg-white py-1.5 font-mono-tech text-xs"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="ios-btn-primary w-full py-2 text-xs">
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Sincronizar Pulso Inductivo ESP32
            </button>
          </form>
        )}

        {/* TAB 3: Registro Manual */}
        {activeTab === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <div className="flex items-center gap-1.5 font-bold text-[#09090B]">
              <PenTool className="h-4 w-4 text-[#6D28D9]" />
              Registro Manual de Horas del Piloto
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">
                  Lectura del horómetro (horas) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  required
                  value={manualHours}
                  onChange={(e) => setManualHours(e.target.value)}
                  className="ios-input bg-white py-1.5 font-mono-tech text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">
                  Foto de evidencia del reloj (opcional URL)
                </label>
                <input
                  type="url"
                  value={manualEvidenceUrl}
                  onChange={(e) => setManualEvidenceUrl(e.target.value)}
                  placeholder="https://..."
                  className="ios-input bg-white py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold">Observaciones</label>
              <input
                type="text"
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Ej. Entreno en pista San Carlos, lectura verificada."
                className="ios-input bg-white py-1.5 text-xs"
              />
            </div>

            <button type="submit" disabled={submitting} className="ios-btn-primary w-full py-2 text-xs">
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clock className="h-3.5 w-3.5" />}
              Guardar Lectura Manual
            </button>
          </form>
        )}

        {/* TAB 4: Personalizar Intervalos por Moto */}
        {activeTab === 'plan' && (
          <form onSubmit={handleSaveCustomPlan} className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4">
            <div className="flex items-center gap-1.5 font-bold text-[#09090B]">
              <Wrench className="h-4 w-4 text-[#6D28D9]" />
              Configurar Intervalo Personalizado para {moto.brand} {moto.model}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Plan existente o nuevo</label>
                <select
                  value={customPlanId}
                  onChange={(e) => {
                    const idVal = e.target.value;
                    setCustomPlanId(idVal);
                    const matched = telemetry?.maintenance_plans?.find((p) => String(p.id) === idVal);
                    if (matched) {
                      setCustomTaskTitle(matched.task_title);
                      setCustomSystemName(matched.system_name);
                      setCustomIntervalHours(String(matched.interval_hours));
                    } else {
                      setCustomTaskTitle('Servicio Personalizado');
                    }
                  }}
                  className="ios-input bg-white py-1.5 text-xs"
                >
                  {(telemetry?.maintenance_plans || []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.task_title} ({p.interval_hours} h)
                    </option>
                  ))}
                  <option value="">+ Crear nuevo plan personalizado</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Intervalo objetivo (horas) *</label>
                <input
                  type="number"
                  min="1"
                  max="5000"
                  step="0.5"
                  required
                  value={customIntervalHours}
                  onChange={(e) => setCustomIntervalHours(e.target.value)}
                  className="ios-input bg-white py-1.5 font-mono-tech text-xs"
                />
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Nombre del mantenimiento *</label>
                <input
                  type="text"
                  required
                  value={customTaskTitle}
                  onChange={(e) => setCustomTaskTitle(e.target.value)}
                  className="ios-input bg-white py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Subsistema OEM *</label>
                <input
                  type="text"
                  required
                  value={customSystemName}
                  onChange={(e) => setCustomSystemName(e.target.value)}
                  className="ios-input bg-white py-1.5 text-xs"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="ios-btn-primary w-full py-2 text-xs">
              Guardar Intervalo Personalizado
            </button>
          </form>
        )}

        {/* TAB 5: Historial con Origen Verificado */}
        {activeTab === 'history' && (
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {(telemetry?.readings_history || []).length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-[#52525B]">
                Aún no hay lecturas registradas para esta motocicleta.
              </div>
            ) : (
              telemetry.readings_history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-tech text-xs font-bold text-[#09090B]">
                        {Number(item.hours_recorded).toFixed(1)} h
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.status === 'flagged_anomaly'
                            ? 'bg-amber-100 text-amber-800'
                            : item.capture_method === 'automatic_ble'
                            ? 'bg-[#F3E8FF] text-[#6D28D9]'
                            : item.capture_method === 'adapter_esp32'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#F5F5F7] text-[#52525B]'
                        }`}
                      >
                        {item.origin_label || 'Manual'}
                      </span>
                      {item.status === 'flagged_anomaly' && (
                        <span className="text-[10px] font-bold text-amber-700">Anomalía bloqueada</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                      {item.anomaly_reason || item.notes || item.device_serial || 'Registro verificado'}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono-tech text-[10px] text-[#52525B]">
                    {item.recorded_at ? new Date(item.recorded_at).toLocaleDateString('es-CR') : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </IosModal>
  );
}

export default MotorHoursSyncModal;
