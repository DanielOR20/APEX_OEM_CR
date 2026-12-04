import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { workshopAndAdminService } from '../services/workshopAndAdminService.js';

export const CARRIER_OPTIONS = [
  'Correos de Costa Rica',
  'Mensajería GAM',
  'Encomienda',
  'Retiro en Taller',
];

export const WORKSHOP_DISPATCH_STAGES = [
  { value: 'despacho_origen', label: 'En Preparación / Listo para Envío' },
  { value: 'ruta_local', label: 'Despachada en Ruta' },
  { value: 'entregada', label: 'Entregada al Cliente' },
];

export const ROLE_DISPLAY_LABELS = {
  comprador: 'Comprador',
  colaborador: 'Taller Colaborador',
  admin: 'Administrador',
  auditor: 'Auditor',
};

export function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('es-CR', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getFriendlyModerationStatus(status) {
  switch (status) {
    case 'aprobado_produccion':
      return 'Activo en Catálogo';
    case 'pendiente_aprobacion':
      return 'En Revisión';
    case 'observado':
      return 'Requiere Ajuste';
    case 'rechazado':
      return 'Rechazado';
    default:
      return status || 'En Revisión';
  }
}

export function getFriendlyOrderStatus(status) {
  switch (status) {
    case 'confirmada':
      return 'En Preparación';
    case 'despacho_origen':
      return 'Lista para Envío';
    case 'transito_aereo':
      return 'Tránsito Internacional';
    case 'aduana_cr':
      return 'Revisión Aduanal CR';
    case 'ruta_local':
      return 'Despachada en Ruta';
    case 'entregada':
      return 'Entregada';
    case 'contacto_habilitado':
      return 'Coordinación en Taller';
    default:
      return status || 'En Preparación';
  }
}

export function getFriendlyAvailability(type) {
  switch (type) {
    case 'inmediato_cr':
      return 'Stock Inmediato CR';
    case 'pedido_local':
      return 'Pedido Local CR';
    case 'importacion':
      return 'Importación';
    default:
      return type || 'Disponible';
  }
}

export function getFriendlyAgreementStatus(status) {
  switch (status) {
    case 'active':
      return 'Activo';
    case 'suspended':
      return 'Suspendido';
    default:
      return 'Pendiente';
  }
}

export function getFriendlyVoucherStatus(status) {
  switch (status) {
    case 'settled':
      return 'Reembolsado';
    case 'validated':
      return 'Pendiente de Liquidación';
    case 'cancelled':
      return 'Anulado';
    default:
      return 'Emitido';
  }
}

export function getFriendlyPaymentMethod(method) {
  switch (method) {
    case 'card':
      return 'Tarjeta Bancaria';
    case 'paypal':
      return 'PayPal';
    case 'cash_on_delivery':
      return 'Efectivo al Recibir';
    default:
      return method || 'Pago Digital';
  }
}

export const workshopAndAdminController = {
  extractError: extractApiError,
  service: workshopAndAdminService,

  async loadWorkshopWorkspace() {
    const [dashboard, quotes] = await Promise.all([
      workshopAndAdminService.getWorkshopDashboard(),
      workshopAndAdminService.listWorkshopQuotes(),
    ]);
    return {
      dashboard,
      quotes,
    };
  },

  async searchCatalogParts(query = '', limit = 30) {
    return workshopAndAdminService.searchOemCatalogParts({
      q: String(query || '').trim() || undefined,
      limit,
      page: 1,
    });
  },

  async saveWorkshopOffer(editingOfferId, payload) {
    if (editingOfferId) {
      return workshopAndAdminService.updateWorkshopOffer(editingOfferId, payload);
    }
    return workshopAndAdminService.publishWorkshopOffer(payload);
  },

  async dispatchWorkshopOrder(orderId, { milestone, location, carrier_name, tracking_number, description }) {
    return workshopAndAdminService.addOrderTrackingMilestone(orderId, {
      milestone,
      location: String(location || '').trim(),
      description: String(description || '').trim(),
      ...(carrier_name?.trim() ? { carrier_name: carrier_name.trim() } : {}),
      ...(tracking_number?.trim() ? { tracking_number: tracking_number.trim() } : {}),
    });
  },

  async loadAdminUsersGovernance() {
    const [users, policies, deletions] = await Promise.all([
      workshopAndAdminService.listUsers(),
      workshopAndAdminService.listPolicies(),
      workshopAndAdminService.listDeletionRequests(),
    ]);
    return { users, policies, deletionRequests: deletions };
  },

  async loadUserAuditHistory(userId) {
    return workshopAndAdminService.getAuditLogs({ actor_id: userId, limit: 30, page: 1 });
  },

  async loadAuditorWorkspace({ actor_role = '', action = '' } = {}) {
    const auditParams = { limit: 60, page: 1 };
    if (actor_role) auditParams.actor_role = actor_role;
    if (String(action || '').trim()) auditParams.action = String(action).trim();

    const [ovRes, auditRes, integrityRes, delRes, bccrHistRes, bccrCurrRes, intLogsRes] =
      await Promise.allSettled([
        workshopAndAdminService.getAdminOverview(),
        workshopAndAdminService.getAuditLogs(auditParams),
        workshopAndAdminService.getSystemIntegritySnapshot({ limit: 50 }),
        workshopAndAdminService.listDeletionRequests(),
        workshopAndAdminService.getBccrHistory(),
        workshopAndAdminService.getBccrCurrent(),
        workshopAndAdminService.getIntegrationLogs(40),
      ]);

    const bccrHistory =
      bccrHistRes.status === 'fulfilled' && Array.isArray(bccrHistRes.value) && bccrHistRes.value.length > 0
        ? bccrHistRes.value
        : intLogsRes.status === 'fulfilled'
          ? intLogsRes.value
          : [];

    return {
      overview: ovRes.status === 'fulfilled' ? ovRes.value : null,
      auditLogs: auditRes.status === 'fulfilled' ? auditRes.value.items : [],
      auditTotal: auditRes.status === 'fulfilled' ? auditRes.value.total : 0,
      auditError: auditRes.status === 'rejected' ? extractApiError(auditRes.reason).message : '',
      integrity: integrityRes.status === 'fulfilled' ? integrityRes.value : null,
      deletions: delRes.status === 'fulfilled' ? delRes.value : [],
      bccrCurrent: bccrCurrRes.status === 'fulfilled' ? bccrCurrRes.value : null,
      bccrHistory,
    };
  },
};

export default workshopAndAdminController;
