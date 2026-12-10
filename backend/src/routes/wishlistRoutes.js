import { Router } from 'express';
import {
  getWishlist,
  getWishlistRecommendations,
  addWishlistAlert,
  removeWishlistAlert,
} from '../controllers/wishlistController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT, authorizeRoles(USER_ROLES.COMPRADOR));

router.get('/', getWishlist);
router.get('/recommendations', getWishlistRecommendations);
router.post('/', addWishlistAlert);
router.delete('/:id', removeWishlistAlert);

export default router;
