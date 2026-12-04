import { paymentGatewayService } from '../services/paymentGatewayService.js';

export function createPaymentController({ service = paymentGatewayService } = {}) {
  return {
    async listAvailableMethods(req, res, next) {
      try {
        const result = await service.listAvailableMethods(req.user.id);
        return res.status(200).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async processPayment(req, res, next) {
      try {
        const result = await service.processPayment(req.user.id, req.body);
        return res.status(result.deduplicated ? 200 : 201).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async chargeCard(req, res, next) {
      try {
        const result = await service.processPayment(req.user.id, {
          ...(req.body || {}),
          payment_method: 'card',
        });
        return res.status(result.deduplicated ? 200 : 201).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async createPaypalOrder(req, res, next) {
      try {
        const result = await service.createPaypalOrder(req.user.id, req.body);
        return res.status(result.deduplicated ? 200 : 201).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async capturePaypalOrder(req, res, next) {
      try {
        const result = await service.capturePaypalOrder(req.user.id, req.body);
        return res.status(200).json({ success: true, data: result });
      } catch (error) {
        return next(error);
      }
    },

    async listMyTransactions(req, res, next) {
      try {
        const txs = await service.listMyTransactions(req.user.id);
        return res.status(200).json({ success: true, data: txs });
      } catch (error) {
        return next(error);
      }
    },
  };
}

export const paymentController = createPaymentController();
export const listAvailableMethods = (...args) =>
  paymentController.listAvailableMethods(...args);
export const processPayment = (...args) => paymentController.processPayment(...args);
export const chargeCard = (...args) => paymentController.chargeCard(...args);
export const createPaypalOrder = (...args) => paymentController.createPaypalOrder(...args);
export const capturePaypalOrder = (...args) => paymentController.capturePaypalOrder(...args);
export const listMyTransactions = (...args) => paymentController.listMyTransactions(...args);
export default paymentController;
