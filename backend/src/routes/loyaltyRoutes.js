import { Router } from 'express';
import {
  confirmKitService,
  getMyStatus,
  listAgreements,
  recordService,
  redeemVoucher,
} from '../controllers/loyaltyController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.get('/agreements', listAgreements);

router.use(authenticateJWT);

router.get(
  '/my-status',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  getMyStatus
);
router.post(
  '/redeem-voucher',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  redeemVoucher
);
router.post(
  '/confirm-kit-service',
  authorizeRoles(USER_ROLES.COMPRADOR, USER_ROLES.ADMIN),
  confirmKitService
);
router.post(
  '/record-service',
  authorizeRoles(USER_ROLES.COLABORADOR, USER_ROLES.ADMIN),
  recordService
);

export default router;
