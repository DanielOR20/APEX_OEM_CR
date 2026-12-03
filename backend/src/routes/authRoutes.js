import { Router } from 'express';
import {
  register,
  registerWorkshop,
  login,
  me,
  logout,
  forgotPassword,
  resetPassword,
} from '../controllers/authController.js';
import { authenticateJWT } from '../middlewares/authMiddleware.js';
import { authLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.post('/register', authLimiter, register);
router.post('/register-workshop', authLimiter, registerWorkshop);
router.post('/login', authLimiter, login);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

router.post('/logout', authenticateJWT, logout);
router.get('/me', authenticateJWT, me);

export default router;
