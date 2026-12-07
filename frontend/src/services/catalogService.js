import { apiClient } from './apiClient.js';
import {
  normalizeCompatibleHardware,
  normalizeGarageEntry,
  normalizeMotorcycle,
  normalizeOemPart,
} from '../models/index.js';

export const catalogService = {
  async listParts(params = {}) {
    const queryParams = { limit: 9, ...params };
    const { data } = await apiClient.get('/catalog/parts', { params: queryParams });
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

  async listVehicles(params = { limit: 500 }) {
    const queryParams = { limit: 500, ...params };
    const { data } = await apiClient.get('/catalog/vehicles', { params: queryParams });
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
    let body = payload;
    if (
      payload &&
      !(typeof FormData !== 'undefined' && payload instanceof FormData) &&
      payload.photoFile instanceof File
    ) {
      const fd = new FormData();
      Object.entries(payload).forEach(([k, v]) => {
        if (k === 'photoFile' || v === undefined || v === null || v === '') return;
        fd.append(k, String(v));
      });
      fd.append('photo', payload.photoFile);
      body = fd;
    }
    const { data } = await apiClient.post('/catalog/garage', body);
    return normalizeGarageEntry(data?.data);
  },

  async updateGarageVehiclePhoto(entryId, photoFile) {
    const fd = new FormData();
    fd.append('photo', photoFile);
    const { data } = await apiClient.patch(`/catalog/garage/${entryId}/photo`, fd);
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

  async identifyPartByImage({ imageFile, motorcycleId, brand, model, description } = {}) {
    const formData = new FormData();
    if (imageFile) {
      formData.append('image', imageFile);
    }
    if (motorcycleId) {
      formData.append('motorcycle_id', String(motorcycleId));
    }
    if (brand) {
      formData.append('brand', String(brand).trim());
    }
    if (model) {
      formData.append('model', String(model).trim());
    }
    if (description) {
      formData.append('description', String(description).trim());
    }

    const { data } = await apiClient.post('/catalog/identify-by-image', formData);
    const payload = data?.data || null;
    if (!payload) return null;

    const mapIdentified = (entry) => {
      if (!entry) return null;
      const normalized = normalizeOemPart(entry);
      return {
        ...normalized,
        ...entry,
        offers_count: Number(entry.offers_count ?? normalized?.approved_offers_count ?? 0),
      };
    };

    return {
      ...payload,
      identified_part: mapIdentified(payload.identified_part),
      alternatives: Array.isArray(payload.alternatives)
        ? payload.alternatives.map(mapIdentified).filter(Boolean)
        : [],
    };
  },

  async federatedSearch({ q = '', bike = '', only_mx_enduro = true } = {}) {
    const { data } = await apiClient.get('/catalog/federated-search', {
      params: { q, bike, only_mx_enduro },
    });
    const payload = data?.data || {};
    return {
      query: payload.query || q,
      bike: payload.bike || bike,
      only_mx_enduro: payload.only_mx_enduro !== false,
      strict_domain_label:
        payload.strict_domain_label || 'Filtro Estricto: Solo Motocross y Enduro',
      items: Array.isArray(payload.items) ? payload.items : [],
      sources_status: Array.isArray(payload.sources_status) ? payload.sources_status : [],
      filter_stats: payload.filter_stats || {
        total_raw: 0,
        accepted_mx_enduro: 0,
        rejected_off_domain: 0,
      },
      generated_at: payload.generated_at || null,
    };
  },
};

export default catalogService;
