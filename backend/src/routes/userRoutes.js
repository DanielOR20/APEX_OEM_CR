import { Router } from 'express';
import {
  getMyProfile,
  updateMyProfile,
  uploadAvatar,
} from '../controllers/userController.js';
import { authenticateJWT } from '../middlewares/authMiddleware.js';
import { uploadAvatarMiddleware } from '../middlewares/uploadMiddleware.js';

const router = Router();

router.get('/me', authenticateJWT, getMyProfile);
router.put('/me/profile', authenticateJWT, updateMyProfile);
router.patch('/me/avatar', authenticateJWT, uploadAvatarMiddleware, uploadAvatar);

export default router;
