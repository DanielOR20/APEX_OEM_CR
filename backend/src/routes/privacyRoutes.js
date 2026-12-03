import { Router } from 'express';
import {
  getPolicies,
  requestDeletion,
  listDeletionRequests,
} from '../controllers/privacyController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.get('/policies', getPolicies);
router.post('/deletion-request', authenticateJWT, requestDeletion);
router.get(
  '/deletion-requests',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR),
  listDeletionRequests
);

export default router;
