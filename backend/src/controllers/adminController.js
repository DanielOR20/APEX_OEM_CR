import { adminModerationService } from '../services/adminModerationService.js';
import { catalogService } from '../services/catalogService.js';
import { orderAndLogisticsService } from '../services/orderAndLogisticsService.js';

export async function getOverview(_req, res, next) {
  try {
    const overview = await adminModerationService.getAdminOverview();
    return res.status(200).json({ success: true, data: overview });
  } catch (error) {
    return next(error);
  }
}

export async function listUsers(_req, res, next) {
  try {
    const users = await adminModerationService.listUsers();
    return res.status(200).json({ success: true, data: users });
  } catch (error) {
    return next(error);
  }
}

export async function updateUserRoleStatus(req, res, next) {
  try {
    const updated = await adminModerationService.updateUserRoleAndStatus(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function updateUserTrust(req, res, next) {
  try {
    const updated = await adminModerationService.updateUserRoleAndStatus(
      req.user.id,
      req.params.id,
      {
        is_trusted_customer: Boolean(req.body?.is_trusted_customer),
        trust_note: req.body?.trust_note ?? req.body?.notes ?? null,
      }
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function listAllOrders(_req, res, next) {
  try {
    const orders = await adminModerationService.listAllOrders();
    return res.status(200).json({ success: true, data: orders });
  } catch (error) {
    return next(error);
  }
}

export async function listAllClaims(_req, res, next) {
  try {
    const claims = await adminModerationService.listAllClaims();
    return res.status(200).json({ success: true, data: claims });
  } catch (error) {
    return next(error);
  }
}

export async function publishPolicy(req, res, next) {
  try {
    const policy = await adminModerationService.publishLegalPolicy(req.user.id, req.body);
    return res.status(201).json({ success: true, data: policy });
  } catch (error) {
    return next(error);
  }
}

export async function listPendingWorkshops(_req, res, next) {
  try {
    const workshops = await adminModerationService.getPendingWorkshops();
    return res.status(200).json({ success: true, data: workshops });
  } catch (error) {
    return next(error);
  }
}

export async function reviewWorkshop(req, res, next) {
  try {
    const { decision, notes, hacienda_verified } = req.body ?? {};
    const updated = await adminModerationService.reviewWorkshop(
      req.user.id,
      req.params.id,
      decision,
      notes,
      hacienda_verified
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function listPendingInventory(_req, res, next) {
  try {
    const items = await adminModerationService.getPendingInventory();
    return res.status(200).json({ success: true, data: items });
  } catch (error) {
    return next(error);
  }
}

export async function moderateInventory(req, res, next) {
  try {
    const { decision, notes } = req.body ?? {};
    const updated = await adminModerationService.moderateInventoryItem(
      req.user.id,
      req.params.id,
      decision,
      notes
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function createMasterCatalogEntry(req, res, next) {
  try {
    const created = await catalogService.createAdminCatalogEntry(req.user.id, req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    return next(error);
  }
}

export async function resolveClaim(req, res, next) {
  try {
    const updated = await orderAndLogisticsService.resolveWarrantyClaim(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function listAgreementsAndSettlements(_req, res, next) {
  try {
    const data = await adminModerationService.listAgreementsAndSettlements();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function updateWorkshopAgreement(req, res, next) {
  try {
    const updated = await adminModerationService.updateWorkshopAgreement(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function settleLoyaltyVoucher(req, res, next) {
  try {
    const updated = await adminModerationService.settleLoyaltyVoucher(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function listCuratedCatalogImages(_req, res, next) {
  try {
    const gallery = await adminModerationService.listCuratedCatalogImages();
    return res.status(200).json({ success: true, data: gallery });
  } catch (error) {
    return next(error);
  }
}

export async function updateCatalogPartImage(req, res, next) {
  try {
    const updated = await adminModerationService.updateOemPartImage(
      req.user.id,
      req.params.id,
      req.body?.image_url
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function updatePartCustomImage(req, res, next) {
  try {
    const updated = await adminModerationService.updateOemPartImageFlexible(
      req.user.id,
      req.params.id,
      {
        imageUrl: req.body?.image_url,
        uploadedFile: req.file || null,
      }
    );
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
}
