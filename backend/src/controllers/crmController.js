import { crmService } from '../services/crmService.js';

export function createCrmController({ service = crmService } = {}) {
  return {
    async listCrmLeads(req, res, next) {
      try {
        const result = await service.listLeadsWithKpi({
          pipeline_stage: req.query?.pipeline_stage,
          q: req.query?.q,
        });
        return res.status(200).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async createCrmLead(req, res, next) {
      try {
        const created = await service.createLead(req.user?.id, req.body);
        return res.status(201).json({ success: true, data: created });
      } catch (error) {
        return next(error);
      }
    },

    async updateCrmLead(req, res, next) {
      try {
        const result = await service.updateLead(req.user?.id, req.params.id, req.body);
        return res.status(200).json({ success: true, data: result.lead, meta: result.webhook });
      } catch (error) {
        return next(error);
      }
    },

    async syncCrmFromGarage(req, res, next) {
      try {
        const summary = await service.syncFromGarage(req.user?.id);
        return res.status(200).json({ success: true, data: summary });
      } catch (error) {
        return next(error);
      }
    },
  };
}

const defaultController = createCrmController();
export const {
  listCrmLeads,
  createCrmLead,
  updateCrmLead,
  syncCrmFromGarage,
} = defaultController;
export default defaultController;
