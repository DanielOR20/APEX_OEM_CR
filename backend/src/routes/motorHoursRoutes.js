import { Router } from 'express';
import {
  getMotorcycleMotorHours,
  recordExecutedService,
  syncMotorHours,
  upsertMaintenancePlan,
} from '../controllers/motorHoursController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { integrationRateLimiter } from '../middlewares/integrationRateLimiter.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.post(
  '/sync',
  integrationRateLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  syncMotorHours
);
router.get(
  '/motorcycle/:id',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN, USER_ROLES.COLABORADOR),
  getMotorcycleMotorHours
);
router.post(
  '/maintenance-plans',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  upsertMaintenancePlan
);
router.post(
  '/services',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN, USER_ROLES.COLABORADOR),
  recordExecutedService
);

export default router;
