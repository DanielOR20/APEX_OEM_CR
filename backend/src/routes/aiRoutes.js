import { Router } from 'express';
import { z } from 'zod';
import {
  listAgents,
  executeAgent,
  runBackgroundCycle,
  getExecutionLogs,
  getAiMetrics,
  listSpecializedAgents,
  executeSpecializedAgent,
  assistantChat,
  getAdminDailyReport,
  executeAdminAssistantAction,
  getAiHealth,
} from '../controllers/aiController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { validate } from '../middlewares/validateMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

const agentNumberParamSchema = z.object({
  agentNumber: z.coerce.number().int().positive('Número de agente inválido.'),
});

const executeAgentBodySchema = z.object({}).passthrough();

const specializedExecuteBodySchema = z
  .object({
    agent_key: z.string().trim().min(1, 'Debes indicar agent_key.'),
  })
  .passthrough();

const assistantChatBodySchema = z
  .object({
    message: z.string().optional(),
    question: z.string().optional(),
    query: z.string().optional(),
  })
  .passthrough();

const backgroundCycleBodySchema = z.object({}).passthrough();

const adminActionBodySchema = z
  .object({
    action_type: z.enum(['review_workshop', 'moderate_inventory', 'update_order_status']),
  })
  .passthrough();

router.get('/health', getAiHealth);

router.use(authenticateJWT);

router.get('/agents', listAgents);
router.post(
  '/agents/:agentNumber/execute',
  validate(agentNumberParamSchema, 'params'),
  validate(executeAgentBodySchema),
  executeAgent
);
router.get('/specialized', listSpecializedAgents);
router.post(
  '/specialized/execute',
  validate(specializedExecuteBodySchema),
  executeSpecializedAgent
);
router.post('/assistant/chat', validate(assistantChatBodySchema), assistantChat);
router.get(
  '/assistant/daily-report',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR),
  getAdminDailyReport
);
router.post(
  '/assistant/admin-action',
  authorizeRoles(USER_ROLES.ADMIN),
  validate(adminActionBodySchema),
  executeAdminAssistantAction
);
router.post(
  '/background/run-cycle',
  authorizeRoles(USER_ROLES.ADMIN),
  validate(backgroundCycleBodySchema),
  runBackgroundCycle
);
router.get('/logs', authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR), getExecutionLogs);
router.get('/metrics', authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR), getAiMetrics);

export default router;
