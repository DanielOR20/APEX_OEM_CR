import { orderAndLogisticsService } from '../services/orderAndLogisticsService.js';

export async function createRequest(req, res, next) {
  try {
    const request = await orderAndLogisticsService.createPartRequest(req.user.id, req.body);
    return res.status(201).json({ success: true, data: request });
  } catch (error) {
    return next(error);
  }
}

export async function createOrder(req, res, next) {
  try {
    const order = await orderAndLogisticsService.createOrder(req.user.id, req.body);
    return res.status(201).json({ success: true, data: order });
  } catch (error) {
    return next(error);
  }
}

export async function getMyOrders(req, res, next) {
  try {
    const orders = await orderAndLogisticsService.getBuyerOrders(req.user.id);
    return res.status(200).json({ success: true, data: orders });
  } catch (error) {
    return next(error);
  }
}

export async function getBuyerDashboard(req, res, next) {
  try {
    const dashboard = await orderAndLogisticsService.getBuyerDashboard(req.user.id);
    return res.status(200).json({ success: true, data: dashboard });
  } catch (error) {
    return next(error);
  }
}

export async function getMyRequests(req, res, next) {
  try {
    const requests = await orderAndLogisticsService.getBuyerPartRequests(req.user.id);
    return res.status(200).json({ success: true, data: requests });
  } catch (error) {
    return next(error);
  }
}

export async function acceptQuote(req, res, next) {
  try {
    const result = await orderAndLogisticsService.acceptWorkshopQuote(
      req.user.id,
      req.params.quoteId,
      req.body ?? {}
    );
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function getMyClaims(req, res, next) {
  try {
    const claims = await orderAndLogisticsService.getBuyerClaims(req.user.id);
    return res.status(200).json({ success: true, data: claims });
  } catch (error) {
    return next(error);
  }
}

export async function getTracking(req, res, next) {
  try {
    const tracking = await orderAndLogisticsService.getOrderTracking(req.user, req.params.id);
    return res.status(200).json({ success: true, data: tracking });
  } catch (error) {
    return next(error);
  }
}

export async function addMilestone(req, res, next) {
  try {
    const result = await orderAndLogisticsService.addTrackingMilestone(
      req.user,
      req.params.id,
      req.body
    );
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

export async function createClaim(req, res, next) {
  try {
    const claim = await orderAndLogisticsService.createWarrantyClaim(req.user.id, req.body);
    return res.status(201).json({ success: true, data: claim });
  } catch (error) {
    return next(error);
  }
}

export async function getReceipt(req, res, next) {
  try {
    const receipt = await orderAndLogisticsService.getOrderReceipt(req.user, req.params.id);
    return res.status(200).json({ success: true, data: receipt });
  } catch (error) {
    return next(error);
  }
}

export async function confirmDelivery(req, res, next) {
  try {
    const result = await orderAndLogisticsService.confirmOrderDelivery(
      req.user.id,
      req.params.id
    );
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
