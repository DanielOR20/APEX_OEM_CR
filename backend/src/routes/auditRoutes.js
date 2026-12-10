import { Router } from 'express';
import {
  listAuditLogs,
  getIntegritySnapshot,
  exportAuditCsv,
  getPartsTraceabilityReport,
  exportPartsTraceabilityReportCsv,
} from '../controllers/auditController.js';
import { verifyAuditAccess } from '../controllers/rbacController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT, authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR));

router.get('/rbac-check', verifyAuditAccess);
router.get('/logs', listAuditLogs);
router.get('/integrity', getIntegritySnapshot);
router.get('/export/csv', exportAuditCsv);
router.get('/parts-traceability', getPartsTraceabilityReport);
router.get('/parts-traceability/export/csv', exportPartsTraceabilityReportCsv);

export default router;
