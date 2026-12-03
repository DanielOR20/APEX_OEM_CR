import { Router } from 'express';
import {
  getCurrentBccrRate,
  forceSyncBccrRate,
  lookupHaciendaTaxpayer,
  calculatePricing,
  getIntegrationLogs,
  getVehicleModelsByMakeYear,
  decodeVehicleVin,
} from '../controllers/integrationController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.get('/bccr/current', getCurrentBccrRate);
router.get('/vehicles/models', getVehicleModelsByMakeYear);
router.get('/vehicles/vin/:vin', decodeVehicleVin);
router.post(
  '/bccr/sync',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN),
  forceSyncBccrRate
);
router.get(
  '/hacienda/:legalId',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR),
  lookupHaciendaTaxpayer
);
router.post('/pricing/calculate', authenticateJWT, calculatePricing);
router.get(
  '/logs',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR),
  getIntegrationLogs
);

export default router;
