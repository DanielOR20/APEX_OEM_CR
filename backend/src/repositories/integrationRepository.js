import { Op } from 'sequelize';
import { ExchangeRateLog, AuditLog } from '../models/index.js';

const VALID_EXCHANGE_STATUSES = ['exitoso', 'seed', 'vigente'];

export const integrationRepository = {
  async saveExchangeRate({
    currency = 'USD',
    buy_rate,
    sell_rate,
    effective_date,
    source = 'BCCR',
    status = 'exitoso',
  }) {
    const existing = await ExchangeRateLog.findOne({
      where: { currency, effective_date, source },
    });

    if (existing) {
      return existing.update({
        buy_rate,
        sell_rate,
        status,
      });
    }

    return ExchangeRateLog.create({
      currency,
      buy_rate,
      sell_rate,
      effective_date,
      source,
      status,
    });
  },

  async getLatestValidExchangeRate(currency = 'USD') {
    return ExchangeRateLog.findOne({
      where: {
        currency,
        status: { [Op.in]: VALID_EXCHANGE_STATUSES },
      },
      order: [
        ['effective_date', 'DESC'],
        ['updated_at', 'DESC'],
        ['id', 'DESC'],
      ],
    });
  },

  async getExchangeRateHistory({ currency = 'USD', limit = 30 } = {}) {
    const safeLimit = Math.min(Math.max(Number.parseInt(String(limit ?? 30), 10) || 30, 1), 180);
    return ExchangeRateLog.findAll({
      where: { currency },
      order: [
        ['effective_date', 'DESC'],
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
    });
  },

  async logExternalIntegration({
    actor_id = null,
    actor_role = 'system',
    provider,
    status,
    latency_ms = 0,
    entity_id = null,
    summary = {},
  }) {
    return AuditLog.create({
      actor_id,
      actor_role,
      action: `INTEGRATION_${String(provider).toUpperCase()}_${String(status).toUpperCase()}`,
      entity_type: 'ExternalIntegration',
      entity_id: entity_id !== null && entity_id !== undefined ? String(entity_id) : null,
      details: {
        provider,
        status,
        latency_ms,
        ...summary,
      },
    });
  },

  async getIntegrationAuditLogs({ limit = 50 } = {}) {
    return AuditLog.findAll({
      where: { entity_type: 'ExternalIntegration' },
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
    });
  },
};

export default integrationRepository;
