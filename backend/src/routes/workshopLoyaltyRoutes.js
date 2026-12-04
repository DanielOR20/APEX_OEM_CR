import { Router } from 'express';
import { validateWorkshopVoucher } from '../controllers/loyaltyController.js';
import {
  getDashboard,
  publishInventory,
  updateOffer,
  createQuote,
  getMyOrders,
  getMyQuotes,
} from '../controllers/workshopController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.post(
  '/loyalty/validate-voucher',
  authorizeRoles(USER_ROLES.COLABORADOR, USER_ROLES.ADMIN),
  validateWorkshopVoucher
);

router.get('/dashboard', authorizeRoles(USER_ROLES.COLABORADOR), getDashboard);
router.get('/orders', authorizeRoles(USER_ROLES.COLABORADOR), getMyOrders);
router.get('/quotes', authorizeRoles(USER_ROLES.COLABORADOR), getMyQuotes);
router.post('/offers', authorizeRoles(USER_ROLES.COLABORADOR), publishInventory);
router.patch('/offers/:id', authorizeRoles(USER_ROLES.COLABORADOR), updateOffer);
router.post('/quotes', authorizeRoles(USER_ROLES.COLABORADOR), createQuote);

export default router;
