import { loyaltyService } from '../services/loyaltyService.js';

export function createLoyaltyController({ service = loyaltyService } = {}) {
  return {
    async getMyStatus(req, res, next) {
      try {
        const status = await service.getMyLoyaltyStatus(req.user.id);
        return res.status(200).json({ success: true, data: status });
      } catch (error) {
        return next(error);
      }
    },

    async redeemVoucher(req, res, next) {
      try {
        const result = await service.redeemVoucher(req.user.id, req.body);
        return res.status(201).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async confirmKitService(req, res, next) {
      try {
        const result = await service.confirmOrderKitService(req.user, req.body);
        return res.status(200).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async recordService(req, res, next) {
      try {
        const result = await service.recordVerifiedService(req.user, req.body);
        return res.status(201).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async validateWorkshopVoucher(req, res, next) {
      try {
        const result = await service.validateWorkshopVoucher(req.user, req.body);
        return res.status(200).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async listAgreements(_req, res, next) {
      try {
        const items = await service.listPublicPartnerAgreements();
        return res.status(200).json({ success: true, data: items });
      } catch (error) {
        return next(error);
      }
    },
  };
}

export const loyaltyController = createLoyaltyController();
export const getMyStatus = (...args) => loyaltyController.getMyStatus(...args);
export const redeemVoucher = (...args) => loyaltyController.redeemVoucher(...args);
export const confirmKitService = (...args) => loyaltyController.confirmKitService(...args);
export const recordService = (...args) => loyaltyController.recordService(...args);
export const validateWorkshopVoucher = (...args) =>
  loyaltyController.validateWorkshopVoucher(...args);
export const listAgreements = (...args) => loyaltyController.listAgreements(...args);
export default loyaltyController;
