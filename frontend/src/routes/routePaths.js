export const ROUTE_PATHS = Object.freeze({
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/registro',
  REGISTER_BUYER: '/registro-comprador',
  REGISTER_WORKSHOP: '/registro-taller',
  RECOVER: '/recuperar',
  RECOVER_PASSWORD: '/recuperar-contrasena',
  LEGAL: '/legal',
  POLICIES: '/politicas',
  PROFILE_PRIVACY: '/perfil-privacidad',
  PRIVACY: '/privacidad',
  HTTP_STATUS: '/estado/:code',

  BUYER_HOME: '/comprador',
  BUYER_PROFILE: '/comprador/perfil',
  BUYER_GARAGE: '/comprador/garaje',
  BUYER_CATALOG: '/comprador/catalogo',
  BUYER_PART_DETAIL: '/comprador/piezas/:id',
  BUYER_STUDIO_3D: '/comprador/visor-3d',
  BUYER_WISHLIST: '/comprador/wishlist',
  BUYER_REQUESTS: '/comprador/solicitudes',
  BUYER_CHECKOUT: '/comprador/checkout',
  BUYER_ORDERS: '/comprador/ordenes',

  WORKSHOP_HOME: '/taller',
  WORKSHOP_INVENTORY: '/taller/inventario',
  WORKSHOP_QUOTES: '/taller/cotizaciones',
  WORKSHOP_ORDERS: '/taller/pedidos',

  ADMIN_HOME: '/admin',
  ADMIN_MODERATION: '/admin/moderacion',
  ADMIN_USERS: '/admin/usuarios',
  ADMIN_OPERATIONS: '/admin/operaciones',
  ADMIN_3D_MODELS: '/admin/modelos-3d',
  ADMIN_AI_METRICS: '/admin/metricas-ia',
  AI_CENTER: '/ia',
  AUDITOR_HOME: '/auditor',

  NOT_FOUND: '*',
});

export function buildBuyerPartDetailRoute(partId) {
  return `/comprador/piezas/${partId}`;
}

export default ROUTE_PATHS;
