import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';
import { syncSessionStorageAliases } from '../migrations/storageMigrationRunner.js';
import { setInMemoryAuthToken } from '../services/apiClient.js';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import {
  hasCompleteCostaRicaDeliveryProfile,
  normalizeRoleName,
  normalizeUser,
} from '../models/userModel.js';
import { authService } from '../services/authService.js';
import { integrationService } from '../services/integrationService.js';

export function useCostaRicaRegistryAutoFill({ cedula, enabled = true, onMatch }) {
  const [searchingRegistry, setSearchingRegistry] = useState(false);
  const [registryVerified, setRegistryVerified] = useState(false);
  const [registryInfo, setRegistryInfo] = useState(null);
  const lastQueriedRef = useRef('');
  const onMatchRef = useRef(onMatch);

  useEffect(() => {
    onMatchRef.current = onMatch;
  }, [onMatch]);

  useEffect(() => {
    const cleanDigits = String(cedula || '').replace(/\D/g, '');
    if (!enabled || (cleanDigits.length !== 9 && cleanDigits.length !== 10)) {
      if (cleanDigits.length < 9 || cleanDigits.length > 10) {
        setRegistryVerified(false);
        setRegistryInfo(null);
        lastQueriedRef.current = '';
      }
      return undefined;
    }

    if (lastQueriedRef.current === cleanDigits) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingRegistry(true);
      try {
        const res = await integrationService.lookupCivilRegistry(cleanDigits);
        if (cancelled) return;
        lastQueriedRef.current = cleanDigits;
        if (res?.found && res?.full_name) {
          setRegistryVerified(true);
          setRegistryInfo(res);
          onMatchRef.current?.(res);
        } else {
          setRegistryVerified(false);
          setRegistryInfo(res || null);
        }
      } catch {
        if (!cancelled) {
          setRegistryVerified(false);
        }
      } finally {
        if (!cancelled) {
          setSearchingRegistry(false);
        }
      }
    }, 420);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cedula, enabled]);

  return {
    searchingRegistry,
    registryVerified,
    registryInfo,
    resetRegistryState: () => {
      setRegistryVerified(false);
      setRegistryInfo(null);
      lastQueriedRef.current = '';
    },
  };
}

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
        setInMemoryAuthToken(res.token);
        syncSessionStorageAliases(undefined, res.user);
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
        setInMemoryAuthToken(res.token);
        syncSessionStorageAliases(undefined, res.user);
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

  const uploadAvatar = useCallback(
    async (file) => {
      const result = await authService.uploadAvatar(file);
      await auth.refreshProfile?.();
      return result;
    },
    [auth]
  );

  const changePassword = useCallback(async ({ current_password, new_password }) => {
    return authService.changePassword({ current_password, new_password });
  }, []);

  const requestPasswordRecovery = useCallback(async (email) => {
    return authService.requestPasswordReset(String(email || '').trim().toLowerCase());
  }, []);

  const confirmPasswordRecovery = useCallback(async (payload) => {
    return authService.confirmPasswordReset(payload);
  }, []);

  const lookupCivilRegistry = useCallback(async (cedula) => {
    return integrationService.lookupCivilRegistry(cedula);
  }, []);

  const isDeliveryProfileReady = useMemo(
    () => hasCompleteCostaRicaDeliveryProfile(auth.user),
    [auth.user]
  );

  const logout = useCallback(() => {
    auth.logout();
  }, [auth.logout]);

  return {
    user: auth.user,
    token: auth.token,
    loading: auth.loading,
    isAuthenticated: auth.isAuthenticated,
    isDeliveryProfileReady,
    refreshProfile: auth.refreshProfile,
    logout,
    resolveRoleDashboardPath,
    extractControllerError,
    executeLogin,
    executeRegisterBuyer,
    executeRegisterWorkshop,
    executeGoogleAuth,
    requestPhoneOtp,
    verifyPhoneOtp,
    updateDeliveryProfile,
    uploadAvatar,
    changePassword,
    requestPasswordRecovery,
    confirmPasswordRecovery,
    lookupCivilRegistry,
    validateCostaRicaPhone,
    validatePasswordStrength,
    validateBuyerRegistrationInput,
    validateWorkshopRegistrationInput,
  };
}

export default useAuthController;
