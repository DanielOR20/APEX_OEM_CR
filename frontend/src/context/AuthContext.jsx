import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  STORAGE_TOKEN_KEY,
  STORAGE_USER_KEY,
  CANONICAL_TOKEN_KEY,
  CANONICAL_USER_KEY,
} from '../services/apiClient.js';
import { authService } from '../services/authService.js';
import { syncSessionStorageAliases } from '../migrations/storageMigrationRunner.js';
import { getDashboardRouteByRole, normalizeUser } from '../models/userModel.js';

const AuthContext = createContext(null);

export function getDashboardPathForRole(role) {
  return getDashboardRouteByRole(role);
}

function readStoredUser() {
  try {
    const raw =
      localStorage.getItem(STORAGE_USER_KEY) ||
      localStorage.getItem(CANONICAL_USER_KEY);
    return raw ? normalizeUser(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(
    () => localStorage.getItem(STORAGE_TOKEN_KEY) || localStorage.getItem(CANONICAL_TOKEN_KEY)
  );
  const [user, setUser] = useState(() => readStoredUser());
  const [loading, setLoading] = useState(() =>
    Boolean(localStorage.getItem(STORAGE_TOKEN_KEY) || localStorage.getItem(CANONICAL_TOKEN_KEY))
  );

  const persistSession = useCallback((nextToken, nextUser) => {
    const cleanUser = nextUser ? normalizeUser(nextUser) : null;
    syncSessionStorageAliases(nextToken || undefined, cleanUser || undefined);
    if (nextToken) {
      setToken(nextToken);
    }
    if (cleanUser) {
      setUser(cleanUser);
    }
  }, []);

  const clearSession = useCallback(() => {
    syncSessionStorageAliases(null, null);
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const activeToken =
      localStorage.getItem(STORAGE_TOKEN_KEY) || localStorage.getItem(CANONICAL_TOKEN_KEY);
    if (!activeToken) {
      setLoading(false);
      return null;
    }

    try {
      const profile = await authService.getCurrentProfile();
      if (profile) {
        syncSessionStorageAliases(activeToken, profile);
        setUser(profile);
      }
      return profile;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleExpired = () => {
      clearSession();
    };
    window.addEventListener('apex:auth-expired', handleExpired);
    return () => window.removeEventListener('apex:auth-expired', handleExpired);
  }, [clearSession]);

  const login = useCallback(
    async (email, password) => {
      const data = await authService.login(email, password);
      persistSession(data.token, data.user);
      return data;
    },
    [persistSession]
  );

  const registerBuyer = useCallback(
    async (payload) => {
      const data = await authService.registerBuyer(payload);
      persistSession(data.token, data.user);
      return data;
    },
    [persistSession]
  );

  const registerWorkshop = useCallback(async (payload) => {
    return authService.registerWorkshop(payload);
  }, []);

  const loginWithGoogle = useCallback(
    async (payload) => {
      const data = await authService.loginWithGoogle(payload);
      persistSession(data.token, data.user);
      return data;
    },
    [persistSession]
  );

  const requestPhoneOtp = useCallback(async (phone) => {
    return authService.requestPhoneOtp(phone);
  }, []);

  const verifyPhoneOtp = useCallback(
    async (payload) => {
      const data = await authService.verifyPhoneOtp(payload);
      persistSession(data.token, data.user);
      return data;
    },
    [persistSession]
  );

  const updateDeliveryProfile = useCallback(
    async (payload) => {
      const updatedUser = await authService.updateDeliveryProfile(payload);
      if (updatedUser) {
        persistSession(null, updatedUser);
      }
      return updatedUser;
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(STORAGE_TOKEN_KEY) || localStorage.getItem(CANONICAL_TOKEN_KEY)) {
        await authService.logout();
      }
    } catch {
      // Limpia sesión local incluso si el token expiró
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(() => {
    const role = user?.role || null;
    return {
      user,
      token,
      loading,
      isAuthenticated: Boolean(token && user),
      isBuyer: role === 'comprador',
      isWorkshop: role === 'colaborador',
      isAdmin: role === 'admin',
      isAuditor: role === 'auditor',
      login,
      loginWithGoogle,
      requestPhoneOtp,
      verifyPhoneOtp,
      updateDeliveryProfile,
      registerBuyer,
      registerWorkshop,
      logout,
      refreshProfile,
      clearSession,
    };
  }, [
    user,
    token,
    loading,
    login,
    loginWithGoogle,
    requestPhoneOtp,
    verifyPhoneOtp,
    updateDeliveryProfile,
    registerBuyer,
    registerWorkshop,
    logout,
    refreshProfile,
    clearSession,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider.');
  }
  return ctx;
}
