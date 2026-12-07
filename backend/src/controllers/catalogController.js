import { catalogService } from '../services/catalogService.js';
import { partVisionIdentifier } from '../integrations/partVisionIdentifier.js';

export async function listVehicles(req, res, next) {
  try {
    const result = await catalogService.listCatalogVehicles(req.query);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function searchParts(req, res, next) {
  try {
    const result = await catalogService.searchOemParts(req.query);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function getPartDetail(req, res, next) {
  try {
    const detail = await catalogService.getPartDetailAndOffers(req.params.id);
    return res.status(200).json({ success: true, data: detail });
  } catch (error) {
    return next(error);
  }
}

export async function listKits(req, res, next) {
  try {
    const kits = await catalogService.listMaintenanceKits({
      motorcycle_id: req.query?.motorcycle_id,
      brand: req.query?.brand,
      year: req.query?.year,
      delivery_zone: req.query?.delivery_zone,
    });
    return res.status(200).json({ success: true, data: kits });
  } catch (error) {
    return next(error);
  }
}

export async function getGarage(req, res, next) {
  try {
    const items = await catalogService.getUserGarage(req.user.id);
    return res.status(200).json({ success: true, data: items });
  } catch (error) {
    return next(error);
  }
}

export async function addToGarage(req, res, next) {
  try {
    const uploadedFile = req.file || req.files?.photo?.[0] || req.files?.file?.[0] || null;
    const entry = await catalogService.addMotorcycleToGarage(req.user.id, req.body, uploadedFile);
    return res.status(201).json({ success: true, data: entry });
  } catch (error) {
    return next(error);
  }
}

export async function updateGaragePhoto(req, res, next) {
  try {
    const uploadedFile = req.file || req.files?.photo?.[0] || req.files?.file?.[0] || null;
    const entry = await catalogService.updateGaragePhoto(req.user.id, req.params.id, uploadedFile);
    return res.status(200).json({ success: true, data: entry });
  } catch (error) {
    return next(error);
  }
}

export async function removeFromGarage(req, res, next) {
  try {
    const result = await catalogService.removeMotorcycleFromGarage(req.user.id, req.params.id);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function bulkCreateOemParts(req, res, next) {
  try {
    const result = await catalogService.bulkCreateOemParts(req.user, req.body);
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function identifyPartByImage(req, res, next) {
  try {
    const uploadedFile =
      req.file ||
      req.files?.image?.[0] ||
      req.files?.photo?.[0] ||
      req.files?.file?.[0] ||
      null;

    const result = await partVisionIdentifier.identifyPart({
      motorcycle_id: req.body?.motorcycle_id || null,
      brand: req.body?.brand || '',
      model: req.body?.model || '',
      description: req.body?.description || '',
      uploadedFile,
    });

    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
