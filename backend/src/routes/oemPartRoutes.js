import { Router } from 'express';
import { bulkCreateOemParts } from '../controllers/catalogController.js';
import { updatePartCustomImage } from '../controllers/adminController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { uploadPartImageMiddleware } from '../middlewares/uploadMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.post(
  '/bulk',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.COLABORADOR),
  bulkCreateOemParts
);

router.patch(
  '/:id/image',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN),
  uploadPartImageMiddleware,
  updatePartCustomImage
);

export default router;
