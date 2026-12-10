import { Router } from 'express';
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
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.get('/my-orders', authorizeRoles(USER_ROLES.COMPRADOR), getMyOrders);
router.get('/my-dashboard', authorizeRoles(USER_ROLES.COMPRADOR), getBuyerDashboard);
router.get('/my-requests', authorizeRoles(USER_ROLES.COMPRADOR), getMyRequests);
router.get('/my-claims', authorizeRoles(USER_ROLES.COMPRADOR), getMyClaims);
router.patch('/quotes/:quoteId/accept', paymentLimiter, authorizeRoles(USER_ROLES.COMPRADOR), acceptQuote);

router.post('/requests', authorizeRoles(USER_ROLES.COMPRADOR), createRequest);
router.post('/', paymentLimiter, authorizeRoles(USER_ROLES.COMPRADOR), createOrder);
router.post('/claims', authorizeRoles(USER_ROLES.COMPRADOR), createClaim);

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
  addMilestone
);
router.post(
  '/:id/confirm-delivery',
  authorizeRoles(USER_ROLES.COMPRADOR),
  confirmDelivery
);

export default router;
