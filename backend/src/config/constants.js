export const API_PREFIX = '/api/v1';

export const USER_ROLES = Object.freeze({
  COMPRADOR: 'comprador',
  COLABORADOR: 'colaborador',
  ADMIN: 'admin',
  AUDITOR: 'auditor',
});

export const USER_STATUSES = Object.freeze({
  ACTIVO: 'activo',
  PENDIENTE: 'pendiente',
  SUSPENDIDO: 'suspendido',
  ANONIMIZADO: 'anonimizado',
});

export const LEGAL_POLICY_TYPES = Object.freeze({
  PRIVACIDAD: 'privacidad',
  TERMINOS: 'terminos',
  GARANTIA: 'garantia',
  LOGISTICA: 'logistica',
});

export const DATA_DELETION_STATUSES = Object.freeze({
  PENDIENTE: 'pendiente',
  PROCESADO: 'procesado',
  RETENIDO_LEGAL: 'retenido_legal',
});

export const WORKSHOP_APPROVAL_STATUSES = Object.freeze({
  PENDIENTE: 'pendiente',
  APROBADO: 'aprobado',
  RECHAZADO: 'rechazado',
  SUBSANAR: 'subsanar',
});

export const PART_VERIFICATION_LEVELS = Object.freeze({
  VERIFICADO: 'verificado',
  ORIENTATIVO: 'orientativo',
});

export const AVAILABILITY_TYPES = Object.freeze({
  INMEDIATO_CR: 'inmediato_cr',
  PEDIDO_LOCAL: 'pedido_local',
  IMPORTACION: 'importacion',
});

export const MODERATION_STATUSES = Object.freeze({
  PENDIENTE_APROBACION: 'pendiente_aprobacion',
  APROBADO_PRODUCCION: 'aprobado_produccion',
  OBSERVADO: 'observado',
  RECHAZADO: 'rechazado',
});

export const PART_REQUEST_URGENCIES = Object.freeze({
  INMEDIATA: 'inmediata',
  IMPORTACION: 'importacion',
});

export const PART_REQUEST_STATUSES = Object.freeze({
  ABIERTA: 'abierta',
  COTIZADA: 'cotizada',
  CERRADA: 'cerrada',
});

export const QUOTE_STATUSES = Object.freeze({
  ENVIADA: 'enviada',
  ACEPTADA: 'aceptada',
  RECHAZADA: 'rechazada',
});

export const ACQUISITION_MODES = Object.freeze({
  CONTACTO_DIRECTO: 'contacto_directo',
  LOGISTICA_INTEGRAL: 'logistica_integral',
});

export const ORDER_STATUSES = Object.freeze({
  CONFIRMADA: 'confirmada',
  DESPACHO_ORIGEN: 'despacho_origen',
  TRANSITO_AEREO: 'transito_aereo',
  ADUANA_CR: 'aduana_cr',
  RUTA_LOCAL: 'ruta_local',
  ENTREGADA: 'entregada',
  CONTACTO_HABILITADO: 'contacto_habilitado',
});

export const WARRANTY_STATUSES = Object.freeze({
  ABIERTO: 'abierto',
  EN_REVISION: 'en_revision',
  APROBADO_REPOSICION: 'aprobado_reposicion',
  REEMBOLSADO: 'reembolsado',
  CERRADO: 'cerrado',
});

export const AI_EXECUTION_STATUSES = Object.freeze({
  EXITOSO: 'exitoso',
  BLOQUEADO_POLITICA: 'bloqueado_politica',
  FALLBACK: 'fallback',
  ERROR: 'error',
});
