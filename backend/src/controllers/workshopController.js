import { workshopService } from '../services/workshopService.js';

export async function getDashboard(req, res, next) {
  try {
    const dashboard = await workshopService.getWorkshopDashboard(req.user.id);
    return res.status(200).json({ success: true, data: dashboard });
  } catch (error) {
    return next(error);
  }
}

export async function publishInventory(req, res, next) {
  try {
    const item = await workshopService.publishInventoryItem(req.user.id, req.body);
    return res.status(201).json({ success: true, data: item });
  } catch (error) {
    return next(error);
  }
}

export async function updateOffer(req, res, next) {
  try {
    const item = await workshopService.updateInventoryOffer(req.user.id, req.params.id, req.body);
    return res.status(200).json({ success: true, data: item });
  } catch (error) {
    return next(error);
  }
}

export async function createQuote(req, res, next) {
  try {
    const targetRequestId = req.params.requestId ?? req.body?.request_id;
    const quote = await workshopService.submitQuote(req.user.id, targetRequestId, req.body);
    return res.status(201).json({ success: true, data: quote });
  } catch (error) {
    return next(error);
  }
}

export async function getMyOrders(req, res, next) {
  try {
    const orders = await workshopService.getWorkshopOrders(req.user.id);
    return res.status(200).json({ success: true, data: orders });
  } catch (error) {
    return next(error);
  }
}

export async function getMyQuotes(req, res, next) {
  try {
    const quotes = await workshopService.getWorkshopQuotes(req.user.id);
    return res.status(200).json({ success: true, data: quotes });
  } catch (error) {
    return next(error);
  }
}
