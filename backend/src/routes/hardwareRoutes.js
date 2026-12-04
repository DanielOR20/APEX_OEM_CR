import { Router } from 'express';
import { listCompatibleHardware } from '../controllers/motorHoursController.js';

const router = Router();

router.get('/compatible', listCompatibleHardware);

export default router;
