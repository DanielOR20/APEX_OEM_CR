import { Op } from 'sequelize';
import { AuditLog, User } from '../models/index.js';

export const auditRepository = {
  /**
   * Inserta un registro inmutable en AuditLog para trazabilidad de seguridad y cumplimiento.
   */
  async logAction(
    { actor_id = null, actor_role = null, action, entity_type, entity_id = null, details = null },
    { transaction } = {}
  ) {
    return AuditLog.create(
      {
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id: entity_id !== null && entity_id !== undefined ? String(entity_id) : null,
        details,
      },
      { transaction }
    );
  },

  async listAuditLogs({
    actor_role,
    action,
    entity_type,
    page = 1,
    limit = 50,
  } = {}) {
    const where = {};
    if (actor_role) where.actor_role = String(actor_role).trim();
    if (action) where.action = { [Op.like]: `%${String(action).trim()}%` };
    if (entity_type) where.entity_type = String(entity_type).trim();

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const { rows, count } = await AuditLog.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'full_name', 'email', 'role'],
          required: false,
        },
      ],
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
      offset,
    });

    return {
      items: rows,
      total: count,
      page: safePage,
      limit: safeLimit,
    };
  },

  async exportAuditLogs({ actor_role, action, entity_type, limit = 2000 } = {}) {
    const where = {};
    if (actor_role) where.actor_role = String(actor_role).trim();
    if (action) where.action = { [Op.like]: `%${String(action).trim()}%` };
    if (entity_type) where.entity_type = String(entity_type).trim();

    const safeLimit = Math.min(Math.max(Number(limit) || 2000, 1), 5000);
    return AuditLog.findAll({
      where,
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'email', 'role'],
          required: false,
        },
      ],
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
    });
  },
};

export default auditRepository;
