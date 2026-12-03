import { Router } from 'express';
import {
  verifyN8nSecret,
  bccrSyncWebhook,
  notificationsWebhook,
  privacyDeletionWebhook,
} from '../controllers/n8nController.js';

const router = Router();

router.use(verifyN8nSecret);

router.post('/webhooks/bccr-sync', bccrSyncWebhook);
router.post('/webhooks/notifications', notificationsWebhook);
router.post('/webhooks/privacy-deletion', privacyDeletionWebhook);

export default router;
