import { Router } from 'express';
import { z } from 'zod';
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
import { validate } from '../middlewares/validateMiddleware.js';

const router = Router();

const registerBodySchema = z
  .object({
    full_name: z.string().trim().min(1, 'El nombre completo es requerido.'),
    email: z.string().trim().email('Formato de correo electrónico inválido.'),
    phone: z.string().trim().min(1, 'El teléfono es requerido.'),
    password: z.string().min(1, 'La contraseña es requerida.'),
    national_id: z.string().optional().nullable(),
    accepted_privacy_policy: z.boolean().optional(),
    accepted_terms: z.boolean().optional(),
  })
  .passthrough();

const registerWorkshopBodySchema = registerBodySchema.extend({
  business_name: z.string().trim().min(1, 'El nombre comercial es requerido.'),
  legal_id: z.string().trim().min(1, 'La cédula jurídica o física es requerida.'),
  province: z.string().trim().min(1, 'La provincia es requerida.'),
  canton: z.string().trim().min(1, 'El cantón es requerido.'),
  address: z.string().trim().min(1, 'La dirección es requerida.'),
  authorized_brands: z.array(z.string().trim().min(1)).min(1),
});

const loginBodySchema = z.object({
  email: z.string().trim().email('Formato de correo electrónico inválido.'),
  password: z.string().min(1, 'La contraseña es requerida.'),
});

const googleAuthBodySchema = z
  .object({
    credential: z.string().optional(),
    email: z.string().email().optional(),
    full_name: z.string().optional(),
    google_id: z.string().optional(),
    avatar_url: z.string().optional().nullable(),
  })
  .passthrough();

const phoneOtpRequestBodySchema = z.object({
  phone: z.string().trim().min(4, 'El teléfono es requerido.'),
});

const phoneOtpVerifyBodySchema = z
  .object({
    phone: z.string().trim().min(4, 'El teléfono es requerido.'),
    code: z.string().trim().min(4, 'El código OTP es requerido.'),
    full_name: z.string().optional(),
  })
  .passthrough();

const forgotPasswordBodySchema = z.object({
  email: z.string().trim().email('Formato de correo electrónico inválido.'),
});

const resetPasswordBodySchema = z.object({
  email: z.string().trim().email('Formato de correo electrónico inválido.'),
  code: z.string().trim().min(4, 'El código de recuperación es requerido.'),
  new_password: z.string().min(1, 'La nueva contraseña es requerida.'),
});

const updateProfileBodySchema = z
  .object({
    full_name: z.string().trim().min(2),
    national_id: z.string().trim().min(5),
    phone: z.string().trim().min(6),
    province: z.string().trim().min(2),
    canton: z.string().trim().min(2),
    district: z.string().trim().min(2),
    exact_address: z.string().trim().min(5),
    delivery_notes: z.string().optional().nullable(),
  })
  .passthrough();

const changePasswordBodySchema = z
  .object({
    current_password: z.string().min(1, 'La contraseña actual es requerida.'),
    new_password: z.string().min(1, 'La nueva contraseña es requerida.'),
  })
  .passthrough();

router.post(
  '/register',
  authLimiter,
  guardServerComputedFieldsMiddleware,
  validate(registerBodySchema),
  register
);
router.post(
  '/register-workshop',
  authLimiter,
  guardServerComputedFieldsMiddleware,
  validate(registerWorkshopBodySchema),
  registerWorkshop
);
router.post('/login', authLimiter, validate(loginBodySchema), login);
router.post(
  '/google',
  authEndpointLimiter,
  guardServerComputedFieldsMiddleware,
  validate(googleAuthBodySchema),
  googleAuth
);
router.post(
  '/phone/request-otp',
  otpRateLimiter,
  validate(phoneOtpRequestBodySchema),
  requestPhoneOtp
);
router.post(
  '/phone/verify-otp',
  otpRateLimiter,
  guardServerComputedFieldsMiddleware,
  validate(phoneOtpVerifyBodySchema),
  verifyPhoneOtp
);
router.post('/forgot-password', authLimiter, validate(forgotPasswordBodySchema), forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordBodySchema), resetPassword);

router.post('/logout', authenticateJWT, logout);
router.get('/me', authenticateJWT, me);
router.put(
  '/profile',
  authenticateJWT,
  guardServerComputedFieldsMiddleware,
  validate(updateProfileBodySchema),
  updateProfile
);
router.patch('/profile/avatar', authenticateJWT, uploadAvatarMiddleware, uploadAvatar);
router.put(
  '/change-password',
  authenticateJWT,
  guardServerComputedFieldsMiddleware,
  validate(changePasswordBodySchema),
  changePassword
);

export default router;
