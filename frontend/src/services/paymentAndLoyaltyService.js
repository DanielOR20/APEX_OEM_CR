import { apiClient } from './apiClient.js';

export const paymentAndLoyaltyService = {
  async calculatePricing(payload) {
    const { data } = await apiClient.post('/integrations/pricing/calculate', payload);
    return data?.data || null;
  },

  async listPaymentMethods() {
    const { data } = await apiClient.get('/payments/methods');
    return data?.data || null;
  },

  async processPayment(payload) {
    const { data } = await apiClient.post('/payments/process', payload);
    return data?.data || null;
  },

  async chargeCard(payload) {
    const { data } = await apiClient.post('/payments/card/charge', payload);
    return data?.data || null;
  },

  async createPaypalOrder(payload) {
    const { data } = await apiClient.post('/payments/paypal/create-order', payload);
    return data?.data || null;
  },

  async capturePaypalOrder(payload) {
    const { data } = await apiClient.post('/payments/paypal/capture-order', payload);
    return data?.data || null;
  },

  async listMyTransactions() {
    const { data } = await apiClient.get('/payments/my-transactions');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async listMyOrders() {
    const { data } = await apiClient.get('/orders/my-orders');
    return Array.isArray(data?.data) ? data.data : [];
  },

  async getBuyerDashboard() {
    const { data } = await apiClient.get('/orders/my-dashboard');
    return data?.data || null;
  },

  async getOrderTracking(orderId) {
    const { data } = await apiClient.get(`/orders/${orderId}/tracking`);
    return data?.data || null;
  },

  async confirmOrderDelivery(orderId) {
    const { data } = await apiClient.post(`/orders/${orderId}/confirm-delivery`);
    return data?.data || null;
  },

  async getOrderReceipt(orderId) {
    const { data } = await apiClient.get(`/orders/${orderId}/receipt`);
    return data?.data || null;
  },

  async getMyLoyaltyStatus() {
    const { data } = await apiClient.get('/loyalty/my-status');
    return data?.data || null;
  },

  async redeemLoyaltyVoucher(payload) {
    const { data } = await apiClient.post('/loyalty/redeem-voucher', payload);
    return data?.data || null;
  },

  async confirmOrderKitService(payload) {
    const { data } = await apiClient.post('/loyalty/confirm-kit-service', payload);
    return data?.data || null;
  },

  async validateWorkshopVoucher(payload) {
    const { data } = await apiClient.post('/workshop/loyalty/validate-voucher', payload);
    return data?.data || null;
  },

  async listPublicAgreements() {
    const { data } = await apiClient.get('/loyalty/agreements');
    return Array.isArray(data?.data) ? data.data : [];
  },
};

export default paymentAndLoyaltyService;
