import { motorHoursValidationService } from '../services/motorHours/motorHoursValidationService.js';

export function createMotorHoursController({ service = motorHoursValidationService } = {}) {
  return {
    async syncMotorHours(req, res, next) {
      try {
        const result = await service.syncReading(req.user.id, req.body);
        if (result?.anomaly_detected && result.accepted === false) {
          return res.status(409).json({
            success: false,
            anomaly_detected: true,
            data: result,
            error: {
              code: 'MOTOR_HOURS_ANOMALY',
              message: result.reason,
            },
          });
        }
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async getMotorcycleMotorHours(req, res, next) {
      try {
        const result = await service.getMotorcycleTelemetry(req.user.id, req.params.id);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async upsertMaintenancePlan(req, res, next) {
      try {
        const result = await service.upsertMaintenancePlan(req.user.id, req.body);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async recordExecutedService(req, res, next) {
      try {
        const result = await service.recordExecutedService(req.user.id, req.body);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCompatibleHardware(req, res, next) {
      try {
        const items = await service.listCompatibleHardware(req.query);
        return res.status(200).json({
          success: true,
          data: items,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}

export const motorHoursController = createMotorHoursController();
export const syncMotorHours = (...args) => motorHoursController.syncMotorHours(...args);
export const getMotorcycleMotorHours = (...args) =>
  motorHoursController.getMotorcycleMotorHours(...args);
export const upsertMaintenancePlan = (...args) =>
  motorHoursController.upsertMaintenancePlan(...args);
export const recordExecutedService = (...args) =>
  motorHoursController.recordExecutedService(...args);
export const listCompatibleHardware = (...args) =>
  motorHoursController.listCompatibleHardware(...args);
export default motorHoursController;
