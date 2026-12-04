import { Router } from 'express';
import {
  capturePaypalOrder,
  chargeCard,
  createPaypalOrder,
  listAvailableMethods,
  listMyTransactions,
  processPayment,
} from '../controllers/paymentController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { paymentLimiter } from '../middlewares/integrationRateLimiter.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.get(
  '/methods',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  listAvailableMethods
);
router.get(
  '/my-transactions',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  listMyTransactions
);
router.post(
  '/process',
  paymentLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  processPayment
);
router.post(
  '/card/charge',
  paymentLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  chargeCard
);
router.post(
  '/paypal/create-order',
  paymentLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  createPaypalOrder
);
router.post(
  '/paypal/capture-order',
  paymentLimiter,
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  capturePaypalOrder
);

export default router;
