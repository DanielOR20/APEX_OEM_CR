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

/**
 * Alias de compatibilidad (`/api/v1/workshops/me/*` -> rutas canónicas `/api/v1/workshop/*`).
 * Se conservan sin ruptura para clientes existentes y documentación heredada, emitiendo cabecera
 * informativa `X-Canonical-Path` hacia el endpoint principal en `workshopLoyaltyRoutes.js`.
 */
function markCanonicalWorkshopAlias(canonicalPath) {
  return (_req, res, next) => {
    res.setHeader('X-Canonical-Path', canonicalPath);
    res.setHeader('Deprecation', 'false');
    next();
  };
}

router.use(authenticateJWT, authorizeRoles(USER_ROLES.COLABORADOR));

router.get('/me/dashboard', markCanonicalWorkshopAlias('/api/v1/workshop/dashboard'), getDashboard);
router.get('/me/orders', markCanonicalWorkshopAlias('/api/v1/workshop/orders'), getMyOrders);
router.get('/me/quotes', markCanonicalWorkshopAlias('/api/v1/workshop/quotes'), getMyQuotes);
router.post('/me/inventory', markCanonicalWorkshopAlias('/api/v1/workshop/offers'), publishInventory);
router.patch(
  '/me/inventory/:id',
  markCanonicalWorkshopAlias('/api/v1/workshop/offers/:id'),
  updateOffer
);
router.post(
  '/requests/:requestId/quotes',
  markCanonicalWorkshopAlias('/api/v1/workshop/quotes'),
  createQuote
);

export default router;
