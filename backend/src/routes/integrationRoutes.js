import { Router } from 'express';
import {
  getCurrentBccrRate,
  getBccrHistory,
  forceSyncBccrRate,
  lookupHaciendaTaxpayer,
  lookupCivilRegistryByCedula,
  calculatePricing,
  getIntegrationLogs,
  getVehicleModelsByMakeYear,
  decodeVehicleVin,
  sendGmailConfirmation,
  getYoutubeTutorials,
} from '../controllers/integrationController.js';
import {
  verifyWhatsAppWebhook,
  receiveWhatsAppMessage,
} from '../controllers/webhookController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import {
  integrationRateLimiter,
  webhookRateLimiter,
} from '../middlewares/integrationRateLimiter.js';
import { verifyWebhookAuth } from '../middlewares/webhookAuthMiddleware.js';
import { requestSanitizer } from '../middlewares/requestSanitizer.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.get('/bccr/current', getCurrentBccrRate);
router.get('/bccr/history', authenticateJWT, getBccrHistory);
router.get(
  '/civil-registry/:cedula',
  integrationRateLimiter,
  authenticateJWT,
  lookupCivilRegistryByCedula
);
router.get('/vehicles/models', integrationRateLimiter, getVehicleModelsByMakeYear);
router.get('/vehicles/vin/:vin', integrationRateLimiter, decodeVehicleVin);
router.get('/youtube/tutorials', integrationRateLimiter, getYoutubeTutorials);

router.get('/whatsapp/webhook', webhookRateLimiter, verifyWhatsAppWebhook);
router.post(
  '/whatsapp/webhook',
  webhookRateLimiter,
  verifyWebhookAuth,
  requestSanitizer,
  receiveWhatsAppMessage
);

router.post(
  '/gmail/send-confirmation',
  integrationRateLimiter,
  authenticateJWT,
  requestSanitizer,
  sendGmailConfirmation
);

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
