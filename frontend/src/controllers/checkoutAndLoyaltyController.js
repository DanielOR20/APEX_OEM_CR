import { useCallback } from 'react';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { hasCompleteCostaRicaDeliveryProfile } from '../models/userModel.js';
import { catalogService } from '../services/catalogService.js';
import { integrationService } from '../services/integrationService.js';
import { paymentAndLoyaltyService } from '../services/paymentAndLoyaltyService.js';

export function cleanCardDigits(value = '') {
  return String(value || '').replace(/\D/g, '');
}

export function isValidLuhnCard(rawNumber = '') {
  const digits = cleanCardDigits(rawNumber);
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(rawNumber = '') {
  const digits = cleanCardDigits(rawNumber);
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|222[1-9]|2[3-6]|27[0-1]|2720)/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Tarjeta';
}

export function formatCardNumberSpacing(rawNumber = '') {
  const digits = cleanCardDigits(rawNumber).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function validateCardExpiryDate(expiry = '') {
  const match = String(expiry || '').trim().match(/^(\d{2})\/(\d{2}|\d{4})$/);
  if (!match) return { valid: false, message: 'Formato MM/AA requerido.' };
  const month = Number(match[1]);
  const rawYear = Number(match[2]);
  const fullYear = rawYear < 100 ? 2000 + rawYear : rawYear;
  if (month < 1 || month > 12) return { valid: false, message: 'Mes de vencimiento inválido.' };

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  if (fullYear < currentYear || (fullYear === currentYear && month < currentMonth)) {
    return { valid: false, message: 'La tarjeta ingresada está vencida.' };
  }
  return { valid: true, month, year: fullYear };
}

export const checkoutAndLoyaltyController = {
  extractError(error) {
    return extractApiError(error);
  },

  canProceedToCheckout(user) {
    return hasCompleteCostaRicaDeliveryProfile(user);
  },

  async refreshPaymentMethods() {
    return paymentAndLoyaltyService.listPaymentMethods();
  },

  async loadCheckoutBootstrap() {
    const [partsRes, methodsRes] = await Promise.allSettled([
      catalogService.listParts({ limit: 40 }),
      paymentAndLoyaltyService.listPaymentMethods(),
    ]);

    return {
      parts: partsRes.status === 'fulfilled' ? partsRes.value?.items || [] : [],
      methodsInfo: methodsRes.status === 'fulfilled' ? methodsRes.value : null,
    };
  },

  async calculatePricingSummary(payload) {
    return paymentAndLoyaltyService.calculatePricing(payload);
  },

  async createPaypalCheckoutOrder(payload) {
    return paymentAndLoyaltyService.createPaypalOrder(payload);
  },

  async processPaymentOrder(payload) {
    return paymentAndLoyaltyService.processPayment(payload);
  },

  async capturePaypalCheckoutOrder(paypalOrderId) {
    return paymentAndLoyaltyService.capturePaypalOrder({
      paypal_order_id: paypalOrderId,
    });
  },

  async getOrderOfficialReceipt(orderId) {
    return paymentAndLoyaltyService.getOrderReceipt(orderId);
  },

  async loadBuyerDashboardOverview() {
    const [garageRes, ordersRes, wishlistRes, loyaltyRes] = await Promise.allSettled([
      catalogService.listGarage(),
      paymentAndLoyaltyService.listMyOrders(),
      catalogService.listWishlist(),
      paymentAndLoyaltyService.getMyLoyaltyStatus(),
    ]);

    return {
      garage: garageRes.status === 'fulfilled' ? garageRes.value || [] : [],
      orders: ordersRes.status === 'fulfilled' ? ordersRes.value || [] : [],
      wishlist: wishlistRes.status === 'fulfilled' ? wishlistRes.value || [] : [],
      loyaltyStatus: loyaltyRes.status === 'fulfilled' ? loyaltyRes.value : null,
    };
  },

  async redeemFreeMaintenanceVoucher(workshopId) {
    return paymentAndLoyaltyService.redeemLoyaltyVoucher({
      workshop_id: Number(workshopId),
    });
  },

  async askNormativeComplianceAssistant(question) {
    return integrationService.consultAgent(8, {
      question: String(question || '').trim(),
    });
  },
};

export function useCheckoutAndLoyaltyController() {
  const refreshPaymentMethods = useCallback(
    checkoutAndLoyaltyController.refreshPaymentMethods,
    []
  );
  const loadCheckoutBootstrap = useCallback(
    checkoutAndLoyaltyController.loadCheckoutBootstrap,
    []
  );
  const calculatePricingSummary = useCallback(
    checkoutAndLoyaltyController.calculatePricingSummary,
    []
  );
  const createPaypalCheckoutOrder = useCallback(
    checkoutAndLoyaltyController.createPaypalCheckoutOrder,
    []
  );
  const processPaymentOrder = useCallback(checkoutAndLoyaltyController.processPaymentOrder, []);
  const capturePaypalCheckoutOrder = useCallback(
    checkoutAndLoyaltyController.capturePaypalCheckoutOrder,
    []
  );
  const getOrderOfficialReceipt = useCallback(
    checkoutAndLoyaltyController.getOrderOfficialReceipt,
    []
  );
  const loadBuyerDashboardOverview = useCallback(
    checkoutAndLoyaltyController.loadBuyerDashboardOverview,
    []
  );
  const redeemFreeMaintenanceVoucher = useCallback(
    checkoutAndLoyaltyController.redeemFreeMaintenanceVoucher,
    []
  );
  const askNormativeComplianceAssistant = useCallback(
    checkoutAndLoyaltyController.askNormativeComplianceAssistant,
    []
  );

  return {
    ...checkoutAndLoyaltyController,
    refreshPaymentMethods,
    loadCheckoutBootstrap,
    calculatePricingSummary,
    createPaypalCheckoutOrder,
    processPaymentOrder,
    capturePaypalCheckoutOrder,
    getOrderOfficialReceipt,
    loadBuyerDashboardOverview,
    redeemFreeMaintenanceVoucher,
    askNormativeComplianceAssistant,
    cleanCardDigits,
    isValidLuhnCard,
    detectCardBrand,
    formatCardNumberSpacing,
    validateCardExpiryDate,
  };
}

export default checkoutAndLoyaltyController;
