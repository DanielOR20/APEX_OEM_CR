import { Router } from 'express';
import {
  listAgents,
  executeAgent,
  runBackgroundCycle,
  getExecutionLogs,
} from '../controllers/aiController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticateJWT);

router.get('/agents', listAgents);
router.post('/agents/:agentNumber/execute', executeAgent);
router.post('/background/run-cycle', authorizeRoles(USER_ROLES.ADMIN), runBackgroundCycle);
router.get('/logs', authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR), getExecutionLogs);

export default router;
