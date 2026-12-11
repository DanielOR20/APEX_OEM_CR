import { Router } from 'express';
import { z } from 'zod';
import {
  getPolicies,
  requestDeletion,
  listDeletionRequests,
} from '../controllers/privacyController.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/authMiddleware.js';
import { validate } from '../middlewares/validateMiddleware.js';
import { USER_ROLES } from '../config/constants.js';

const router = Router();

const deletionRequestBodySchema = z
  .object({
    reason: z
      .string({ message: 'El motivo de la solicitud de baja es requerido.' })
      .trim()
      .min(5, 'El motivo debe tener al menos 5 caracteres.')
      .max(1000, 'El motivo no puede exceder 1000 caracteres.'),
    password: z.string().optional(),
  })
  .passthrough();

router.get('/policies', getPolicies);
router.post(
  '/deletion-request',
  authenticateJWT,
  validate(deletionRequestBodySchema),
  requestDeletion
);
router.get(
  '/deletion-requests',
  authenticateJWT,
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR),
  listDeletionRequests
);

export default router;
