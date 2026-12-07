import { Router } from 'express';
import {
  register,
  registerWorkshop,
  login,
  me,
  logout,
  forgotPassword,
  resetPassword,
  googleAuth,
  requestPhoneOtp,
  verifyPhoneOtp,
  updateProfile,
  uploadAvatar,
  changePassword,
} from '../controllers/authController.js';
import { authenticateJWT } from '../middlewares/authMiddleware.js';
import { uploadAvatarMiddleware } from '../middlewares/uploadMiddleware.js';
import { authLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  authEndpointLimiter,
  otpRateLimiter,
} from '../middlewares/integrationRateLimiter.js';
import { guardServerComputedFieldsMiddleware } from '../middlewares/requestSanitizer.js';

const router = Router();

router.post('/register', authLimiter, guardServerComputedFieldsMiddleware, register);
router.post('/register-workshop', authLimiter, guardServerComputedFieldsMiddleware, registerWorkshop);
router.post('/login', authLimiter, login);
router.post('/google', authEndpointLimiter, guardServerComputedFieldsMiddleware, googleAuth);
router.post('/phone/request-otp', otpRateLimiter, requestPhoneOtp);
router.post('/phone/verify-otp', otpRateLimiter, guardServerComputedFieldsMiddleware, verifyPhoneOtp);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

router.post('/logout', authenticateJWT, logout);
router.get('/me', authenticateJWT, me);
router.put('/profile', authenticateJWT, guardServerComputedFieldsMiddleware, updateProfile);
router.patch('/profile/avatar', authenticateJWT, uploadAvatarMiddleware, uploadAvatar);
router.put(
  '/change-password',
  authenticateJWT,
  guardServerComputedFieldsMiddleware,
  changePassword
);

export default router;
