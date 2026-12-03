import { Router } from 'express';
import {
  listVehicles,
  searchParts,
  getPartDetail,
  listKits,
  getGarage,
  addToGarage,
  removeFromGarage,
} from '../controllers/catalogController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.get('/vehicles', listVehicles);
router.get('/parts', searchParts);
router.get('/parts/:id', getPartDetail);
router.get('/kits', listKits);

router.get('/garage', authenticateJWT, authorizeRoles(USER_ROLES.COMPRADOR), getGarage);
router.post('/garage', authenticateJWT, authorizeRoles(USER_ROLES.COMPRADOR), addToGarage);
router.delete(
  '/garage/:id',
  authenticateJWT,
  authorizeRoles(USER_ROLES.COMPRADOR),
  removeFromGarage
);

export default router;
