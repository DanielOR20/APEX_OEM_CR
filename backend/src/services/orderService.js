import { orderAndLogisticsService } from './orderAndLogisticsService.js';
import { paymentGatewayService } from './paymentGatewayService.js';

/**
 * Servicio unificado de órdenes y transacciones atómicas de checkout.
 * Orquesta pagos multi-método (Tarjeta, PayPal, Contra Entrega), descuento atómico de stock,
 * creación de Order / OrderItem / PaymentTransaction / OrderTrackingEvent, recibos Gmail
 * y confirmación de entrega con progreso Cliente de Confianza y Lealtad 4=1.
 */
export function createOrderService({
  logisticsSvc = orderAndLogisticsService,
  paymentSvc = paymentGatewayService,
} = {}) {
  return {
    createPartRequest: (...args) => logisticsSvc.createPartRequest(...args),
    createOrder: (...args) => logisticsSvc.createOrder(...args),
    getBuyerOrders: (...args) => logisticsSvc.getBuyerOrders(...args),
    getBuyerDashboard: (...args) => logisticsSvc.getBuyerDashboard(...args),
    getBuyerPartRequests: (...args) => logisticsSvc.getBuyerPartRequests(...args),
    getBuyerClaims: (...args) => logisticsSvc.getBuyerClaims(...args),
    acceptWorkshopQuote: (...args) => logisticsSvc.acceptWorkshopQuote(...args),
    getOrderTracking: (...args) => logisticsSvc.getOrderTracking(...args),
    addTrackingMilestone: (...args) => logisticsSvc.addTrackingMilestone(...args),
    confirmOrderDelivery: (...args) => logisticsSvc.confirmOrderDelivery(...args),
    getOrderReceipt: (...args) => logisticsSvc.getOrderReceipt(...args),
    createWarrantyClaim: (...args) => logisticsSvc.createWarrantyClaim(...args),
    resolveWarrantyClaim: (...args) => logisticsSvc.resolveWarrantyClaim(...args),

    listAvailablePaymentMethods: (...args) => paymentSvc.listAvailableMethods(...args),
    processPayment: (...args) => paymentSvc.processPayment(...args),
    chargeCardOrder: (buyerId, payload = {}) =>
      paymentSvc.processPayment(buyerId, { ...payload, payment_method: 'card' }),
    createPaypalOrder: (...args) => paymentSvc.createPaypalOrder(...args),
    capturePaypalOrder: (...args) => paymentSvc.capturePaypalOrder(...args),
    listMyTransactions: (...args) => paymentSvc.listMyTransactions(...args),
  };
}

export const orderService = createOrderService();
export const createOrder = (...args) => orderService.createOrder(...args);
export const confirmOrderDelivery = (...args) => orderService.confirmOrderDelivery(...args);
export const getOrderTracking = (...args) => orderService.getOrderTracking(...args);
export const addTrackingMilestone = (...args) => orderService.addTrackingMilestone(...args);
export const getOrderReceipt = (...args) => orderService.getOrderReceipt(...args);
export const processPayment = (...args) => orderService.processPayment(...args);
export const chargeCardOrder = (...args) => orderService.chargeCardOrder(...args);
export const createPaypalOrder = (...args) => orderService.createPaypalOrder(...args);
export const capturePaypalOrder = (...args) => orderService.capturePaypalOrder(...args);

export default orderService;
