import { apiClient } from './apiClient.js';
import {
  normalizeCompatibleHardware,
  normalizeGarageEntry,
  normalizeMotorcycle,
  normalizeOemPart,
} from '../models/index.js';

export const catalogService = {
  async listParts(params = {}) {
    const { data } = await apiClient.get('/catalog/parts', { params });
    const payload = data?.data || {};
    const items = Array.isArray(payload.items)
      ? payload.items.map(normalizeOemPart).filter(Boolean)
      : [];
    return {
      ...payload,
      items,
      total: Number(payload.total ?? items.length),
    };
  },

  async getPartDetail(partId) {
    const { data } = await apiClient.get(`/catalog/parts/${partId}`);
    const payload = data?.data || null;
    if (!payload) return null;
    return {
      ...payload,
      part: normalizeOemPart(payload.part),
    };
  },

  async listKits(params = {}) {
    const { data } = await apiClient.get('/catalog/kits', { params });
    return Array.isArray(data?.data) ? data.data : [];
  },

  async listVehicles(params = { limit: 100 }) {
    const { data } = await apiClient.get('/catalog/vehicles', { params });
    const payload = data?.data || {};
    const items = Array.isArray(payload.items)
      ? payload.items.map(normalizeMotorcycle).filter(Boolean)
      : [];
    return { ...payload, items };
  },

  async searchNhtsaModels(make, year) {
    const { data } = await apiClient.get('/integrations/vehicles/models', {
      params: { make, year: Number(year) },
    });
    return data?.data || { models: [] };
  },

  async decodeNhtsaVin(vin) {
    const { data } = await apiClient.get(`/integrations/vehicles/vin/${encodeURIComponent(vin)}`);
    return data?.data || {};
  },

  async listGarage() {
    const { data } = await apiClient.get('/catalog/garage');
    const items = Array.isArray(data?.data) ? data.data : [];
    return items.map(normalizeGarageEntry).filter(Boolean);
  },

  async addGarageVehicle(payload) {
    const { data } = await apiClient.post('/catalog/garage', payload);
    return normalizeGarageEntry(data?.data);
  },

  async removeGarageVehicle(entryId) {
    const { data } = await apiClient.delete(`/catalog/garage/${entryId}`);
    return data?.data || { deleted: true };
  },

  async listWishlist() {
    const { data } = await apiClient.get('/wishlist');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async addToWishlist(oemPartId, { notifyLocalStock = true } = {}) {
    const { data } = await apiClient.post('/wishlist', {
      oem_part_id: Number(oemPartId),
      notify_local_stock: notifyLocalStock,
    });
    return data?.data;
  },

  async listCompatibleHardware(params = {}) {
    const { data } = await apiClient.get('/hardware/compatible', { params });
    const items = Array.isArray(data?.data) ? data.data : [];
    return items.map(normalizeCompatibleHardware).filter(Boolean);
  },

  async runCompatibilityCheck({ motorcycle_id, part_id }) {
    const { data } = await apiClient.post('/ai/agents/2/execute', {
      motorcycle_id,
      part_id,
    });
    return data?.data || null;
  },
};

export default catalogService;
