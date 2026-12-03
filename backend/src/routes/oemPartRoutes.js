import { Router } from 'express';
import { bulkCreateOemParts } from '../controllers/catalogController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.post(
  '/bulk',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.COLABORADOR),
  bulkCreateOemParts
);

export default router;
