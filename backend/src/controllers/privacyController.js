import { privacyService } from '../services/privacyService.js';

export async function getPolicies(_req, res, next) {
  try {
    const policies = await privacyService.getActivePolicies();
    return res.status(200).json({
      success: true,
      data: policies,
    });
  } catch (error) {
    return next(error);
  }
}

export async function requestDeletion(req, res, next) {
  try {
    const result = await privacyService.requestDataDeletion(
      req.user.id,
      {
        reason: req.body?.reason,
        password: req.body?.password,
      },
      req.user
    );
    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listDeletionRequests(_req, res, next) {
  try {
    const requests = await privacyService.getDeletionRequestsForAudit();
    return res.status(200).json({
      success: true,
      data: requests,
    });
  } catch (error) {
    return next(error);
  }
}
