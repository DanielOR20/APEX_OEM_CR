import { Router } from 'express';
import {
  downloadGovernanceDocument,
  listGovernanceDocuments,
} from '../controllers/governanceController.js';

const router = Router();

router.get('/documents', listGovernanceDocuments);
router.get('/documents/:slug/download', downloadGovernanceDocument);

export default router;
