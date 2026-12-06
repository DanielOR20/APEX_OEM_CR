import { Router } from 'express';
import {
  listVehicles,
  searchParts,
  getPartDetail,
  listKits,
  getGarage,
  addToGarage,
  updateGaragePhoto,
  removeFromGarage,
  identifyPartByImage,
} from '../controllers/catalogController.js';
import {
  federatedSearch,
  listSupplierSources,
  registerSupplierSource,
} from '../controllers/externalCatalogController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import {
  uploadGaragePhotoMiddleware,
  uploadIdentificationImageMiddleware,
} from '../middlewares/uploadMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.get('/vehicles', listVehicles);
router.get('/federated-search', federatedSearch);
router.get('/external-sources', authenticateJWT, authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR), listSupplierSources);
router.post('/external-sources', authenticateJWT, authorizeRoles(USER_ROLES.ADMIN), registerSupplierSource);
router.get('/parts', searchParts);
router.get('/parts/:id', getPartDetail);
router.get('/kits', listKits);
router.post(
  '/identify-by-image',
  authenticateJWT,
  uploadIdentificationImageMiddleware,
  identifyPartByImage
);

router.get('/garage', authenticateJWT, authorizeRoles(USER_ROLES.COMPRADOR), getGarage);
router.post(
  '/garage',
  authenticateJWT,
  authorizeRoles(USER_ROLES.COMPRADOR),
  uploadGaragePhotoMiddleware,
  addToGarage
);
router.patch(
  '/garage/:id/photo',
  authenticateJWT,
  authorizeRoles(USER_ROLES.COMPRADOR),
  uploadGaragePhotoMiddleware,
  updateGaragePhoto
);
router.delete(
  '/garage/:id',
  authenticateJWT,
  authorizeRoles(USER_ROLES.COMPRADOR),
  removeFromGarage
);

export default router;
