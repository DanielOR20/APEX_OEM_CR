import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import privacyRoutes from './privacyRoutes.js';
import integrationRoutes from './integrationRoutes.js';
import catalogRoutes from './catalogRoutes.js';
import oemPartRoutes from './oemPartRoutes.js';
import workshopRoutes from './workshopRoutes.js';
import orderRoutes from './orderRoutes.js';
import adminRoutes from './adminRoutes.js';
import aiRoutes from './aiRoutes.js';
import n8nRoutes from './n8nRoutes.js';
import uploadRoutes from './uploadRoutes.js';
import wishlistRoutes from './wishlistRoutes.js';
import auditRoutes from './auditRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/privacy', privacyRoutes);
router.use('/integrations', integrationRoutes);
router.use('/catalog', catalogRoutes);
router.use('/oem-parts', oemPartRoutes);
router.use('/workshops', workshopRoutes);
router.use('/orders', orderRoutes);
router.use('/admin', adminRoutes);
router.use('/ai', aiRoutes);
router.use('/n8n', n8nRoutes);
router.use('/uploads', uploadRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/audit', auditRoutes);

export default router;
