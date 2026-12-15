import { Router } from 'express';
import {
  getOverview,
  listUsers,
  updateUserRoleStatus,
  updateUserTrust,
  listAllOrders,
  listAllClaims,
  publishPolicy,
  listPendingWorkshops,
  reviewWorkshop,
  listPendingInventory,
  moderateInventory,
  createMasterCatalogEntry,
  resolveClaim,
  listAgreementsAndSettlements,
  updateWorkshopAgreement,
  settleLoyaltyVoucher,
  listCuratedCatalogImages,
  updateCatalogPartImage,
  updatePartCustomImage,
} from '../controllers/adminController.js';
import { verifyAdminAccess } from '../controllers/rbacController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { uploadPartImageMiddleware } from '../middlewares/uploadMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.get(
  '/overview',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR),
  getOverview
);

router.use(authorizeRoles(USER_ROLES.ADMIN));

router.get('/rbac-check', verifyAdminAccess);
router.get('/users', listUsers);
router.patch('/users/:id/role-status', updateUserRoleStatus);
router.patch('/users/:id/trust', updateUserTrust);
router.get('/orders', listAllOrders);
router.get('/claims', listAllClaims);
router.post('/policies', publishPolicy);

router.get('/workshops/pending', listPendingWorkshops);
router.patch('/workshops/:id/review', reviewWorkshop);
router.get('/inventory/pending', listPendingInventory);
router.patch('/inventory/:id/moderate', moderateInventory);
router.patch('/offers/:id/moderate', moderateInventory);
router.post('/catalog/master', createMasterCatalogEntry);
router.get('/catalog/curated-images', listCuratedCatalogImages);
router.patch('/catalog/parts/:id/image', updateCatalogPartImage);
router.patch('/parts/:id/image', uploadPartImageMiddleware, updatePartCustomImage);
router.patch('/claims/:id/resolve', resolveClaim);
router.get('/agreements', listAgreementsAndSettlements);
router.patch('/workshops/:id/agreement', updateWorkshopAgreement);
router.patch('/loyalty/vouchers/:id/settle', settleLoyaltyVoucher);

export default router;
