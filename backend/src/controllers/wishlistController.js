import { wishlistService } from '../services/wishlistService.js';

export async function getWishlist(req, res, next) {
  try {
    const items = await wishlistService.getUserWishlist(req.user.id);
    return res.status(200).json({ success: true, data: items });
  } catch (error) {
    return next(error);
  }
}

export async function getWishlistRecommendations(req, res, next) {
  try {
    const limit = Number(req.query?.limit || 6);
    const data = await wishlistService.getComplementaryRecommendations(req.user.id, { limit });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function addWishlistAlert(req, res, next) {
  try {
    const created = await wishlistService.saveWishlistAlert(req.user.id, req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    return next(error);
  }
}

export async function removeWishlistAlert(req, res, next) {
  try {
    const result = await wishlistService.deleteWishlistAlert(req.user.id, req.params.id);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
