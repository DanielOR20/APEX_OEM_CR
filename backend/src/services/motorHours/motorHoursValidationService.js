import { Op } from 'sequelize';
import { sequelize } from '../../config/database.js';
import {
  AuditLog,
  CompatibleHardwareItem,
  HourMeterDevice,
  MotorcycleCatalog,
  MotorcycleMaintenancePlan,
  MotorHourReading,
  User,
  UserGarage,
} from '../../models/index.js';
import { AppError } from '../../middlewares/errorHandler.js';
import {
  gmailClient,
  renderMotorHoursAlertHtml,
} from '../../integrations/gmailClient.js';
import { RuuviBleAdapter } from './RuuviBleAdapter.js';
import { ApexEsp32Adapter } from './ApexEsp32Adapter.js';
import { ManualEntryAdapter } from './ManualEntryAdapter.js';

const PROTOCOL_ADAPTERS = Object.freeze({
  automatic_ble: RuuviBleAdapter,
  ble: RuuviBleAdapter,
  ruuvi: RuuviBleAdapter,
  adapter_esp32: ApexEsp32Adapter,
  esp32: ApexEsp32Adapter,
  inductive: ApexEsp32Adapter,
  manual: ManualEntryAdapter,
});

const SOURCE_BY_CAPTURE_METHOD = Object.freeze({
  automatic_ble: 'bluetooth_sync',
  adapter_esp32: 'bluetooth_sync',
  manual: 'manual',
});

const ORIGIN_LABEL_BY_METHOD = Object.freeze({
  automatic_ble: 'Automática BLE',
  adapter_esp32: 'Adaptador ESP32',
  manual: 'Manual',
});

export function normalizeTelemetryPayload(rawInput = {}) {
  const methodKey = String(
    rawInput.capture_method || rawInput.protocol || 'manual'
  )
    .trim()
    .toLowerCase();

  const adapter = PROTOCOL_ADAPTERS[methodKey];
  if (!adapter) {
    throw new AppError(
      `Protocolo o método de captura no soportado: "${methodKey}". Usa automatic_ble, adapter_esp32 o manual.`,
      400,
      'UNSUPPORTED_TELEMETRY_PROTOCOL'
    );
  }

  return adapter.parse(rawInput);
}

export function evaluateMaintenancePlansWear(plans = [], totalEngineHours = 0) {
  const safeTotal = Math.max(0, Number(totalEngineHours) || 0);
  const items = [];
  const alerts = [];

  for (const raw of plans) {
    const plan = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
    const intervalHours = Math.max(0.1, Number(plan.interval_hours) || 10);
    const lastServiceHours = Math.max(0, Number(plan.last_service_hours) || 0);
    const hoursUsed = Math.max(0, Number((safeTotal - lastServiceHours).toFixed(2)));
    const rawPct = (hoursUsed / intervalHours) * 100;
    const progressPct = Math.min(100, Math.round(rawPct));
    const hoursRemaining = Math.max(0, Number((intervalHours - hoursUsed).toFixed(2)));
    const overdueHours = hoursUsed > intervalHours ? Number((hoursUsed - intervalHours).toFixed(2)) : 0;
    const warningThreshold = Number(plan.warning_threshold_pct || 85);

    const alertLevel =
      progressPct >= 95 || overdueHours > 0
        ? 'red'
        : progressPct >= warningThreshold || progressPct >= 75
        ? 'amber'
        : 'green';

    const enriched = {
      id: plan.id,
      motorcycle_id: plan.motorcycle_id,
      service_key: plan.service_key || null,
      task_title: plan.task_title,
      system_name: plan.system_name,
      interval_hours: intervalHours,
      last_service_hours: lastServiceHours,
      last_service_at: plan.last_service_at || null,
      hours_used: hoursUsed,
      hours_remaining: hoursRemaining,
      overdue_hours: overdueHours,
      progress_pct: progressPct,
      alert_level: alertLevel,
      priority: plan.priority || 'preventiva',
      description: plan.description || '',
      recommended_oem_codes: Array.isArray(plan.recommended_oem_codes)
        ? plan.recommended_oem_codes
        : [],
    };

    items.push(enriched);

    if (alertLevel === 'amber' || alertLevel === 'red') {
      const msg =
        overdueHours > 0
          ? `${plan.task_title} excedido por ${overdueHours.toFixed(1)} h (${hoursUsed.toFixed(1)} / ${intervalHours.toFixed(1)} h)`
          : `${plan.task_title} al ${progressPct} % — faltan ${hoursRemaining.toFixed(1)} h`;
      alerts.push({
        plan_id: plan.id,
        service_key: enriched.service_key,
        task_title: enriched.task_title,
        system_name: enriched.system_name,
        progress_pct: progressPct,
        hours_used: hoursUsed,
        interval_hours: intervalHours,
        hours_remaining: hoursRemaining,
        overdue_hours: overdueHours,
        alert_level: alertLevel,
        recommended_oem_codes: enriched.recommended_oem_codes,
        message: msg,
      });
    }
  }

  alerts.sort((a, b) => b.progress_pct - a.progress_pct);
  return { plans: items, alerts };
}

export function createMotorHoursValidationService({
  garageModel = UserGarage,
  motoModel = MotorcycleCatalog,
  deviceModel = HourMeterDevice,
  readingModel = MotorHourReading,
  planModel = MotorcycleMaintenancePlan,
  hardwareModel = CompatibleHardwareItem,
  auditModel = AuditLog,
  userModel = User,
  emailClient = gmailClient,
  runInTransaction = (cb) => sequelize.transaction(cb),
} = {}) {
  async function resolveUserGarageBike(userId, rawTargetId, { transaction } = {}) {
    const cleanId = Number(rawTargetId);
    if (!Number.isInteger(cleanId) || cleanId <= 0) {
      throw new AppError('Identificador de motocicleta inválido.', 400, 'INVALID_MOTORCYCLE_ID');
    }

    let garageEntry = await garageModel.findOne({
      where: { user_id: userId, motorcycle_id: cleanId },
      include: [{ model: motoModel, as: 'motorcycle' }],
      transaction,
    });

    if (!garageEntry) {
      garageEntry = await garageModel.findOne({
        where: { id: cleanId, user_id: userId },
        include: [{ model: motoModel, as: 'motorcycle' }],
        transaction,
      });
    }

    if (!garageEntry) {
      throw new AppError(
        'La motocicleta no se encuentra registrada en tu garaje personal.',
        404,
        'GARAGE_VEHICLE_NOT_FOUND'
      );
    }

    return garageEntry;
  }

  async function getOrCloneUserPlans(userId, motorcycleId, { transaction } = {}) {
    let userPlans = await planModel.findAll({
      where: { user_id: userId, motorcycle_id: motorcycleId, is_active: true },
      order: [['interval_hours', 'ASC']],
      transaction,
    });

    if (userPlans.length === 0) {
      const templates = await planModel.findAll({
        where: { user_id: null, motorcycle_id: motorcycleId, is_active: true },
        order: [['interval_hours', 'ASC']],
        transaction,
      });

      if (templates.length > 0 && typeof planModel.create === 'function') {
        const cloned = [];
        for (const tpl of templates) {
          const p = typeof tpl.toJSON === 'function' ? tpl.toJSON() : tpl;
          const row = await planModel.create(
            {
              motorcycle_id: motorcycleId,
              user_id: userId,
              service_key: p.service_key || null,
              interval_hours: p.interval_hours,
              last_service_hours: 0,
              last_service_at: null,
              warning_threshold_pct: p.warning_threshold_pct || 85,
              task_title: p.task_title,
              system_name: p.system_name,
              recommended_oem_codes: p.recommended_oem_codes || [],
              description: p.description || '',
              priority: p.priority || 'preventiva',
              is_active: true,
            },
            { transaction }
          );
          cloned.push(row);
        }
        userPlans = cloned;
      }
    }

    return userPlans;
  }

  async function buildMotorcycleSummary(userId, garageEntry, { transaction } = {}) {
    const motorcycleId = garageEntry.motorcycle_id;
    const totalHours = Number(garageEntry.total_engine_hours || 0);
    const hoursOffset = Number(garageEntry.hours_offset || 0);

    const [device, readings, rawPlans] = await Promise.all([
      deviceModel.findOne({
        where: { user_id: userId, motorcycle_id: motorcycleId, is_active: true },
        order: [['updated_at', 'DESC']],
        transaction,
      }),
      readingModel.findAll({
        where: { user_id: userId, motorcycle_id: motorcycleId },
        order: [
          ['recorded_at', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: 25,
        transaction,
      }),
      getOrCloneUserPlans(userId, motorcycleId, { transaction }),
    ]);

    const { plans, alerts } = evaluateMaintenancePlansWear(rawPlans, totalHours);
    const history = readings.map((r) => {
      const plain = typeof r.toJSON === 'function' ? r.toJSON() : { ...r };
      return {
        ...plain,
        hours_recorded: Number(plain.hours_recorded),
        raw_reading_hours: plain.raw_reading_hours !== null ? Number(plain.raw_reading_hours) : null,
        origin_label: ORIGIN_LABEL_BY_METHOD[plain.capture_method] || 'Manual',
      };
    });

    return {
      garage_entry_id: garageEntry.id,
      motorcycle_id: motorcycleId,
      motorcycle: garageEntry.motorcycle || null,
      nickname: garageEntry.nickname || null,
      total_engine_hours: totalHours,
      hours_offset: hoursOffset,
      active_device: device || null,
      maintenance_plans: plans,
      alerts,
      readings_history: history,
    };
  }

  return {
    async syncReading(userId, rawPayload = {}) {
      const normalized = normalizeTelemetryPayload(rawPayload);
      const anomalyResolution = rawPayload.anomaly_resolution || null; // 'meter_replacement' | 'audited_correction'

      // Deduplicación idempotente inmediata
      const existingByKey = await readingModel.findOne({
        where: { idempotency_key: normalized.idempotency_key },
      });
      if (existingByKey) {
        if (Number(existingByKey.user_id) !== Number(userId)) {
          throw new AppError('Conflicto de llave de idempotencia.', 409, 'IDEMPOTENCY_CONFLICT');
        }
        const garageEntry = await resolveUserGarageBike(userId, existingByKey.motorcycle_id);
        const state = await buildMotorcycleSummary(userId, garageEntry);
        return {
          deduplicated: true,
          accepted: existingByKey.status !== 'flagged_anomaly',
          anomaly_detected: existingByKey.status === 'flagged_anomaly',
          reading: existingByKey,
          state,
        };
      }

      const syncResult = await runInTransaction(async (transaction) => {
        const garageEntry = await resolveUserGarageBike(userId, normalized.motorcycle_id, {
          transaction,
        });

        const prevTotalHours = Number(garageEntry.total_engine_hours || 0);
        const currentOffset = Number(garageEntry.hours_offset || 0);
        const proposedEffective =
          anomalyResolution === 'audited_correction'
            ? normalized.reading_hours
            : Number((normalized.reading_hours + currentOffset).toFixed(2));

        let nextOffset = currentOffset;
        let finalEffectiveHours = proposedEffective;
        let readingStatus = 'verified';
        let anomalyReason = null;

        // Control Monotónico Anti-Anomalías
        if (proposedEffective < prevTotalHours && !anomalyResolution) {
          anomalyReason = `Lectura recibida (${proposedEffective.toFixed(2)} h) es menor a las horas actuales verificadas (${prevTotalHours.toFixed(2)} h). Confirmar si hubo reemplazo físico de horómetro o corrección auditada.`;

          const flagged = await readingModel.create(
            {
              device_id: null,
              user_id: userId,
              motorcycle_id: garageEntry.motorcycle_id,
              device_serial: normalized.device_serial,
              manufacturer: normalized.manufacturer,
              model: normalized.model,
              hours_recorded: proposedEffective,
              raw_reading_hours: normalized.reading_hours,
              hours_offset_applied: currentOffset,
              capture_method: normalized.capture_method,
              connection_type: normalized.connection_type,
              idempotency_key: normalized.idempotency_key,
              status: 'flagged_anomaly',
              anomaly_reason: anomalyReason,
              evidence_url: normalized.evidence_url,
              source: SOURCE_BY_CAPTURE_METHOD[normalized.capture_method] || 'manual',
              recorded_at: normalized.recorded_at,
              notes: normalized.notes,
            },
            { transaction }
          );

          if (auditModel && typeof auditModel.create === 'function') {
            await auditModel.create(
              {
                actor_id: userId,
                actor_role: 'comprador',
                action: 'MOTOR_HOURS_ANOMALY_FLAGGED',
                entity_type: 'MotorHourReading',
                entity_id: String(flagged.id || normalized.motorcycle_id),
                details: {
                  motorcycle_id: garageEntry.motorcycle_id,
                  previous_hours: prevTotalHours,
                  submitted_raw_hours: normalized.reading_hours,
                  capture_method: normalized.capture_method,
                },
              },
              { transaction }
            );
          }

          return {
            deduplicated: false,
            accepted: false,
            anomaly_detected: true,
            status: 'flagged_anomaly',
            previous_hours: prevTotalHours,
            submitted_hours: normalized.reading_hours,
            suggested_offset: prevTotalHours,
            reason: anomalyReason,
            reading: flagged,
          };
        }

        if (anomalyResolution === 'audited_correction') {
          if (!normalized.notes || normalized.notes.length < 5) {
            throw new AppError(
              'Debes ingresar una justificación auditada (mínimo 5 caracteres) para corregir el horómetro.',
              400,
              'AUDIT_NOTE_REQUIRED'
            );
          }
          nextOffset = 0;
          finalEffectiveHours = normalized.reading_hours;
          readingStatus = 'corrected';
          anomalyReason = `Corrección auditada confirmada: ${normalized.notes}`;
        } else if (proposedEffective < prevTotalHours && anomalyResolution === 'meter_replacement') {
          nextOffset = prevTotalHours;
          finalEffectiveHours = Number((nextOffset + normalized.reading_hours).toFixed(2));
          readingStatus = 'verified';
          anomalyReason = `Reemplazo físico de horómetro confirmado. Offset acumulado aplicado: +${nextOffset.toFixed(2)} h.`;
        }

        let deviceId = null;
        if (normalized.device_serial) {
          let device = await deviceModel.findOne({
            where: { serial_number: normalized.device_serial },
            transaction,
          });
          if (!device) {
            device = await deviceModel.create(
              {
                user_id: userId,
                motorcycle_id: garageEntry.motorcycle_id,
                serial_number: normalized.device_serial,
                device_type:
                  normalized.capture_method === 'adapter_esp32'
                    ? 'inductive_esp32'
                    : normalized.capture_method === 'automatic_ble'
                    ? 'ble_vibration'
                    : 'manual',
                brand: normalized.manufacturer,
                manufacturer: normalized.manufacturer,
                model: normalized.model,
                connection_type: normalized.connection_type,
                current_hours: normalized.reading_hours,
                hours_offset: nextOffset,
                is_active: true,
              },
              { transaction }
            );
          } else {
            await device.update(
              {
                motorcycle_id: garageEntry.motorcycle_id,
                manufacturer: normalized.manufacturer,
                model: normalized.model,
                connection_type: normalized.connection_type,
                current_hours: normalized.reading_hours,
                hours_offset: nextOffset,
                is_active: true,
              },
              { transaction }
            );
          }
          deviceId = device.id;
        }

        await garageEntry.update(
          {
            total_engine_hours: finalEffectiveHours,
            hours_offset: nextOffset,
          },
          { transaction }
        );

        const reading = await readingModel.create(
          {
            device_id: deviceId,
            user_id: userId,
            motorcycle_id: garageEntry.motorcycle_id,
            device_serial: normalized.device_serial,
            manufacturer: normalized.manufacturer,
            model: normalized.model,
            hours_recorded: finalEffectiveHours,
            raw_reading_hours: normalized.reading_hours,
            hours_offset_applied: nextOffset,
            capture_method: normalized.capture_method,
            connection_type: normalized.connection_type,
            idempotency_key: normalized.idempotency_key,
            status: readingStatus,
            anomaly_reason: anomalyReason,
            evidence_url: normalized.evidence_url,
            source: SOURCE_BY_CAPTURE_METHOD[normalized.capture_method] || 'manual',
            recorded_at: normalized.recorded_at,
            notes: normalized.notes,
          },
          { transaction }
        );

        if (auditModel && typeof auditModel.create === 'function') {
          await auditModel.create(
            {
              actor_id: userId,
              actor_role: 'comprador',
              action:
                readingStatus === 'corrected'
                  ? 'MOTOR_HOURS_AUDITED_CORRECTION'
                  : 'MOTOR_HOURS_SYNCED',
              entity_type: 'UserGarage',
              entity_id: String(garageEntry.id),
              details: {
                motorcycle_id: garageEntry.motorcycle_id,
                total_engine_hours: finalEffectiveHours,
                hours_offset: nextOffset,
                capture_method: normalized.capture_method,
                device_serial: normalized.device_serial,
              },
            },
            { transaction }
          );
        }

        const state = await buildMotorcycleSummary(userId, garageEntry, { transaction });
        return {
          deduplicated: false,
          accepted: true,
          anomaly_detected: false,
          status: readingStatus,
          reading,
          state,
        };
      });

      if (
        syncResult?.accepted &&
        Array.isArray(syncResult.state?.alerts) &&
        syncResult.state.alerts.length > 0 &&
        emailClient &&
        typeof emailClient.sendEmail === 'function' &&
        userModel &&
        typeof userModel.findByPk === 'function'
      ) {
        try {
          const rider = await userModel.findByPk(userId);
          if (rider?.email) {
            const topAlert = syncResult.state.alerts[0];
            const moto = syncResult.state.motorcycle;
            const motoLabel = moto
              ? `${moto.brand} ${moto.model} ${moto.year}`
              : `Motocicleta #${syncResult.state.motorcycle_id}`;
            const html = renderMotorHoursAlertHtml({
              buyerName: rider.full_name || 'Piloto APEX',
              motorcycleLabel: motoLabel,
              totalEngineHours: syncResult.state.total_engine_hours,
              alertTitle: topAlert.task_title,
              progressPct: topAlert.progress_pct,
              hoursRemaining: topAlert.hours_remaining,
            });
            await emailClient.sendEmail({
              to: rider.email,
              subject: `Alerta Horómetro (${topAlert.progress_pct}%): ${topAlert.task_title}`,
              html,
            });
          }
        } catch {
          // Notificación no bloqueante
        }
      }

      return syncResult;
    },

    async getMotorcycleTelemetry(userId, rawMotorcycleOrGarageId) {
      const garageEntry = await resolveUserGarageBike(userId, rawMotorcycleOrGarageId);
      return buildMotorcycleSummary(userId, garageEntry);
    },

    async upsertMaintenancePlan(userId, payload = {}) {
      const garageEntry = await resolveUserGarageBike(userId, payload.motorcycle_id);
      const intervalHours = Number(payload.interval_hours);
      if (!Number.isFinite(intervalHours) || intervalHours < 1 || intervalHours > 5000) {
        throw new AppError(
          'El intervalo de horas personalizado debe estar entre 1 y 5,000 h.',
          400,
          'INVALID_INTERVAL_HOURS'
        );
      }

      const taskTitle = String(payload.task_title || '').trim();
      const systemName = String(payload.system_name || '').trim();
      if (taskTitle.length < 3 || systemName.length < 2) {
        throw new AppError(
          'Debes indicar nombre del servicio (task_title) y subsistema OEM (system_name).',
          400,
          'VALIDATION_ERROR'
        );
      }

      await getOrCloneUserPlans(userId, garageEntry.motorcycle_id);

      let targetPlan = null;
      if (payload.plan_id) {
        targetPlan = await planModel.findOne({
          where: { id: Number(payload.plan_id), user_id: userId },
        });
      }

      const fields = {
        motorcycle_id: garageEntry.motorcycle_id,
        user_id: userId,
        service_key: payload.service_key ? String(payload.service_key).trim().slice(0, 60) : null,
        interval_hours: Number(intervalHours.toFixed(2)),
        last_service_hours:
          payload.last_service_hours !== undefined
            ? Number(payload.last_service_hours)
            : targetPlan
            ? Number(targetPlan.last_service_hours)
            : Number(garageEntry.total_engine_hours || 0),
        warning_threshold_pct: Math.min(
          98,
          Math.max(50, Number(payload.warning_threshold_pct) || 85)
        ),
        task_title: taskTitle.slice(0, 180),
        system_name: systemName.slice(0, 120),
        recommended_oem_codes: Array.isArray(payload.recommended_oem_codes)
          ? payload.recommended_oem_codes
          : [],
        description: payload.description ? String(payload.description).trim().slice(0, 500) : '',
        priority: ['alta', 'media', 'preventiva'].includes(payload.priority)
          ? payload.priority
          : 'preventiva',
        is_active: true,
      };

      if (targetPlan) {
        await targetPlan.update(fields);
      } else {
        targetPlan = await planModel.create(fields);
      }

      const state = await buildMotorcycleSummary(userId, garageEntry);
      return { plan: targetPlan, state };
    },

    async recordExecutedService(userId, payload = {}) {
      const garageEntry = await resolveUserGarageBike(userId, payload.motorcycle_id);
      await getOrCloneUserPlans(userId, garageEntry.motorcycle_id);

      const planId = Number(payload.plan_id);
      const serviceKey = payload.service_key ? String(payload.service_key).trim() : null;

      const plan = planId
        ? await planModel.findOne({
            where: { id: planId, user_id: userId, motorcycle_id: garageEntry.motorcycle_id },
          })
        : serviceKey
        ? await planModel.findOne({
            where: {
              service_key: serviceKey,
              user_id: userId,
              motorcycle_id: garageEntry.motorcycle_id,
            },
          })
        : null;

      if (!plan) {
        throw new AppError(
          'Plan de mantenimiento no encontrado para esta motocicleta.',
          404,
          'MAINTENANCE_PLAN_NOT_FOUND'
        );
      }

      const currentHours = Number(garageEntry.total_engine_hours || 0);
      const resetHours =
        payload.service_hours !== undefined && Number.isFinite(Number(payload.service_hours))
          ? Math.max(0, Number(payload.service_hours))
          : currentHours;

      await plan.update({
        last_service_hours: resetHours,
        last_service_at: new Date(),
      });

      if (auditModel && typeof auditModel.create === 'function') {
        await auditModel.create({
          actor_id: userId,
          actor_role: 'comprador',
          action: 'MAINTENANCE_SERVICE_EXECUTED',
          entity_type: 'MotorcycleMaintenancePlan',
          entity_id: String(plan.id),
          details: {
            motorcycle_id: garageEntry.motorcycle_id,
            task_title: plan.task_title,
            reset_at_hours: resetHours,
            notes: payload.notes || null,
          },
        });
      }

      const state = await buildMotorcycleSummary(userId, garageEntry);
      return { reset_plan_id: plan.id, reset_at_hours: resetHours, state };
    },

    async listCompatibleHardware(filters = {}) {
      const where = { is_active: true };
      if (filters.certification_level) {
        where.certification_level = String(filters.certification_level).trim();
      }
      if (filters.q) {
        const term = `%${String(filters.q).trim()}%`;
        where[Op.or] = [
          { name: { [Op.like]: term } },
          { brand: { [Op.like]: term } },
          { protocol: { [Op.like]: term } },
          { sku: { [Op.like]: term } },
        ];
      }

      return hardwareModel.findAll({
        where,
        order: [['id', 'ASC']],
      });
    },
  };
}

export const motorHoursValidationService = createMotorHoursValidationService();
export default motorHoursValidationService;
