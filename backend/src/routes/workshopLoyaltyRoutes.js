import { Router } from 'express';
import { validateWorkshopVoucher } from '../controllers/loyaltyController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.post(
  '/loyalty/validate-voucher',
  authorizeRoles(USER_ROLES.COLABORADOR, USER_ROLES.ADMIN),
  validateWorkshopVoucher
);

export default router;
