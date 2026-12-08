import { Op } from 'sequelize';
import { z } from 'zod';
import { sequelize } from '../config/database.js';
import { ORDER_STATUSES, PART_REQUEST_STATUSES } from '../config/constants.js';
import {
  AuditLog,
  CrmLead,
  HourMeterDevice,
  MotorcycleCatalog,
  Order,
  PartRequest,
  User,
  UserGarage,
} from '../models/index.js';
import {
  CRM_CUSTOMER_TYPES,
  CRM_PIPELINE_STAGES,
  CRM_PRIORITIES,
} from '../models/CrmLead.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';

const createLeadSchema = z.object({
  user_id: z.coerce.number().int().positive().nullable().optional(),
  contact_name: z.string().trim().min(2).max(150),
  contact_email: z.string().trim().email().max(150).nullable().optional().or(z.literal('')),
  contact_phone: z.string().trim().max(40).nullable().optional().or(z.literal('')),
  customer_type: z.enum(CRM_CUSTOMER_TYPES).default('rider'),
  motorcycle_summary: z.string().trim().min(2).max(220),
  pipeline_stage: z.enum(CRM_PIPELINE_STAGES).default('nuevo'),
  priority: z.enum(CRM_PRIORITIES).default('media'),
  estimated_value_usd: z.coerce.number().min(0).max(9999999).default(0),
  next_action: z.string().trim().min(2).max(240),
  next_contact_at: z.string().trim().nullable().optional().or(z.literal('')),
  notes: z.string().trim().max(4000).nullable().optional().or(z.literal('')),
});

const updateLeadSchema = z
  .object({
    contact_name: z.string().trim().min(2).max(150).optional(),
    contact_email: z.string().trim().email().max(150).nullable().optional().or(z.literal('')),
    contact_phone: z.string().trim().max(40).nullable().optional().or(z.literal('')),
    customer_type: z.enum(CRM_CUSTOMER_TYPES).optional(),
    motorcycle_summary: z.string().trim().min(2).max(220).optional(),
    pipeline_stage: z.enum(CRM_PIPELINE_STAGES).optional(),
    priority: z.enum(CRM_PRIORITIES).optional(),
    estimated_value_usd: z.coerce.number().min(0).max(9999999).optional(),
    next_action: z.string().trim().min(2).max(240).optional(),
    next_contact_at: z.string().trim().nullable().optional().or(z.literal('')),
    notes: z.string().trim().max(4000).nullable().optional().or(z.literal('')),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar el seguimiento CRM.',
  });

function normalizeOptionalString(val) {
  if (val === undefined) return undefined;
  const trimmed = String(val ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalDate(rawDate) {
  if (rawDate === undefined) return undefined;
  if (rawDate === null || String(rawDate).trim() === '') return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('La fecha de próximo contacto no tiene un formato válido.', 400, 'INVALID_DATE');
  }
  return parsed;
}

function roundMoney(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

/**
 * Calcula los indicadores KPI ejecutivos sobre todo el embudo CRM.
 */
export function buildCrmKpiSummary(allLeads = []) {
  const stageCounts = CRM_PIPELINE_STAGES.reduce((acc, stage) => {
    acc[stage] = 0;
    return acc;
  }, {});

  let pipelineTotalUsd = 0;
  let closedWonUsd = 0;
  let totalPortfolioUsd = 0;
  let activeLeadsCount = 0;

  for (const row of allLeads) {
    const stage = row.pipeline_stage;
    const valueUsd = Number(row.estimated_value_usd || 0);
    if (stageCounts[stage] !== undefined) {
      stageCounts[stage] += 1;
    }
    totalPortfolioUsd += valueUsd;
    if (stage === 'cerrado_ganado') {
      closedWonUsd += valueUsd;
    } else {
      activeLeadsCount += 1;
      pipelineTotalUsd += valueUsd;
    }
  }

  const totalLeads = allLeads.length;
  const closedWonCount = stageCounts.cerrado_ganado || 0;
  const hourmeterAlertsCount = stageCounts.postventa_horometro || 0;
  const closingRatePct =
    totalLeads > 0 ? Math.round((closedWonCount / totalLeads) * 1000) / 10 : 0;

  return {
    total_leads: totalLeads,
    active_leads_count: activeLeadsCount,
    hourmeter_alerts_count: hourmeterAlertsCount,
    closed_won_count: closedWonCount,
    pipeline_total_usd: roundMoney(pipelineTotalUsd),
    closed_won_usd: roundMoney(closedWonUsd),
    total_portfolio_usd: roundMoney(totalPortfolioUsd),
    closing_rate_pct: closingRatePct,
    stage_counts: stageCounts,
  };
}

/**
 * Dispara un webhook CRM externo opcional sin bloquear ni romper la operación ante errores de red.
 */
async function dispatchCrmWebhookSilently(payload, fetchImpl = globalThis.fetch) {
  const webhookUrl = String(process.env.CRM_WEBHOOK_URL || '').trim();
  if (!webhookUrl || typeof fetchImpl !== 'function') {
    return { triggered: false, reason: 'not_configured' };
  }

  try {
    await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Apex-Source': 'apex-oem-cr-crm',
      },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined,
    });
    return { triggered: true };
  } catch {
    return { triggered: false, reason: 'silent_timeout_or_network_error' };
  }
}

function buildMaintenanceRecommendation(hoursNum, motoLabel) {
  if (hoursNum >= 40) {
    return {
      priority: 'alta',
      estimatedValueUsd: 425.0,
      nextAction: `Ofrecer Kit Top-End 40h (Pistón + Empaques OEM) para ${motoLabel}`,
    };
  }
  return {
    priority: 'media',
    estimatedValueUsd: 118.0,
    nextAction: `Seguimiento preventivo 25h: Aceite Sintético + Filtro OEM (${motoLabel})`,
  };
}

/**
 * Fabrica el servicio de negocio CRM y Postventa MX/Enduro usando Sequelize ORM.
 */
export function createCrmService({
  CrmLeadModel = CrmLead,
  UserModel = User,
  UserGarageModel = UserGarage,
  MotorcycleCatalogModel = MotorcycleCatalog,
  HourMeterDeviceModel = HourMeterDevice,
  PartRequestModel = PartRequest,
  OrderModel = Order,
  AuditLogModel = AuditLog,
  sequelizeInstance = sequelize,
  fetchImpl = globalThis.fetch,
} = {}) {
  return {
    async listLeadsWithKpi({ pipeline_stage, q } = {}) {
      const where = {};

      if (pipeline_stage && String(pipeline_stage).trim() !== 'todos') {
        const cleanStage = String(pipeline_stage).trim();
        if (!CRM_PIPELINE_STAGES.includes(cleanStage)) {
          throw new AppError(
            `Etapa CRM inválida: "${cleanStage}". Valores permitidos: ${CRM_PIPELINE_STAGES.join(', ')}.`,
            400,
            'INVALID_CRM_STAGE'
          );
        }
        where.pipeline_stage = cleanStage;
      }

      const cleanSearch = String(q || '').trim();
      if (cleanSearch) {
        const pattern = `%${cleanSearch}%`;
        where[Op.or] = [
          { contact_name: { [Op.like]: pattern } },
          { contact_email: { [Op.like]: pattern } },
          { motorcycle_summary: { [Op.like]: pattern } },
          { next_action: { [Op.like]: pattern } },
          { notes: { [Op.like]: pattern } },
        ];
      }

      const [leads, allLeadsForKpi] = await Promise.all([
        CrmLeadModel.findAll({
          where,
          include: [
            {
              model: UserModel,
              as: 'user',
              attributes: ['id', 'full_name', 'email', 'phone', 'role'],
              required: false,
            },
          ],
          order: [
            ['updated_at', 'DESC'],
            ['id', 'DESC'],
          ],
        }),
        CrmLeadModel.findAll({
          attributes: ['pipeline_stage', 'estimated_value_usd', 'priority'],
        }),
      ]);

      return {
        items: leads,
        kpi: buildCrmKpiSummary(allLeadsForKpi),
      };
    },

    async createLead(actorId, payload) {
      const parsed = parseSchema(createLeadSchema, payload);
      const nextContactAt = parseOptionalDate(parsed.next_contact_at);

      if (parsed.user_id) {
        const linkedUser = await UserModel.findByPk(parsed.user_id);
        if (!linkedUser) {
          throw new AppError('El usuario vinculado no existe en el sistema.', 404, 'USER_NOT_FOUND');
        }
      }

      const created = await sequelizeInstance.transaction(async (transaction) => {
        const record = await CrmLeadModel.create(
          {
            user_id: parsed.user_id ?? null,
            contact_name: parsed.contact_name,
            contact_email: normalizeOptionalString(parsed.contact_email) ?? null,
            contact_phone: normalizeOptionalString(parsed.contact_phone) ?? null,
            customer_type: parsed.customer_type,
            motorcycle_summary: parsed.motorcycle_summary,
            pipeline_stage: parsed.pipeline_stage,
            priority: parsed.priority,
            estimated_value_usd: roundMoney(parsed.estimated_value_usd),
            next_action: parsed.next_action,
            next_contact_at: nextContactAt ?? new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
            notes: normalizeOptionalString(parsed.notes) ?? null,
          },
          { transaction }
        );

        await AuditLogModel.create(
          {
            actor_id: actorId ?? null,
            actor_role: 'admin',
            action: 'CRM_LEAD_CREATED',
            entity_type: 'CrmLead',
            entity_id: String(record.id),
            details: {
              pipeline_stage: record.pipeline_stage,
              customer_type: record.customer_type,
              estimated_value_usd: Number(record.estimated_value_usd),
            },
          },
          { transaction }
        );

        return record;
      });

      return created;
    },

    async updateLead(actorId, leadIdRaw, payload) {
      const leadId = parsePositiveId(leadIdRaw, 'ID de oportunidad CRM');
      const parsed = parseSchema(updateLeadSchema, payload);

      const lead = await CrmLeadModel.findByPk(leadId);
      if (!lead) {
        throw new AppError('Oportunidad CRM no encontrada.', 404, 'CRM_LEAD_NOT_FOUND');
      }

      const previousStage = lead.pipeline_stage;
      const updates = {};

      if (parsed.contact_name !== undefined) updates.contact_name = parsed.contact_name;
      if (parsed.contact_email !== undefined) {
        updates.contact_email = normalizeOptionalString(parsed.contact_email);
      }
      if (parsed.contact_phone !== undefined) {
        updates.contact_phone = normalizeOptionalString(parsed.contact_phone);
      }
      if (parsed.customer_type !== undefined) updates.customer_type = parsed.customer_type;
      if (parsed.motorcycle_summary !== undefined) {
        updates.motorcycle_summary = parsed.motorcycle_summary;
      }
      if (parsed.pipeline_stage !== undefined) updates.pipeline_stage = parsed.pipeline_stage;
      if (parsed.priority !== undefined) updates.priority = parsed.priority;
      if (parsed.estimated_value_usd !== undefined) {
        updates.estimated_value_usd = roundMoney(parsed.estimated_value_usd);
      }
      if (parsed.next_action !== undefined) updates.next_action = parsed.next_action;
      if (parsed.next_contact_at !== undefined) {
        updates.next_contact_at = parseOptionalDate(parsed.next_contact_at);
      }
      if (parsed.notes !== undefined) updates.notes = normalizeOptionalString(parsed.notes);

      const updated = await sequelizeInstance.transaction(async (transaction) => {
        await lead.update(updates, { transaction });

        await AuditLogModel.create(
          {
            actor_id: actorId ?? null,
            actor_role: 'admin',
            action: 'CRM_LEAD_UPDATED',
            entity_type: 'CrmLead',
            entity_id: String(lead.id),
            details: {
              previous_stage: previousStage,
              pipeline_stage: lead.pipeline_stage,
              updated_fields: Object.keys(updates),
            },
          },
          { transaction }
        );

        return lead;
      });

      const webhookResult = await dispatchCrmWebhookSilently(
        {
          event: 'crm_lead_updated',
          lead_id: updated.id,
          previous_stage: previousStage,
          pipeline_stage: updated.pipeline_stage,
          contact_name: updated.contact_name,
          motorcycle_summary: updated.motorcycle_summary,
          estimated_value_usd: Number(updated.estimated_value_usd || 0),
          next_action: updated.next_action,
          updated_at: new Date().toISOString(),
        },
        fetchImpl
      );

      return {
        lead: updated,
        webhook: webhookResult,
      };
    },

    async syncFromGarage(actorId) {
      const existingLeads = await CrmLeadModel.findAll({
        attributes: ['id', 'user_id', 'pipeline_stage', 'motorcycle_summary', 'notes'],
      });

      const knownNoteTags = new Set();
      const activeUserMotoKeys = new Set();

      for (const item of existingLeads) {
        const noteText = String(item.notes || '');
        const tagMatches = noteText.match(/\[(?:GARAGE|HOURMETER|REQ|ORD):[^\]]+\]/g) || [];
        for (const tag of tagMatches) {
          knownNoteTags.add(tag);
        }
        if (item.pipeline_stage !== 'cerrado_ganado') {
          const baseMoto = String(item.motorcycle_summary || '')
            .split('·')[0]
            .trim()
            .toLowerCase();
          if (item.user_id && baseMoto) {
            activeUserMotoKeys.add(`${item.user_id}::${baseMoto}`);
          }
        }
      }

      const [garageBikes, highDevices, openRequests, recentOrders] = await Promise.all([
        UserGarageModel.findAll({
          where: { total_engine_hours: { [Op.gte]: 25 } },
          include: [
            { model: UserModel, as: 'user', attributes: ['id', 'full_name', 'email', 'phone', 'role'] },
            {
              model: MotorcycleCatalogModel,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
            },
          ],
          order: [['total_engine_hours', 'DESC']],
          limit: 30,
        }),
        HourMeterDeviceModel.findAll({
          where: {
            is_active: true,
            current_hours: { [Op.gte]: 25 },
          },
          include: [
            { model: UserModel, as: 'user', attributes: ['id', 'full_name', 'email', 'phone', 'role'] },
            {
              model: MotorcycleCatalogModel,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
            },
          ],
          order: [['current_hours', 'DESC']],
          limit: 20,
        }),
        PartRequestModel.findAll({
          where: {
            status: {
              [Op.in]: [PART_REQUEST_STATUSES.ABIERTA, PART_REQUEST_STATUSES.COTIZADA],
            },
          },
          include: [
            { model: UserModel, as: 'buyer', attributes: ['id', 'full_name', 'email', 'phone'] },
            {
              model: MotorcycleCatalogModel,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
            },
          ],
          order: [['created_at', 'DESC']],
          limit: 20,
        }),
        OrderModel.findAll({
          where: {
            status: {
              [Op.in]: [
                ORDER_STATUSES.CONFIRMADA,
                ORDER_STATUSES.EN_TRANSITO,
                ORDER_STATUSES.ENTREGADA,
              ],
            },
          },
          include: [
            { model: UserModel, as: 'buyer', attributes: ['id', 'full_name', 'email', 'phone'] },
          ],
          order: [['created_at', 'DESC']],
          limit: 15,
        }),
      ]);

      const toInsert = [];
      let skippedDuplicates = 0;

      const queueGarageOrHourMeterAlert = (tag, owner, moto, rawHours, sourceLabel) => {
        if (!owner || !moto) return;
        const hoursNum = Math.round(Number(rawHours || 0) * 10) / 10;
        const motoBase = `${moto.brand} ${moto.model} (${moto.year})`;
        const userMotoKey = `${owner.id}::${motoBase.toLowerCase()}`;

        if (knownNoteTags.has(tag) || activeUserMotoKeys.has(userMotoKey)) {
          skippedDuplicates += 1;
          return;
        }

        const rec = buildMaintenanceRecommendation(hoursNum, motoBase);
        knownNoteTags.add(tag);
        activeUserMotoKeys.add(userMotoKey);

        toInsert.push({
          user_id: owner.id,
          contact_name: owner.full_name,
          contact_email: owner.email || null,
          contact_phone: owner.phone || null,
          customer_type: owner.role === 'colaborador' ? 'workshop' : 'rider',
          motorcycle_summary: `${motoBase} · ${hoursNum}h motor`,
          pipeline_stage: 'postventa_horometro',
          priority: rec.priority,
          estimated_value_usd: rec.estimatedValueUsd,
          next_action: rec.nextAction,
          next_contact_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
          notes: `${tag} Alerta generada automáticamente desde ${sourceLabel} (${hoursNum}h acumuladas).`,
        });
      };

      for (const item of garageBikes) {
        queueGarageOrHourMeterAlert(
          `[GARAGE:#${item.id}]`,
          item.user,
          item.motorcycle,
          item.total_engine_hours,
          'Garaje OEM'
        );
      }

      for (const dev of highDevices) {
        queueGarageOrHourMeterAlert(
          `[HOURMETER:#${dev.id}]`,
          dev.user,
          dev.motorcycle,
          dev.current_hours,
          `Horómetro ${dev.serial_number}`
        );
      }

      for (const reqItem of openRequests) {
        const tag = `[REQ:#${reqItem.id}]`;
        if (!reqItem.buyer || !reqItem.motorcycle) continue;
        if (knownNoteTags.has(tag)) {
          skippedDuplicates += 1;
          continue;
        }
        knownNoteTags.add(tag);

        const motoBase = `${reqItem.motorcycle.brand} ${reqItem.motorcycle.model} (${reqItem.motorcycle.year})`;
        toInsert.push({
          user_id: reqItem.buyer.id,
          contact_name: reqItem.buyer.full_name,
          contact_email: reqItem.buyer.email || null,
          contact_phone: reqItem.buyer.phone || null,
          customer_type: 'rider',
          motorcycle_summary: `${motoBase} · OEM ${reqItem.requested_oem_code || reqItem.part_name}`,
          pipeline_stage:
            reqItem.status === PART_REQUEST_STATUSES.COTIZADA ? 'cotizado' : 'nuevo',
          priority: reqItem.urgency === 'inmediata' ? 'alta' : 'media',
          estimated_value_usd: 195.0,
          next_action: `Dar seguimiento a solicitud "${reqItem.part_name}"`,
          next_contact_at: new Date(Date.now() + 12 * 60 * 60 * 1000),
          notes: `${tag} Solicitud OEM abierta (${reqItem.urgency}).`,
        });
      }

      for (const ord of recentOrders) {
        const tag = `[ORD:#${ord.order_code}]`;
        if (!ord.buyer) continue;
        if (knownNoteTags.has(tag)) {
          skippedDuplicates += 1;
          continue;
        }
        knownNoteTags.add(tag);

        const isDelivered = ord.status === ORDER_STATUSES.ENTREGADA;
        toInsert.push({
          user_id: ord.buyer.id,
          contact_name: ord.buyer.full_name,
          contact_email: ord.buyer.email || null,
          contact_phone: ord.buyer.phone || null,
          customer_type: 'rider',
          motorcycle_summary: `Orden ${ord.order_code} · Postventa OEM`,
          pipeline_stage: isDelivered ? 'postventa_horometro' : 'seguimiento_whatsapp',
          priority: isDelivered ? 'media' : 'baja',
          estimated_value_usd: roundMoney(Number(ord.total_usd || 0)),
          next_action: isDelivered
            ? `Confirmar instalación exitosa de orden ${ord.order_code} y ofrecer kit preventivo`
            : `Notificar avance de guía logística (${ord.tracking_number || ord.order_code})`,
          next_contact_at: new Date(Date.now() + 48 * 60 * 60 * 1000),
          notes: `${tag} Seguimiento automático de orden ${ord.status}.`,
        });
      }

      const createdLeads = await sequelizeInstance.transaction(async (transaction) => {
        const inserted = [];
        for (const leadSpec of toInsert) {
          const rec = await CrmLeadModel.create(leadSpec, { transaction });
          inserted.push(rec);
        }

        await AuditLogModel.create(
          {
            actor_id: actorId ?? null,
            actor_role: 'admin',
            action: 'CRM_SYNC_FROM_GARAGE',
            entity_type: 'CrmLead',
            entity_id: 'sync_batch',
            details: {
              created_count: inserted.length,
              skipped_duplicates: skippedDuplicates,
            },
          },
          { transaction }
        );

        return inserted;
      });

      return {
        created_count: createdLeads.length,
        skipped_duplicates: skippedDuplicates,
        created_leads: createdLeads,
        scanned: {
          garage_high_hours: garageBikes.length,
          hourmeter_devices: highDevices.length,
          part_requests: openRequests.length,
          orders: recentOrders.length,
        },
      };
    },
  };
}

export const crmService = createCrmService();
export default crmService;
