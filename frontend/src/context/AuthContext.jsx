import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  STORAGE_USER_KEY,
  CANONICAL_USER_KEY,
  setInMemoryAuthToken,
  getInMemoryAuthToken,
  clearInMemoryAuthToken,
} from '../services/apiClient.js';
import { authService } from '../services/authService.js';
import { syncSessionStorageAliases } from '../migrations/storageMigrationRunner.js';
import { getDashboardRouteByRole, normalizeUser } from '../models/userModel.js';

const AuthContext = createContext(null);

export function getDashboardPathForRole(role) {
  return getDashboardRouteByRole(role);
}

const ALL_AUTH_STORAGE_KEYS = Array.from(
  new Set([
    STORAGE_USER_KEY,
    CANONICAL_USER_KEY,
    'apex_user',
    'apex_oem_cr_user',
    'apex_token',
    'apex_oem_cr_token',
    'user',
    'auth_user',
    'access_token',
  ])
);

function readStoredUser() {
  try {
    const raw =
      localStorage.getItem(STORAGE_USER_KEY) ||
      localStorage.getItem(CANONICAL_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || (!parsed.id && !parsed.email)) {
      return null;
    }
    return normalizeUser(parsed);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getInMemoryAuthToken());
  const [user, setUser] = useState(() => readStoredUser());
  const [loading, setLoading] = useState(true);
  const sessionEpochRef = useRef(0);

  const persistSession = useCallback((nextToken, nextUser) => {
    sessionEpochRef.current += 1;
    const cleanUser = nextUser ? normalizeUser(nextUser) : null;
    syncSessionStorageAliases(undefined, cleanUser || undefined);
    if (nextToken) {
      const storedMemToken = setInMemoryAuthToken(nextToken);
      setToken(storedMemToken);
    }
    if (cleanUser) {
      setUser(cleanUser);
    }
  }, []);

  const clearSession = useCallback(() => {
    sessionEpochRef.current += 1;
    clearInMemoryAuthToken();
    syncSessionStorageAliases(null, null);
    for (const store of [globalThis?.localStorage, globalThis?.sessionStorage]) {
      if (!store) continue;
      for (const key of ALL_AUTH_STORAGE_KEYS) {
        try {
          store.removeItem(key);
        } catch {
          // Ignora bloqueos de almacenamiento del navegador
        }
      }
    }
    setToken(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('apex:assistant-close'));
      window.dispatchEvent(new CustomEvent('apex:auth-logout'));
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const epochAtStart = sessionEpochRef.current;
    try {
      const profile = await authService.getCurrentProfile({ silent: true });
      if (epochAtStart !== sessionEpochRef.current) {
        return null;
      }
      if (profile) {
        syncSessionStorageAliases(undefined, profile);
        setUser(profile);
        return profile;
      }
      clearSession();
      return null;
    } catch {
      if (epochAtStart === sessionEpochRef.current) {
        clearSession();
      }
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

  const logout = useCallback(() => {
    const tokenSnapshot = getInMemoryAuthToken();
    const hadSession = Boolean(user || tokenSnapshot);

    // 1. Limpieza síncrona instantánea (0 ms) sin esperar la respuesta del backend
    clearSession();
    setLoading(false);

    // 2. Invalidación silenciosa en segundo plano (timeout 3000 ms, fire-and-forget)
    if (hadSession) {
      const headers = tokenSnapshot ? { Authorization: `Bearer ${tokenSnapshot}` } : undefined;
      Promise.resolve(authService.logout({timeout: 3000, headers})).catch(() => {});
    }
  }, [user, clearSession]);

  const value = useMemo(() => {
    const role = user?.role || null;
    return {
      user,
      token,
      loading,
      isAuthenticated: Boolean(user),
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
