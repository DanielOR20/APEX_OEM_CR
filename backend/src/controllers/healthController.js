import { getHealthStatus } from '../services/healthService.js';

export async function getHealth(_req, res, next) {
  try {
    const health = await getHealthStatus();
    return res.status(200).json(health);
  } catch (error) {
    return next(error);
  }
}
