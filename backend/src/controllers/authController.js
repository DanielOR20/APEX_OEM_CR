import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME, extractAuthToken } from '../middlewares/authMiddleware.js';
import { authService } from '../services/authService.js';

function getAuthCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 8 * 3600 * 1000,
    path: '/',
  };
}

function attachAuthCookie(res, token) {
  if (token && typeof res?.cookie === 'function') {
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
  }
}

function clearAuthCookie(res) {
  if (typeof res?.clearCookie === 'function') {
    const isProd = env.nodeEnv === 'production';
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      path: '/',
    });
  }
}

function extractClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '0.0.0.0';
}

export async function register(req, res, next) {
  try {
    const result = await authService.registerBuyer(req.body, extractClientIp(req));
    attachAuthCookie(res, result?.token);
    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function registerWorkshop(req, res, next) {
  try {
    const result = await authService.registerWorkshopApplicant(req.body, extractClientIp(req));
    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body ?? {};
    const result = await authService.login(email, password);
    attachAuthCookie(res, result?.token);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res, next) {
  try {
    const profile = await authService.getProfile(req.user.id);
    return res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const rawToken = extractAuthToken(req) || null;
    const result = await authService.logout(req.user, rawToken);
    clearAuthCookie(res);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const result = await authService.forgotPassword(req.body?.email);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const result = await authService.resetPassword(req.body);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function googleAuth(req, res, next) {
  try {
    const result = await authService.authenticateWithGoogle(req.body, extractClientIp(req));
    attachAuthCookie(res, result?.token);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function requestPhoneOtp(req, res, next) {
  try {
    const result = await authService.requestPhoneOtp(req.body);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function verifyPhoneOtp(req, res, next) {
  try {
    const result = await authService.verifyPhoneOtp(req.body, extractClientIp(req));
    attachAuthCookie(res, result?.token);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const updated = await authService.updateDeliveryProfile(req.user.id, req.body);
    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadAvatar(req, res, next) {
  try {
    const result = await authService.updateUserAvatar(req.user.id, req.file);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const result = await authService.changePassword(req.user.id, req.body);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
