import { apiClient } from './apiClient.js';
import { normalizeUser } from '../models/userModel.js';

export const authService = {
  async login(email, password) {
    const { data } = await apiClient.post('/auth/login', { email, password });
    const payload = data?.data || {};
    return {
      ...payload,
      user: normalizeUser(payload.user),
    };
  },

  async registerBuyer(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    const resPayload = data?.data || {};
    return {
      ...resPayload,
      user: normalizeUser(resPayload.user),
    };
  },

  async registerWorkshop(payload) {
    const { data } = await apiClient.post('/auth/register-workshop', payload);
    return data?.data || {};
  },

  async loginWithGoogle(payload) {
    const { data } = await apiClient.post('/auth/google', payload);
    const resPayload = data?.data || {};
    return {
      ...resPayload,
      user: normalizeUser(resPayload.user),
    };
  },

  async requestPhoneOtp(phone) {
    const { data } = await apiClient.post('/auth/phone/request-otp', { phone });
    return data?.data || {};
  },

  async verifyPhoneOtp(payload) {
    const { data } = await apiClient.post('/auth/phone/verify-otp', payload);
    const resPayload = data?.data || {};
    return {
      ...resPayload,
      user: normalizeUser(resPayload.user),
    };
  },

  async getCurrentProfile({ silent = false } = {}) {
    const { data } = await apiClient.get('/auth/me', {
      _silentAuthCheck: Boolean(silent),
    });
    return normalizeUser(data?.data || null);
  },

  async updateDeliveryProfile(payload) {
    const { data } = await apiClient.put('/auth/profile', payload);
    return normalizeUser(data?.data || null);
  },

  async uploadAvatar(file) {
    const formData = new FormData();
    formData.append('avatar', file);
    const { data } = await apiClient.patch('/users/me/avatar', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    const payload = data?.data || {};
    return {
      ...payload,
      avatar_url: payload.avatar_url || null,
      user: normalizeUser(payload.user),
    };
  },

  async changePassword(payload) {
    const { data } = await apiClient.put('/auth/change-password', payload);
    return data?.data || { changed: true };
  },

  async logout(requestConfig = {}) {
    const { headers = {}, timeout = 3000, ...restConfig } = requestConfig || {};
    const { data } = await apiClient.post('/auth/logout', null, {
      timeout,
      _silentAuthCheck: true,
      headers,
      ...restConfig,
    });
    return data?.data || { logged_out: true };
  },

  async requestPasswordReset(email) {
    const { data } = await apiClient.post('/auth/forgot-password', { email });
    return data?.data || {};
  },

  async confirmPasswordReset(payload) {
    const { data } = await apiClient.post('/auth/reset-password', payload);
    return data?.data || {};
  },
};

export default authService;
