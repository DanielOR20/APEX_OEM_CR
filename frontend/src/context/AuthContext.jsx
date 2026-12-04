import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  httpClient,
  STORAGE_TOKEN_KEY,
  STORAGE_USER_KEY,
} from '../api/httpClient.js';

const AuthContext = createContext(null);

export function getDashboardPathForRole(role) {
  switch (role) {
    case 'comprador':
      return '/comprador';
    case 'colaborador':
      return '/taller';
    case 'admin':
      return '/admin';
    case 'auditor':
      return '/auditor';
    default:
      return '/';
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_TOKEN_KEY));
  const [user, setUser] = useState(() => readStoredUser());
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(STORAGE_TOKEN_KEY)));

  const persistSession = useCallback((nextToken, nextUser) => {
    if (nextToken) {
      localStorage.setItem(STORAGE_TOKEN_KEY, nextToken);
      setToken(nextToken);
    }
    if (nextUser) {
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
    }
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const activeToken = localStorage.getItem(STORAGE_TOKEN_KEY);
    if (!activeToken) {
      setLoading(false);
      return null;
    }

    try {
      const response = await httpClient.get('/auth/me');
      const profile = response.data?.data || null;
      if (profile) {
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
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
      const response = await httpClient.post('/auth/login', { email, password });
      const { token: nextToken, user: nextUser } = response.data.data;
      persistSession(nextToken, nextUser);
      return response.data.data;
    },
    [persistSession]
  );

  const registerBuyer = useCallback(
    async (payload) => {
      const response = await httpClient.post('/auth/register', payload);
      const { token: nextToken, user: nextUser } = response.data.data;
      persistSession(nextToken, nextUser);
      return response.data.data;
    },
    [persistSession]
  );

  const registerWorkshop = useCallback(async (payload) => {
    const response = await httpClient.post('/auth/register-workshop', payload);
    return response.data.data;
  }, []);

  const loginWithGoogle = useCallback(
    async (payload) => {
      const response = await httpClient.post('/auth/google', payload);
      const { token: nextToken, user: nextUser } = response.data.data;
      persistSession(nextToken, nextUser);
      return response.data.data;
    },
    [persistSession]
  );

  const requestPhoneOtp = useCallback(async (phone) => {
    const response = await httpClient.post('/auth/phone/request-otp', { phone });
    return response.data.data;
  }, []);

  const verifyPhoneOtp = useCallback(
    async (payload) => {
      const response = await httpClient.post('/auth/phone/verify-otp', payload);
      const { token: nextToken, user: nextUser } = response.data.data;
      persistSession(nextToken, nextUser);
      return response.data.data;
    },
    [persistSession]
  );

  const updateDeliveryProfile = useCallback(
    async (payload) => {
      const response = await httpClient.put('/auth/profile', payload);
      const updatedUser = response.data?.data;
      if (updatedUser) {
        persistSession(null, updatedUser);
      }
      return updatedUser;
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(STORAGE_TOKEN_KEY)) {
        await httpClient.post('/auth/logout');
      }
    } catch {
      // Si el token ya expiró o falló la red, limpiar sesión local igualmente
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
