import { Router } from 'express';
import { z } from 'zod';
import {
  createRequest,
  createOrder,
  getMyOrders,
  getBuyerDashboard,
  getMyRequests,
  acceptQuote,
  getMyClaims,
  getTracking,
  addMilestone,
  createClaim,
  getReceipt,
  confirmDelivery,
} from '../controllers/orderController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { paymentLimiter } from '../middlewares/integrationRateLimiter.js';
import { validate } from '../middlewares/validateMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

const createPartRequestBodySchema = z
  .object({
    motorcycle_id: z.coerce.number().int().positive('Debes indicar la motocicleta.'),
    part_name: z.string().trim().min(1, 'El nombre del repuesto es requerido.'),
  })
  .passthrough();

const createOrderBodySchema = z
  .object({
    workshop_id: z.coerce.number().int().positive('Debes especificar el taller.'),
    acquisition_mode: z.string().trim().min(1, 'La modalidad de adquisición es requerida.'),
  })
  .passthrough();

const createClaimBodySchema = z
  .object({
    order_id: z.coerce.number().int().positive('Debes indicar la orden asociada.'),
    reason: z.string().trim().min(1, 'El motivo del reclamo es requerido.'),
    description: z.string().trim().min(1, 'La descripción del reclamo es requerida.'),
  })
  .passthrough();

const addMilestoneBodySchema = z
  .object({
    milestone: z.string().trim().min(1, 'El hito logístico es requerido.'),
    description: z.string().trim().min(1, 'La descripción es requerida.'),
    location: z.string().trim().min(1, 'La ubicación es requerida.'),
  })
  .passthrough();

const acceptQuoteBodySchema = z.object({}).passthrough();

router.use(authenticateJWT);

router.get('/my-orders', authorizeRoles(USER_ROLES.COMPRADOR), getMyOrders);
router.get('/my-dashboard', authorizeRoles(USER_ROLES.COMPRADOR), getBuyerDashboard);
router.get('/my-requests', authorizeRoles(USER_ROLES.COMPRADOR), getMyRequests);
router.get('/my-claims', authorizeRoles(USER_ROLES.COMPRADOR), getMyClaims);
router.patch(
  '/quotes/:quoteId/accept',
  paymentLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR),
  validate(acceptQuoteBodySchema),
  acceptQuote
);

router.post(
  '/requests',
  authorizeRoles(USER_ROLES.COMPRADOR),
  validate(createPartRequestBodySchema),
  createRequest
);
router.post(
  '/',
  paymentLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR),
  validate(createOrderBodySchema),
  createOrder
);
router.post(
  '/claims',
  authorizeRoles(USER_ROLES.COMPRADOR),
  validate(createClaimBodySchema),
  createClaim
);

router.get(
  '/:id/receipt',
  authorizeRoles(
    USER_ROLES.COMPRADOR,
    USER_ROLES.COLABORADOR,
    USER_ROLES.ADMIN,
    USER_ROLES.AUDITOR
  ),
  getReceipt
);

router.get(
  '/:id/tracking',
  authorizeRoles(
    USER_ROLES.COMPRADOR,
    USER_ROLES.COLABORADOR,
    USER_ROLES.ADMIN,
    USER_ROLES.AUDITOR
  ),
  getTracking
);
router.post(
  '/:id/tracking',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.COLABORADOR),
  validate(addMilestoneBodySchema),
  addMilestone
);
router.post(
  '/:id/confirm-delivery',
  authorizeRoles(USER_ROLES.COMPRADOR),
  confirmDelivery
);

export default router;
