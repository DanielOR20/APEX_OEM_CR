import { Router } from 'express';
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

router.use(authenticateJWT, authorizeRoles(USER_ROLES.COLABORADOR));

router.get('/me/dashboard', getDashboard);
router.get('/me/orders', getMyOrders);
router.get('/me/quotes', getMyQuotes);
router.post('/me/inventory', publishInventory);
router.patch('/me/inventory/:id', updateOffer);
router.post('/requests/:requestId/quotes', createQuote);

export default router;
