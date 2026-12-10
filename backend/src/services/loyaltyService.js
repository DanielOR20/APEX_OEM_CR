import crypto from 'node:crypto';
import { Op } from 'sequelize';
import { sequelize } from '../config/database.js';
import { env } from '../config/env.js';
import {
  AuditLog,
  LoyaltyAccount,
  LoyaltyServiceLog,
  Order,
  PaymentTransaction,
  User,
  Workshop,
} from '../models/index.js';
import {
  ORDER_STATUSES,
  USER_ROLES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  gmailClient,
  renderLoyaltyVoucherHtml,
} from '../integrations/gmailClient.js';

export const VOUCHER_THRESHOLD_OIL_CHANGES = env.payments.voucherThreshold || 4;
export const TRUSTED_MIN_ORDERS = env.payments.trustedMinOrders || 3;
export const TRUSTED_MIN_USD = env.payments.trustedMinUsd || 250;
export const COD_MAX_LIMIT_USD = env.payments.codMaxLimitUsd || 500;

export function hasCompleteDeliveryAddress(user) {
  return Boolean(
    user?.province?.trim() &&
      user?.canton?.trim() &&
      user?.district?.trim() &&
      user?.exact_address?.trim()
  );
}

/**
 * Calcula cupones de mantenimiento gratis EXCLUSIVAMENTE en el servidor (4 = 1 gratis).
 * Nunca acepta contadores o flags enviados por el cliente.
 */
export function computeServerLoyaltyMetrics({
  oilChangeCount = 0,
  redeemedVouchers = 0,
  threshold = VOUCHER_THRESHOLD_OIL_CHANGES,
} = {}) {
  const safeThreshold = Math.max(1, Number.parseInt(String(threshold), 10) || 4);
  const safeOil = Math.max(0, Number.parseInt(String(oilChangeCount), 10) || 0);
  const safeRedeemed = Math.max(0, Number.parseInt(String(redeemedVouchers), 10) || 0);
  const earnedTotal = Math.floor(safeOil / safeThreshold);
  const available = Math.max(0, earnedTotal - safeRedeemed);
  const cycleRemainder = safeOil % safeThreshold;
  const stampsCompletedInCycle =
    available > 0 && cycleRemainder === 0 && safeOil > 0 ? safeThreshold : cycleRemainder;
  const remainingForNext = safeOil === 0 ? safeThreshold : safeThreshold - cycleRemainder || safeThreshold;

  return {
    threshold: safeThreshold,
    oil_change_count: safeOil,
    earned_vouchers_total: earnedTotal,
    free_vouchers_redeemed: safeRedeemed,
    free_vouchers_available: available,
    stamps_completed_in_cycle: stampsCompletedInCycle,
    stamps_remaining_for_next:
      cycleRemainder === 0 && available > 0 ? 0 : safeThreshold - cycleRemainder,
    remaining_for_next_voucher: remainingForNext,
  };
}

export function createLoyaltyService({
  accountModel = LoyaltyAccount,
  logModel = LoyaltyServiceLog,
  workshopModel = Workshop,
  userModel = User,
  orderModel = Order,
  paymentModel = PaymentTransaction,
  auditModel = AuditLog,
  emailClient = gmailClient,
  runInTransaction = (cb) => sequelize.transaction(cb),
} = {}) {
  async function syncCustomerTrustStatus(
    buyerId,
    { transaction, orderDeliveredNow = false } = {}
  ) {
    if (!userModel || typeof userModel.findByPk !== 'function') {
      return null;
    }

    const user = await userModel.findByPk(buyerId, { transaction });
    if (!user) return null;

    const prevCompletedCount = Number(user.completed_orders_count || 0);
    let deliveredOrdersCount = orderDeliveredNow ? prevCompletedCount + 1 : prevCompletedCount;
    let verifiedSpendUsd = 0;

    if (orderModel && typeof orderModel.findAll === 'function') {
      const orders = await orderModel.findAll({
        where: { buyer_id: buyerId },
        transaction,
      });

      const delivered = orders.filter((o) => o.status === ORDER_STATUSES.ENTREGADA);
      deliveredOrdersCount = Math.max(delivered.length, deliveredOrdersCount);

      const paidOrDelivered = orders.filter(
        (o) =>
          o.status === ORDER_STATUSES.ENTREGADA ||
          o.payment_status === 'paid'
      );
      verifiedSpendUsd = paidOrDelivered.reduce(
        (acc, o) => acc + (Number(o.total_usd) || 0),
        0
      );
    }

    if (paymentModel && typeof paymentModel.findAll === 'function') {
      const paidTx = await paymentModel.findAll({
        where: { user_id: buyerId, status: 'paid' },
        transaction,
      });
      const paidTxSum = paidTx.reduce((acc, tx) => acc + (Number(tx.amount_usd) || 0), 0);
      verifiedSpendUsd = Math.max(verifiedSpendUsd, paidTxSum);
    }

    verifiedSpendUsd = Number(verifiedSpendUsd.toFixed(2));
    const phoneVerified = Boolean(user.phone_verified && user.phone);
    const addressComplete = hasCompleteDeliveryAddress(user);
    const volumeQualified =
      deliveredOrdersCount >= TRUSTED_MIN_ORDERS || verifiedSpendUsd >= TRUSTED_MIN_USD;
    const isTrusted = volumeQualified && phoneVerified && addressComplete;

    const wasTrusted = Boolean(user.is_trusted_customer);
    if (
      typeof user.update === 'function' &&
      (Number(user.completed_orders_count || 0) !== deliveredOrdersCount ||
        Boolean(user.is_trusted_customer) !== isTrusted)
    ) {
      await user.update(
        {
          completed_orders_count: deliveredOrdersCount,
          is_trusted_customer: isTrusted,
        },
        { transaction }
      );

      if (!wasTrusted && isTrusted && auditModel && typeof auditModel.create === 'function') {
        await auditModel.create(
          {
            actor_id: buyerId,
            actor_role: user.role || USER_ROLES.COMPRADOR,
            action: 'USER_TRUSTED_CUSTOMER_UNLOCKED',
            entity_type: 'User',
            entity_id: String(buyerId),
            details: {
              completed_orders_count: deliveredOrdersCount,
              verified_spend_usd: verifiedSpendUsd,
            },
          },
          { transaction }
        );
      }
    }

    const cappedOrders = Math.min(deliveredOrdersCount, TRUSTED_MIN_ORDERS);
    const ordersRemaining = Math.max(0, TRUSTED_MIN_ORDERS - deliveredOrdersCount);
    const spendRemainingUsd = Number(Math.max(0, TRUSTED_MIN_USD - verifiedSpendUsd).toFixed(2));

    let lockReason = null;
    if (!isTrusted) {
      if (!volumeQualified) {
        lockReason = `Te faltan ${ordersRemaining} ${
          ordersRemaining === 1 ? 'compra entregada' : 'compras entregadas'
        } (o $${spendRemainingUsd.toFixed(2)} USD acumulados) para desbloquear pago en efectivo.`;
      } else if (!phoneVerified || !addressComplete) {
        lockReason =
          'Verifica tu teléfono (+506) y dirección exacta de entrega para habilitar Pago en Efectivo al Recibir.';
      }
    }

    return {
      completed_orders_count: deliveredOrdersCount,
      min_orders_required: TRUSTED_MIN_ORDERS,
      orders_remaining: ordersRemaining,
      verified_spend_usd: verifiedSpendUsd,
      min_spend_usd: TRUSTED_MIN_USD,
      spend_remaining_usd: spendRemainingUsd,
      phone_verified: phoneVerified,
      address_complete: addressComplete,
      is_trusted_customer: isTrusted,
      cod_max_limit_usd: COD_MAX_LIMIT_USD,
      lock_reason: lockReason,
      label: isTrusted
        ? `${Math.max(deliveredOrdersCount, TRUSTED_MIN_ORDERS)}/${TRUSTED_MIN_ORDERS} compras — Nivel Desbloqueado`
        : `${cappedOrders}/${TRUSTED_MIN_ORDERS} compras verificadas`,
    };
  }

  async function resolvePartnerWorkshops() {
    if (!workshopModel || typeof workshopModel.findAll !== 'function') {
      return [];
    }
    return workshopModel.findAll({
      where: {
        approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
        agreement_status: 'active',
        participates_in_loyalty: true,
      },
      order: [['rating', 'DESC'], ['id', 'ASC']],
    });
  }

  async function aggregateBuyerAccounts(userId, { transaction } = {}) {
    const accounts = await accountModel.findAll({
      where: { user_id: userId },
      order: [['id', 'ASC']],
      transaction,
    });
    const oilCount = accounts.reduce((sum, a) => sum + Number(a.oil_change_count || 0), 0);
    const totalServices = accounts.reduce(
      (sum, a) => sum + Number(a.total_services_count || 0),
      0
    );
    const redeemed = accounts.reduce(
      (sum, a) => sum + Number(a.free_vouchers_redeemed || 0),
      0
    );
    const metrics = computeServerLoyaltyMetrics({
      oilChangeCount: oilCount,
      redeemedVouchers: redeemed,
    });
    return { accounts, metrics, totalServices };
  }

  return {
    syncCustomerTrustStatus,

    async getMyLoyaltyStatus(userId) {
      const [trustProgress, aggregate, partnerWorkshops, serviceLogs] = await Promise.all([
        syncCustomerTrustStatus(userId),
        aggregateBuyerAccounts(userId),
        resolvePartnerWorkshops(),
        logModel && typeof logModel.findAll === 'function'
          ? logModel.findAll({
              where: { user_id: userId },
              include: [
                {
                  model: workshopModel,
                  as: 'workshop',
                  attributes: ['id', 'business_name', 'province', 'canton', 'agreement_code'],
                },
              ],
              order: [['service_date', 'DESC'], ['id', 'DESC']],
              limit: 20,
            })
          : [],
      ]);

      const { metrics, totalServices } = aggregate;
      const activeVouchers = serviceLogs
        .filter((row) => row.voucher_code && ['issued', 'validated'].includes(row.voucher_status))
        .map((row) => ({
          id: row.id,
          voucher_code: row.voucher_code,
          voucher_status: row.voucher_status,
          workshop_id: row.workshop_id,
          workshop_name: row.workshop?.business_name || 'Taller en Convenio APEX',
          agreement_code: row.workshop?.agreement_code || null,
          qr_payload: `APEXCR:VOUCHER:${row.voucher_code}:W:${row.workshop_id || 0}`,
          issued_at: row.service_date,
        }));

      const stamps = Array.from({ length: metrics.threshold }, (_, idx) => {
        const position = idx + 1;
        return {
          stamp_number: position,
          filled: position <= metrics.stamps_completed_in_cycle,
        };
      });

      const cycleText =
        metrics.free_vouchers_available > 0
          ? `${metrics.threshold}/${metrics.threshold} — ¡Mantenimiento gratis disponible (${metrics.free_vouchers_available})!`
          : `${metrics.stamps_completed_in_cycle}/${metrics.threshold} hacia tu próximo mantenimiento gratis`;

      return {
        trust_progress: trustProgress,
        maintenance_progress: {
          ...metrics,
          total_services_count: totalServices,
          stamps,
          label: cycleText,
        },
        active_vouchers: activeVouchers,
        recent_logs: serviceLogs,
        partner_workshops: partnerWorkshops.map((w) => ({
          id: w.id,
          business_name: w.business_name,
          province: w.province,
          canton: w.canton,
          authorized_brands: w.authorized_brands,
          agreement_status: w.agreement_status,
          agreement_code: w.agreement_code,
          commission_rate:
            w.commission_rate !== null && w.commission_rate !== undefined ? Number(w.commission_rate) : 0,
          loyalty_reimbursement_crc:
            w.loyalty_reimbursement_crc !== null && w.loyalty_reimbursement_crc !== undefined
              ? Number(w.loyalty_reimbursement_crc)
              : 0,
          rating: w.rating !== null && w.rating !== undefined ? Number(w.rating) : 0,
        })),
      };
    },

    async recordVerifiedService(actorUser, payload = {}) {
      if (
        actorUser?.role !== USER_ROLES.COLABORADOR &&
        actorUser?.role !== USER_ROLES.ADMIN
      ) {
        throw new AppError(
          'Solo un taller verificado o administrador puede validar servicios de lealtad.',
          403,
          'FORBIDDEN_LOYALTY_VALIDATION'
        );
      }

      const buyerId = Number(payload.user_id);
      const motorcycleId = payload.motorcycle_id ? Number(payload.motorcycle_id) : null;
      const serviceType = String(payload.service_type || 'cambio_aceite').trim();
      const redeemRequested = Boolean(payload.redeem_voucher);

      if (!buyerId || buyerId <= 0) {
        throw new AppError('user_id es obligatorio para registrar servicio.', 400, 'VALIDATION_ERROR');
      }

      let workshopId = payload.workshop_id ? Number(payload.workshop_id) : null;
      if (actorUser.role === USER_ROLES.COLABORADOR) {
        const ws = await workshopModel.findOne({ where: { user_id: actorUser.id } });
        if (!ws || ws.approval_status !== WORKSHOP_APPROVAL_STATUSES.APROBADO) {
          throw new AppError('Taller no autorizado para validar lealtad.', 403, 'WORKSHOP_FORBIDDEN');
        }
        if (ws.agreement_status === 'suspended') {
          throw new AppError(
            'El convenio del taller se encuentra suspendido.',
            403,
            'WORKSHOP_AGREEMENT_SUSPENDED'
          );
        }
        if (ws.participates_in_loyalty === false) {
          throw new AppError('Este taller no participa en el programa de lealtad.', 403, 'LOYALTY_DISABLED');
        }
        workshopId = ws.id;
      }

      return runInTransaction(async (transaction) => {
        const [account] = await accountModel.findOrCreate({
          where: { user_id: buyerId, motorcycle_id: motorcycleId },
          defaults: {
            user_id: buyerId,
            motorcycle_id: motorcycleId,
            oil_change_count: 0,
            total_services_count: 0,
            free_vouchers_available: 0,
            free_vouchers_redeemed: 0,
          },
          transaction,
        });

        const isOilChange = /aceite|oil|mantenimiento|servicio/i.test(serviceType);
        const prevOil = Number(account.oil_change_count || 0);
        const prevTotal = Number(account.total_services_count || 0);
        const prevRedeemed = Number(account.free_vouchers_redeemed || 0);

        const preMetrics = computeServerLoyaltyMetrics({
          oilChangeCount: prevOil,
          redeemedVouchers: prevRedeemed,
        });

        if (redeemRequested && preMetrics.free_vouchers_available <= 0) {
          throw new AppError(
            'El usuario no tiene cupones de mantenimiento gratuitos disponibles en servidor.',
            409,
            'NO_VOUCHERS_AVAILABLE'
          );
        }

        const nextOil = isOilChange && !redeemRequested ? prevOil + 1 : prevOil;
        const nextTotal = prevTotal + 1;
        const nextRedeemed = redeemRequested ? prevRedeemed + 1 : prevRedeemed;

        const nextMetrics = computeServerLoyaltyMetrics({
          oilChangeCount: nextOil,
          redeemedVouchers: nextRedeemed,
        });

        const voucherEarned =
          nextMetrics.earned_vouchers_total > preMetrics.earned_vouchers_total;

        await account.update(
          {
            oil_change_count: nextMetrics.oil_change_count,
            total_services_count: nextTotal,
            free_vouchers_available: nextMetrics.free_vouchers_available,
            free_vouchers_redeemed: nextMetrics.free_vouchers_redeemed,
          },
          { transaction }
        );

        const log = await logModel.create(
          {
            loyalty_account_id: account.id,
            user_id: buyerId,
            workshop_id: workshopId,
            motorcycle_id: motorcycleId,
            order_id: payload.order_id ? Number(payload.order_id) : null,
            service_type: serviceType,
            verified_by_workshop: true,
            voucher_earned: voucherEarned,
            voucher_redeemed: redeemRequested,
            notes: payload.notes || null,
            service_date: new Date(),
          },
          { transaction }
        );

        return { account, log, metrics: nextMetrics };
      });
    },

    /**
     * Permite al comprador acreditar +1 sello al confirmar el servicio de una orden de kit/repuestos ya entregada o pagada.
     * Previene duplicados verificando order_id único en loyalty_service_logs.
     */
    async confirmOrderKitService(buyerUser, payload = {}) {
      const orderId = Number(payload.order_id);
      if (!orderId || orderId <= 0) {
        throw new AppError('Debes especificar order_id válido para confirmar tu servicio.', 400, 'ORDER_ID_REQUIRED');
      }

      const order = await orderModel.findOne({ where: { id: orderId, buyer_id: buyerUser.id } });
      if (!order) {
        throw new AppError('Orden no encontrada para tu cuenta.', 404, 'ORDER_NOT_FOUND');
      }
      if (order.status !== ORDER_STATUSES.ENTREGADA && order.payment_status !== 'paid') {
        throw new AppError(
          'Solo puedes acreditar sellos de órdenes entregadas o pagadas en APEX OEM CR.',
          409,
          'ORDER_NOT_ELIGIBLE_FOR_STAMP'
        );
      }

      const existingStamp = await logModel.findOne({
        where: { user_id: buyerUser.id, order_id: order.id },
      });
      if (existingStamp) {
        throw new AppError(
          'Esta orden ya acreditó su sello en tu tarjeta de lealtad.',
          409,
          'ORDER_ALREADY_STAMPED'
        );
      }

      return runInTransaction(async (transaction) => {
        const motorcycleId = payload.motorcycle_id ? Number(payload.motorcycle_id) : null;
        const [account] = await accountModel.findOrCreate({
          where: { user_id: buyerUser.id, motorcycle_id: motorcycleId },
          defaults: {
            user_id: buyerUser.id,
            motorcycle_id: motorcycleId,
            oil_change_count: 0,
            total_services_count: 0,
            free_vouchers_available: 0,
            free_vouchers_redeemed: 0,
          },
          transaction,
        });

        const preMetrics = computeServerLoyaltyMetrics({
          oilChangeCount: account.oil_change_count,
          redeemedVouchers: account.free_vouchers_redeemed,
        });

        const nextOil = Number(account.oil_change_count || 0) + 1;
        const nextTotal = Number(account.total_services_count || 0) + 1;
        const nextMetrics = computeServerLoyaltyMetrics({
          oilChangeCount: nextOil,
          redeemedVouchers: account.free_vouchers_redeemed,
        });
        const voucherEarned = nextMetrics.earned_vouchers_total > preMetrics.earned_vouchers_total;

        await account.update(
          {
            oil_change_count: nextMetrics.oil_change_count,
            total_services_count: nextTotal,
            free_vouchers_available: nextMetrics.free_vouchers_available,
          },
          { transaction }
        );

        const log = await logModel.create(
          {
            loyalty_account_id: account.id,
            user_id: buyerUser.id,
            workshop_id: order.workshop_id,
            motorcycle_id: motorcycleId,
            order_id: order.id,
            service_type: 'kit_mantenimiento_confirmado',
            verified_by_workshop: true,
            voucher_earned: voucherEarned,
            voucher_redeemed: false,
            notes: payload.notes || `Servicio confirmado con orden ${order.order_code}.`,
            service_date: new Date(),
          },
          { transaction }
        );

        return { account, log, metrics: nextMetrics };
      });
    },

    /**
     * El comprador emite un código QR/alfanumérico único de un solo uso para canjear 1 mantenimiento gratis en un taller con convenio activo.
     */
    async redeemVoucher(userId, payload = {}) {
      const workshopId = Number(payload.workshop_id);
      if (!workshopId || workshopId <= 0) {
        throw new AppError('Debes seleccionar un taller en convenio para generar tu cupón.', 400, 'WORKSHOP_REQUIRED');
      }

      const workshop = await workshopModel.findByPk
        ? await workshopModel.findByPk(workshopId)
        : await workshopModel.findOne({ where: { id: workshopId } });

      if (
        !workshop ||
        workshop.approval_status !== WORKSHOP_APPROVAL_STATUSES.APROBADO ||
        workshop.agreement_status !== 'active' ||
        workshop.participates_in_loyalty === false
      ) {
        throw new AppError(
          'El taller seleccionado no mantiene un convenio de lealtad activo actualmente.',
          409,
          'WORKSHOP_AGREEMENT_INACTIVE'
        );
      }

      const voucherResult = await runInTransaction(async (transaction) => {
        const accounts = await accountModel.findAll({
          where: { user_id: userId },
          order: [['free_vouchers_available', 'DESC'], ['id', 'ASC']],
          transaction,
        });

        const totalOil = accounts.reduce((s, a) => s + Number(a.oil_change_count || 0), 0);
        const totalRedeemed = accounts.reduce((s, a) => s + Number(a.free_vouchers_redeemed || 0), 0);
        const aggregateMetrics = computeServerLoyaltyMetrics({
          oilChangeCount: totalOil,
          redeemedVouchers: totalRedeemed,
        });

        if (aggregateMetrics.free_vouchers_available <= 0 || accounts.length === 0) {
          throw new AppError(
            'Aún no cuentas con cupones de mantenimiento gratis disponibles. Completa 4 sellos primero.',
            409,
            'NO_VOUCHERS_AVAILABLE'
          );
        }

        // Toma la primera cuenta con cupón disponible o la principal para debitar 1 cupón emitido
        const targetAccount =
          accounts.find((a) => Number(a.free_vouchers_available || 0) > 0) || accounts[0];

        const nextRedeemedOnAccount = Number(targetAccount.free_vouchers_redeemed || 0) + 1;
        const accountEarned = Math.floor(
          Number(targetAccount.oil_change_count || 0) / VOUCHER_THRESHOLD_OIL_CHANGES
        );
        const nextAvailOnAccount = Math.max(0, accountEarned - nextRedeemedOnAccount);

        await targetAccount.update(
          {
            free_vouchers_redeemed: nextRedeemedOnAccount,
            free_vouchers_available: nextAvailOnAccount,
          },
          { transaction }
        );

        const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
        const voucherCode = `APEX-MANT-${randomHex}`;
        const qrPayload = `APEXCR:VOUCHER:${voucherCode}:W:${workshop.id}`;

        const voucherLog = await logModel.create(
          {
            loyalty_account_id: targetAccount.id,
            user_id: userId,
            workshop_id: workshop.id,
            motorcycle_id: payload.motorcycle_id ? Number(payload.motorcycle_id) : targetAccount.motorcycle_id,
            order_id: null,
            service_type: 'canje_mantenimiento_gratis',
            verified_by_workshop: false,
            voucher_earned: false,
            voucher_redeemed: true,
            voucher_code: voucherCode,
            voucher_status: 'issued',
            settlement_amount_crc: Number(workshop.loyalty_reimbursement_crc || 25000),
            notes:
              payload.notes ||
              `Cupón de mantenimiento gratis emitido para ${workshop.business_name} (${workshop.agreement_code || 'Convenio Activo'}).`,
            service_date: new Date(),
          },
          { transaction }
        );

        if (auditModel && typeof auditModel.create === 'function') {
          await auditModel.create(
            {
              actor_id: userId,
              actor_role: USER_ROLES.COMPRADOR,
              action: 'LOYALTY_VOUCHER_ISSUED',
              entity_type: 'LoyaltyServiceLog',
              entity_id: String(voucherLog.id),
              details: {
                voucher_code: voucherCode,
                workshop_id: workshop.id,
                agreement_code: workshop.agreement_code,
              },
            },
            { transaction }
          );
        }

        const updatedMetrics = computeServerLoyaltyMetrics({
          oilChangeCount: totalOil,
          redeemedVouchers: totalRedeemed + 1,
        });

        return {
          voucher_log_id: voucherLog.id,
          voucher_code: voucherCode,
          voucher_status: 'issued',
          qr_payload: qrPayload,
          workshop: {
            id: workshop.id,
            business_name: workshop.business_name,
            province: workshop.province,
            canton: workshop.canton,
            agreement_code: workshop.agreement_code,
          },
          maintenance_progress: updatedMetrics,
        };
      });

      if (
        emailClient &&
        typeof emailClient.sendEmail === 'function' &&
        userModel &&
        typeof userModel.findByPk === 'function'
      ) {
        try {
          const buyer = await userModel.findByPk(userId);
          if (buyer?.email) {
            const html = renderLoyaltyVoucherHtml({
              buyerName: buyer.full_name || 'Piloto APEX',
              voucherCode: voucherResult.voucher_code,
              workshopName: voucherResult.workshop.business_name,
              agreementCode: voucherResult.workshop.agreement_code || 'APEX-CONV',
            });
            await emailClient.sendEmail({
              to: buyer.email,
              subject: `Cupón Mantenimiento Gratis ${voucherResult.voucher_code} · APEX OEM CR`,
              html,
            });
          }
        } catch {
          // Notificación no bloqueante
        }
      }

      return voucherResult;
    },

    /**
     * El taller colaborador valida el código QR/alfanumérico del cliente contra su convenio para aplicar y liquidar el servicio gratuito.
     */
    async validateWorkshopVoucher(actorUser, payload = {}) {
      if (
        actorUser?.role !== USER_ROLES.COLABORADOR &&
        actorUser?.role !== USER_ROLES.ADMIN
      ) {
        throw new AppError(
          'Solo un taller en convenio o administrador puede validar cupones.',
          403,
          'FORBIDDEN_VOUCHER_VALIDATION'
        );
      }

      const rawCode = String(payload.voucher_code || '').trim().toUpperCase();
      if (!rawCode || rawCode.length < 6) {
        throw new AppError('Debes ingresar un código de cupón válido (ej. APEX-MANT-XXXXXX).', 400, 'INVALID_VOUCHER_CODE');
      }

      let workshop = null;
      if (actorUser.role === USER_ROLES.COLABORADOR) {
        workshop = await workshopModel.findOne({ where: { user_id: actorUser.id } });
        if (!workshop || workshop.approval_status !== WORKSHOP_APPROVAL_STATUSES.APROBADO) {
          throw new AppError('Tu taller no está aprobado para validar cupones.', 403, 'WORKSHOP_FORBIDDEN');
        }
        if (workshop.agreement_status !== 'active' || workshop.participates_in_loyalty === false) {
          throw new AppError(
            'El convenio comercial de lealtad de tu taller no se encuentra activo.',
            403,
            'WORKSHOP_AGREEMENT_INACTIVE'
          );
        }
      } else if (payload.workshop_id) {
        workshop = await workshopModel.findOne({ where: { id: Number(payload.workshop_id) } });
      }

      return runInTransaction(async (transaction) => {
        const voucherLog = await logModel.findOne({
          where: { voucher_code: rawCode },
          transaction,
        });

        if (!voucherLog) {
          throw new AppError(`Cupón "${rawCode}" no encontrado.`, 404, 'VOUCHER_NOT_FOUND');
        }

        if (voucherLog.voucher_status === 'validated' || voucherLog.voucher_status === 'settled') {
          throw new AppError(
            `El cupón ${rawCode} ya fue validado anteriormente y es de un solo uso.`,
            409,
            'VOUCHER_ALREADY_USED'
          );
        }

        if (voucherLog.voucher_status !== 'issued') {
          throw new AppError(
            `El cupón ${rawCode} no está disponible para canje (estado: ${voucherLog.voucher_status}).`,
            409,
            'VOUCHER_INVALID_STATUS'
          );
        }

        if (
          workshop &&
          voucherLog.workshop_id &&
          Number(voucherLog.workshop_id) !== Number(workshop.id) &&
          actorUser.role === USER_ROLES.COLABORADOR
        ) {
          throw new AppError(
            'Este cupón fue emitido específicamente para otro taller en convenio APEX.',
            403,
            'VOUCHER_WRONG_WORKSHOP'
          );
        }

        const effectiveWorkshopId = workshop?.id || voucherLog.workshop_id;
        const reimbursementCrc = Number(
          workshop?.loyalty_reimbursement_crc || voucherLog.settlement_amount_crc || 25000
        );

        await voucherLog.update(
          {
            workshop_id: effectiveWorkshopId,
            voucher_status: 'validated',
            verified_by_workshop: true,
            settlement_amount_crc: reimbursementCrc,
            service_date: new Date(),
            notes: payload.notes
              ? `${voucherLog.notes ? `${voucherLog.notes} | ` : ''}Validado en taller: ${String(payload.notes).trim()}`
              : voucherLog.notes || 'Servicio de mantenimiento gratis aplicado en taller en convenio.',
          },
          { transaction }
        );

        if (auditModel && typeof auditModel.create === 'function') {
          await auditModel.create(
            {
              actor_id: actorUser.id,
              actor_role: actorUser.role,
              action: 'LOYALTY_VOUCHER_VALIDATED_BY_WORKSHOP',
              entity_type: 'LoyaltyServiceLog',
              entity_id: String(voucherLog.id),
              details: {
                voucher_code: rawCode,
                workshop_id: effectiveWorkshopId,
                settlement_amount_crc: reimbursementCrc,
              },
            },
            { transaction }
          );
        }

        return {
          validated: true,
          voucher_log_id: voucherLog.id,
          voucher_code: rawCode,
          voucher_status: 'validated',
          workshop_id: effectiveWorkshopId,
          agreement_code: workshop?.agreement_code || null,
          settlement_amount_crc: reimbursementCrc,
          validated_at: voucherLog.service_date,
        };
      });
    },

    async creditLoyaltyStampFromOrder(
      buyerId,
      order,
      { transaction = null, motorcycleId = null, notes = null } = {}
    ) {
      if (!order?.id || !accountModel || !logModel) return null;
      const existingStamp = await logModel.findOne({
        where: { user_id: buyerId, order_id: order.id },
        transaction,
      });
      if (existingStamp) {
        const { metrics } = await aggregateBuyerAccounts(buyerId, { transaction });
        return { already_stamped: true, metrics, log: existingStamp };
      }

      const [account] = await accountModel.findOrCreate({
        where: { user_id: buyerId, motorcycle_id: motorcycleId || null },
        defaults: {
          user_id: buyerId,
          motorcycle_id: motorcycleId || null,
          oil_change_count: 0,
          total_services_count: 0,
          free_vouchers_available: 0,
          free_vouchers_redeemed: 0,
        },
        transaction,
      });

      const preMetrics = computeServerLoyaltyMetrics({
        oilChangeCount: account.oil_change_count,
        redeemedVouchers: account.free_vouchers_redeemed,
      });
      const nextOil = Number(account.oil_change_count || 0) + 1;
      const nextTotal = Number(account.total_services_count || 0) + 1;
      const nextMetrics = computeServerLoyaltyMetrics({
        oilChangeCount: nextOil,
        redeemedVouchers: account.free_vouchers_redeemed,
      });
      const voucherEarned = nextMetrics.earned_vouchers_total > preMetrics.earned_vouchers_total;

      await account.update(
        {
          oil_change_count: nextMetrics.oil_change_count,
          total_services_count: nextTotal,
          free_vouchers_available: nextMetrics.free_vouchers_available,
        },
        { transaction }
      );

      const log = await logModel.create(
        {
          loyalty_account_id: account.id,
          user_id: buyerId,
          workshop_id: order.workshop_id || null,
          motorcycle_id: motorcycleId || null,
          order_id: order.id,
          service_type: 'confirmacion_entrega_oem',
          verified_by_workshop: true,
          voucher_earned: voucherEarned,
          voucher_redeemed: false,
          notes:
            notes ||
            `Entrega confirmada por comprador para orden ${order.order_code || `#${order.id}`}.`,
          service_date: new Date(),
        },
        { transaction }
      );

      const { metrics } = await aggregateBuyerAccounts(buyerId, { transaction });
      return { already_stamped: false, metrics, log, account };
    },

    async listPublicPartnerAgreements() {
      const workshops = await resolvePartnerWorkshops();
      return workshops.map((w) => ({
        id: w.id,
        business_name: w.business_name,
        province: w.province,
        canton: w.canton,
        authorized_brands: w.authorized_brands,
        agreement_status: w.agreement_status,
        agreement_code: w.agreement_code,
        participates_in_loyalty: Boolean(w.participates_in_loyalty),
        rating: Number(w.rating || 4.8),
      }));
    },
  };
}

export const loyaltyService = createLoyaltyService();
export default loyaltyService;
