import { Router } from 'express';
import { uploadEvidence, uploadModel3D } from '../controllers/uploadController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import {
  uploadEvidenceMiddleware,
  uploadModel3DMiddleware,
} from '../middlewares/uploadMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.post('/evidence', uploadEvidenceMiddleware, uploadEvidence);
router.post(
  '/model-3d',
  authorizeRoles(USER_ROLES.ADMIN),
  uploadModel3DMiddleware,
  uploadModel3D
);

export default router;
