import { useCallback, useMemo } from 'react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';
import { syncSessionStorageAliases } from '../migrations/storageMigrationRunner.js';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import {
  hasCompleteCostaRicaDeliveryProfile,
  normalizeRoleName,
  normalizeUser,
} from '../models/userModel.js';
import { authService } from '../services/authService.js';

export const PHONE_CR_REGEX = /^(\+506[\s-]?)?[245678]\d{3}[\s-]?\d{4}$/;
export const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export function validateCostaRicaPhone(phone = '') {
  const clean = String(phone || '').trim();
  return PHONE_CR_REGEX.test(clean);
}

export function validatePasswordStrength(password = '') {
  return PASSWORD_POLICY_REGEX.test(String(password || ''));
}

export function validateBuyerRegistrationInput(payload = {}) {
  const errors = [];
  if (String(payload.full_name || '').trim().length < 3) {
    errors.push('Ingresa tu nombre completo (mínimo 3 caracteres).');
  }
  if (!String(payload.email || '').includes('@')) {
    errors.push('Ingresa un correo electrónico válido.');
  }
  if (!validateCostaRicaPhone(payload.phone)) {
    errors.push('Ingresa un teléfono válido de Costa Rica (ej. +506 8888-8888).');
  }
  if (!validatePasswordStrength(payload.password)) {
    errors.push('La contraseña requiere mínimo 8 caracteres, una mayúscula, una minúscula y un número.');
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateWorkshopRegistrationInput(payload = {}) {
  const errors = [];
  if (String(payload.workshop_name || payload.business_name || '').trim().length < 3) {
    errors.push('Ingresa el nombre comercial del taller.');
  }
  if (!String(payload.email || '').includes('@')) {
    errors.push('Ingresa un correo electrónico válido del taller.');
  }
  if (!validateCostaRicaPhone(payload.phone)) {
    errors.push('Ingresa un teléfono de contacto válido en Costa Rica.');
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function useAuthController() {
  const auth = useAuth();

  const resolveRoleDashboardPath = useCallback((role) => {
    return getDashboardPathForRole(normalizeRoleName(role));
  }, []);

  const extractControllerError = useCallback((error) => {
    return extractApiError(error);
  }, []);

  const executeLogin = useCallback(
    async ({ email, password }) => {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const authData = await auth.login(normalizedEmail, password);
      const user = normalizeUser(authData?.user);
      return {
        ...authData,
        user,
        dashboardPath: getDashboardPathForRole(user?.role),
      };
    },
    [auth]
  );

  const executeRegisterBuyer = useCallback(
    async (payload) => {
      const normalizedPayload = {
        ...payload,
        full_name: String(payload?.full_name || '').trim(),
        email: String(payload?.email || '').trim().toLowerCase(),
        phone: String(payload?.phone || '').trim(),
      };
      const result = await auth.registerBuyer(normalizedPayload);
      const user = normalizeUser(result?.user);
      return {
        ...result,
        user,
        dashboardPath: getDashboardPathForRole(user?.role || 'comprador'),
      };
    },
    [auth]
  );

  const executeRegisterWorkshop = useCallback(
    async (payload) => {
      const normalizedPayload = {
        ...payload,
        email: String(payload?.email || '').trim().toLowerCase(),
        phone: String(payload?.phone || '').trim(),
      };
      return auth.registerWorkshop(normalizedPayload);
    },
    [auth]
  );

  const executeGoogleAuth = useCallback(
    async (payload) => {
      if (typeof auth.loginWithGoogle === 'function') {
        const res = await auth.loginWithGoogle(payload);
        return {
          ...res,
          user: normalizeUser(res?.user),
          dashboardPath: getDashboardPathForRole(res?.user?.role || 'comprador'),
        };
      }
      const res = await authService.loginWithGoogle(payload);
      if (res?.token && res?.user) {
        syncSessionStorageAliases(res.token, res.user);
        await auth.refreshProfile?.();
      }
      return {
        ...res,
        dashboardPath: getDashboardPathForRole(res?.user?.role || 'comprador'),
      };
    },
    [auth]
  );

  const requestPhoneOtp = useCallback(async (phone) => {
    return authService.requestPhoneOtp(String(phone || '').trim());
  }, []);

  const verifyPhoneOtp = useCallback(
    async (payload) => {
      if (typeof auth.verifyPhoneOtp === 'function') {
        const res = await auth.verifyPhoneOtp(payload);
        return {
          ...res,
          user: normalizeUser(res?.user),
          dashboardPath: getDashboardPathForRole(res?.user?.role || 'comprador'),
        };
      }
      const res = await authService.verifyPhoneOtp(payload);
      if (res?.token && res?.user) {
        syncSessionStorageAliases(res.token, res.user);
        await auth.refreshProfile?.();
      }
      return {
        ...res,
        dashboardPath: getDashboardPathForRole(res?.user?.role || 'comprador'),
      };
    },
    [auth]
  );

  const updateDeliveryProfile = useCallback(
    async (payload) => {
      const updatedUser = await authService.updateDeliveryProfile(payload);
      await auth.refreshProfile?.();
      return updatedUser;
    },
    [auth]
  );

  const requestPasswordRecovery = useCallback(async (email) => {
    return authService.requestPasswordReset(String(email || '').trim().toLowerCase());
  }, []);

  const confirmPasswordRecovery = useCallback(async (payload) => {
    return authService.confirmPasswordReset(payload);
  }, []);

  const isDeliveryProfileReady = useMemo(
    () => hasCompleteCostaRicaDeliveryProfile(auth.user),
    [auth.user]
  );

  return {
    user: auth.user,
    token: auth.token,
    loading: auth.loading,
    isAuthenticated: auth.isAuthenticated,
    isDeliveryProfileReady,
    refreshProfile: auth.refreshProfile,
    logout: auth.logout,
    resolveRoleDashboardPath,
    extractControllerError,
    executeLogin,
    executeRegisterBuyer,
    executeRegisterWorkshop,
    executeGoogleAuth,
    requestPhoneOtp,
    verifyPhoneOtp,
    updateDeliveryProfile,
    requestPasswordRecovery,
    confirmPasswordRecovery,
    validateCostaRicaPhone,
    validatePasswordStrength,
    validateBuyerRegistrationInput,
    validateWorkshopRegistrationInput,
  };
}

export default useAuthController;
