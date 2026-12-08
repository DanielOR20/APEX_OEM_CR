import { Router } from 'express';
import {
  listCrmLeads,
  createCrmLead,
  updateCrmLead,
  syncCrmFromGarage,
} from '../controllers/crmController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);
router.use(authorizeRoles(USER_ROLES.ADMIN, 'super_admin'));

router.get('/', listCrmLeads);
router.post('/sync-from-garage', syncCrmFromGarage);
router.post('/', createCrmLead);
router.patch('/:id', updateCrmLead);

export default router;
