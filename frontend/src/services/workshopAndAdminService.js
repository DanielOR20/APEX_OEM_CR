import { apiClient } from './apiClient.js';

export const workshopAndAdminService = {
  // --- Taller Colaborador ---
  async getWorkshopDashboard() {
    const { data } = await apiClient.get('/workshop/dashboard');
    return data?.data || null;
  },

  async searchOemCatalogParts(params = {}) {
    const queryParams = { limit: 25, page: 1, ...params };
    const { data } = await apiClient.get('/catalog/parts', { params: queryParams });
    const payload = data?.data || {};
    return {
      items: Array.isArray(payload.items) ? payload.items : [],
      total: Number(payload.total || 0),
      page: Number(payload.page || 1),
      limit: Number(payload.limit || queryParams.limit),
    };
  },

  async publishWorkshopOffer(payload) {
    const { data } = await apiClient.post('/workshop/offers', payload);
    return data?.data || null;
  },

  async updateWorkshopOffer(offerId, payload) {
    const { data } = await apiClient.patch(`/workshop/offers/${offerId}`, payload);
    return data?.data || null;
  },

  async uploadEvidenceFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post('/uploads/evidence', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data?.data || null;
  },

  async runWorkshopPrecheck(payload) {
    const { data } = await apiClient.post('/ai/agents/7/execute', payload);
    return data?.data || null;
  },

  async validateLoyaltyVoucher({ voucher_code, notes }) {
    const { data } = await apiClient.post('/workshop/loyalty/validate-voucher', {
      voucher_code: String(voucher_code || '').trim().toUpperCase(),
      ...(notes?.trim() ? { notes: notes.trim() } : {}),
    });
    return data?.data || null;
  },

  async listWorkshopQuotes() {
    const { data } = await apiClient.get('/workshop/quotes');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async submitWorkshopQuote({ request_id, ...payload }) {
    const { data } = await apiClient.post('/workshop/quotes', {
      request_id: Number(request_id),
      ...payload,
    });
    return data?.data || null;
  },

  async listWorkshopOrders() {
    const { data } = await apiClient.get('/workshop/orders');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async addOrderTrackingMilestone(orderId, payload) {
    const { data } = await apiClient.post(`/orders/${orderId}/tracking`, payload);
    return data?.data || null;
  },

  async getOrderReceipt(orderId) {
    const { data } = await apiClient.get(`/orders/${orderId}/receipt`);
    return data?.data || null;
  },

  // --- Administración ---
  async getAdminOverview() {
    const { data } = await apiClient.get('/admin/overview');
    return data?.data || null;
  },

  async listPendingWorkshops() {
    const { data } = await apiClient.get('/admin/workshops/pending');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async reviewWorkshop(workshopId, payload) {
    const { data } = await apiClient.patch(`/admin/workshops/${workshopId}/review`, payload);
    return data?.data || null;
  },

  async listPendingOffers() {
    const { data } = await apiClient.get('/admin/inventory/pending');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async moderateOffer(offerId, payload) {
    const { data } = await apiClient.patch(`/admin/offers/${offerId}/moderate`, payload);
    return data?.data || null;
  },

  async runModerationPrecheck() {
    const { data } = await apiClient.post('/ai/agents/13/execute', {});
    return data?.data || null;
  },

  async executeGovernanceCheck(checkNumber) {
    const { data } = await apiClient.post(`/ai/agents/${checkNumber}/execute`, {});
    return data?.data || null;
  },

  async verifyHaciendaTaxpayer(legalId) {
    const cleanId = encodeURIComponent(String(legalId || '').trim());
    const { data } = await apiClient.get(`/integrations/hacienda/${cleanId}`);
    return data?.data || null;
  },

  async listUsers() {
    const { data } = await apiClient.get('/admin/users');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async updateUserRoleStatus(userId, payload) {
    const { data } = await apiClient.patch(`/admin/users/${userId}/role-status`, payload);
    return data?.data || null;
  },

  async updateUserTrust(userId, is_trusted_customer, trust_note) {
    const { data } = await apiClient.patch(`/admin/users/${userId}/trust`, {
      is_trusted_customer: Boolean(is_trusted_customer),
      ...(trust_note?.trim() ? { trust_note: trust_note.trim() } : {}),
    });
    return data?.data || null;
  },

  async listPolicies() {
    const { data } = await apiClient.get('/privacy/policies');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async publishPolicy(payload) {
    const { data } = await apiClient.post('/admin/policies', payload);
    return data?.data || null;
  },

  async listDeletionRequests() {
    const { data } = await apiClient.get('/privacy/deletion-requests');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async listAllOrders() {
    const { data } = await apiClient.get('/admin/orders');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async listAllClaims() {
    const { data } = await apiClient.get('/admin/claims');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async resolveClaim(claimId, payload) {
    const { data } = await apiClient.patch(`/admin/claims/${claimId}/resolve`, payload);
    return data?.data || null;
  },

  async listAgreementsAndSettlements() {
    const { data } = await apiClient.get('/admin/agreements');
    return (
      data?.data || {
        workshops: [],
        vouchers: [],
        summary: { active_agreements: 0, pending_settlements_count: 0, settled_total_crc: 0 },
      }
    );
  },

  async updateWorkshopAgreement(workshopId, payload) {
    const { data } = await apiClient.patch(`/admin/workshops/${workshopId}/agreement`, payload);
    return data?.data || null;
  },

  async settleLoyaltyVoucher(voucherId, payload) {
    const { data } = await apiClient.patch(`/admin/loyalty/vouchers/${voucherId}/settle`, payload);
    return data?.data || null;
  },

  async getCuratedCatalogImages() {
    const { data } = await apiClient.get('/admin/catalog/curated-images');
    return data?.data || { categories: {}, allImages: [] };
  },

  async updateCatalogPartImage(partId, imageUrl) {
    const { data } = await apiClient.patch(`/admin/catalog/parts/${partId}/image`, {
      image_url: imageUrl,
    });
    return data?.data || null;
  },

  async updatePartCustomImage(partId, { imageUrl = '', file = null } = {}) {
    if (file instanceof File) {
      const formData = new FormData();
      formData.append('image', file);
      const { data } = await apiClient.patch(`/admin/parts/${partId}/image`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data?.data || null;
    }

    const { data } = await apiClient.patch(`/admin/parts/${partId}/image`, {
      image_url: String(imageUrl || '').trim(),
    });
    return data?.data || null;
  },

  // --- Auditoría Solo Lectura ---
  async getAuditLogs(params = {}) {
    const { data } = await apiClient.get('/audit/logs', { params });
    const payload = data?.data || {};
    return {
      items: Array.isArray(payload.items) ? payload.items : [],
      total: Number(payload.total || 0),
      page: Number(payload.page || 1),
    };
  },

  async getSystemIntegritySnapshot(params = {}) {
    const { data } = await apiClient.get('/audit/integrity', { params });
    return data?.data || null;
  },

  async exportAuditCsvBlob(params = {}) {
    const response = await apiClient.get('/audit/export/csv', {
      params,
      responseType: 'blob',
    });
    return response.data;
  },

  async getPartsTraceabilityReport(params = {}) {
    const { data } = await apiClient.get('/audit/parts-traceability', { params });
    return data?.data || null;
  },

  async exportPartsTraceabilityCsvBlob(params = {}) {
    const response = await apiClient.get('/audit/parts-traceability/export/csv', {
      params,
      responseType: 'blob',
    });
    return response.data;
  },

  async getBccrCurrent() {
    const { data } = await apiClient.get('/integrations/bccr/current');
    return data?.data || null;
  },

  async getBccrHistory() {
    const { data } = await apiClient.get('/integrations/bccr/history');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async getIntegrationLogs(limit = 40) {
    const { data } = await apiClient.get('/integrations/logs', { params: { limit } });
    return Array.isArray(data?.data) ? data.data : [];
  },

  async getAiExecutionLogs(limit = 60) {
    const { data } = await apiClient.get('/ai/logs', { params: { limit } });
    return Array.isArray(data?.data) ? data.data : [];
  },

  async getAiMetrics(params = {}) {
    const { data } = await apiClient.get('/ai/metrics', { params });
    return data?.data || null;
  },
};

export default workshopAndAdminService;
