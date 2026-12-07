import { Router } from 'express';
import { uploadAvatar } from '../controllers/authController.js';
import { authenticateJWT } from '../middlewares/authMiddleware.js';
import { uploadAvatarMiddleware } from '../middlewares/uploadMiddleware.js';

const router = Router();

router.patch('/me/avatar', authenticateJWT, uploadAvatarMiddleware, uploadAvatar);

export default router;
