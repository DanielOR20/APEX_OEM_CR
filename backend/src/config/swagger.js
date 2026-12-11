export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'APEX OEM CR — Enterprise Backend API',
    version: '1.0.0',
    description:
      'Plataforma de identificación 3D, cotización comparativa y gestión logística de repuestos originales OEM para motocicletas especializadas en Costa Rica. Cumplimiento OWASP Top 10:2025 y Ley N.° 8968.',
  },
  servers: [
    {
      url: 'http://localhost:4000/api/v1',
      description: 'Servidor Local de Desarrollo',
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Token JWT emitido por /auth/login o /auth/register (soporta revocación vía /auth/logout).',
      },
      N8nSecretAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'x-n8n-secret',
        description: 'Secreto compartido para webhooks de n8n.',
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Estado del servidor y conexión MySQL' },
    { name: 'Auth', description: 'Autenticación JWT, logout con RevokedToken y recuperación de contraseña' },
    { name: 'Privacy', description: 'Cumplimiento Ley N.° 8968 (Derechos ARCO y anonimización)' },
    { name: 'Catalog', description: 'Catálogo de motos, piezas OEM, visor 3D, garaje y kits de mantenimiento' },
    { name: 'Wishlist', description: 'Lista de deseos y alertas de precio/disponibilidad local' },
    { name: 'Workshops', description: 'Panel de talleres colaboradores, inventario y cotizaciones' },
    { name: 'Orders', description: 'Solicitudes, órdenes atómicas, tracking logístico, recibos SHA-256 y garantías' },
    { name: 'Integrations', description: 'Integración BCCR, Ministerio de Hacienda y motor de precios' },
    { name: 'AI', description: 'Orquestador auditable de los 16 agentes IA y RAG' },
    { name: 'N8N', description: 'Webhooks protegidos para flujos n8n' },
    { name: 'Uploads', description: 'Subida controlada de evidencias y modelos 3D (.glb)' },
    { name: 'Admin', description: 'Gobernanza administrativa, moderación y políticas legales' },
    { name: 'Audit', description: 'Bitácora general del sistema y exportación CSV' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Estado del servidor y MySQL',
        responses: { 200: { description: 'Estado operativo o degradado con detalle de MySQL' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Registro de comprador con consentimiento explícito Ley N.° 8968',
        responses: { 201: { description: 'Usuario creado con token JWT' }, 400: { description: 'Falta consentimiento o validación' } },
      },
    },
    '/auth/register-workshop': {
      post: {
        tags: ['Auth'],
        summary: 'Solicitud de registro de taller colaborador (estado pendiente)',
        responses: { 201: { description: 'Solicitud registrada' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Inicio de sesión con emisión de JWT con jti único',
        responses: { 200: { description: 'Sesión iniciada' }, 401: { description: 'Credenciales inválidas' }, 429: { description: 'Rate limit excedido' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        security: [{ BearerAuth: [] }],
        summary: 'Cierre de sesión real (revoca el jti en RevokedToken)',
        responses: { 200: { description: 'Token revocado exitosamente' }, 401: { description: 'No autorizado' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Solicitud de código temporal de 6 dígitos (respuesta neutra anti-enumeración)',
        responses: { 200: { description: 'Respuesta neutra' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Restablecimiento de contraseña validando código temporal hash',
        responses: { 200: { description: 'Contraseña actualizada' }, 400: { description: 'Código inválido o expirado' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        security: [{ BearerAuth: [] }],
        summary: 'Perfil del usuario autenticado y sus consentimientos legales',
        responses: { 200: { description: 'Perfil sanitizado' } },
      },
    },
    '/privacy/policies': {
      get: { tags: ['Privacy'], summary: 'Consulta de políticas legales activas', responses: { 200: { description: 'Lista de políticas' } } },
    },
    '/privacy/deletion-request': {
      post: {
        tags: ['Privacy'],
        security: [{ BearerAuth: [] }],
        summary: 'Solicitud de baja y anonimización ARCO (Ley N.° 8968)',
        responses: { 201: { description: 'Procesado o retenido legalmente' } },
      },
    },
    '/privacy/deletion-requests': {
      get: {
        tags: ['Privacy'],
        security: [{ BearerAuth: [] }],
        summary: 'Listado auditado con PII enmascarada (admin / auditor)',
        responses: { 200: { description: 'Listado de solicitudes' } },
      },
    },
    '/catalog/vehicles': {
      get: { tags: ['Catalog'], summary: 'Listado paginado de motocicletas', responses: { 200: { description: 'Catálogo de vehículos' } } },
    },
    '/catalog/parts': {
      get: { tags: ['Catalog'], summary: 'Buscador de piezas OEM con precios CRC actualizados', responses: { 200: { description: 'Piezas OEM encontradas' } } },
    },
    '/catalog/parts/{id}': {
      get: {
        tags: ['Catalog'],
        summary: 'Ficha técnica OEM, nodo 3D y comparador de ofertas aprobadas',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detalle técnico y ofertas' }, 404: { description: 'No encontrada' } },
      },
    },
    '/catalog/kits': {
      get: { tags: ['Catalog'], summary: 'Kits de mantenimiento expandidos con totales USD/CRC', responses: { 200: { description: 'Lista de kits' } } },
    },
    '/catalog/garage': {
      get: { tags: ['Catalog'], security: [{ BearerAuth: [] }], summary: 'Garaje personal del comprador', responses: { 200: { description: 'Motos del usuario' } } },
      post: { tags: ['Catalog'], security: [{ BearerAuth: [] }], summary: 'Agregar moto al garaje', responses: { 201: { description: 'Agregada' } } },
    },
    '/catalog/garage/{id}': {
      delete: {
        tags: ['Catalog'],
        security: [{ BearerAuth: [] }],
        summary: 'Eliminar moto del garaje propio',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Eliminada' }, 403: { description: 'No propietario' } },
      },
    },
    '/wishlist': {
      get: { tags: ['Wishlist'], security: [{ BearerAuth: [] }], summary: 'Lista de deseos con alertas de precio y stock local', responses: { 200: { description: 'Wishlist del comprador' } } },
      post: { tags: ['Wishlist'], security: [{ BearerAuth: [] }], summary: 'Guardar repuesto en lista de deseos', responses: { 201: { description: 'Alerta guardada' } } },
    },
    '/wishlist/{id}': {
      delete: {
        tags: ['Wishlist'],
        security: [{ BearerAuth: [] }],
        summary: 'Eliminar alerta de lista de deseos',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Eliminada' } },
      },
    },
    '/workshop/dashboard': {
      get: { tags: ['Workshops'], security: [{ BearerAuth: [] }], summary: 'Panel canónico del taller colaborador', responses: { 200: { description: 'Dashboard' } } },
    },
    '/workshop/offers': {
      post: { tags: ['Workshops'], security: [{ BearerAuth: [] }], summary: 'Publicar oferta en inventario (ruta canónica; nace en pendiente_aprobacion)', responses: { 201: { description: 'Publicación en cola de moderación' } } },
    },
    '/workshop/orders': {
      get: { tags: ['Workshops'], security: [{ BearerAuth: [] }], summary: 'Órdenes asignadas al taller (ruta canónica)', responses: { 200: { description: 'Listado de órdenes' } } },
    },
    '/workshop/quotes': {
      get: { tags: ['Workshops'], security: [{ BearerAuth: [] }], summary: 'Cotizaciones enviadas por el taller (ruta canónica)', responses: { 200: { description: 'Listado de cotizaciones' } } },
      post: { tags: ['Workshops'], security: [{ BearerAuth: [] }], summary: 'Enviar cotización declarando originalidad OEM (ruta canónica)', responses: { 201: { description: 'Cotización enviada' } } },
    },
    '/workshops/me/dashboard': {
      get: { tags: ['Workshops'], deprecated: true, security: [{ BearerAuth: [] }], summary: 'Alias retrocompatible de /workshop/dashboard', responses: { 200: { description: 'Dashboard' } } },
    },
    '/workshops/me/inventory': {
      post: { tags: ['Workshops'], deprecated: true, security: [{ BearerAuth: [] }], summary: 'Alias retrocompatible de /workshop/offers (nace en pendiente_aprobacion)', responses: { 201: { description: 'Publicación en cola de moderación' } } },
    },
    '/workshops/me/orders': {
      get: { tags: ['Workshops'], deprecated: true, security: [{ BearerAuth: [] }], summary: 'Alias retrocompatible de /workshop/orders', responses: { 200: { description: 'Listado de órdenes' } } },
    },
    '/workshops/me/quotes': {
      get: { tags: ['Workshops'], deprecated: true, security: [{ BearerAuth: [] }], summary: 'Alias retrocompatible de /workshop/quotes', responses: { 200: { description: 'Listado de cotizaciones' } } },
    },
    '/workshops/requests/{requestId}/quotes': {
      post: {
        tags: ['Workshops'],
        deprecated: true,
        security: [{ BearerAuth: [] }],
        summary: 'Alias retrocompatible de POST /workshop/quotes',
        parameters: [{ name: 'requestId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 201: { description: 'Cotización enviada' } },
      },
    },
    '/orders': {
      post: {
        tags: ['Orders'],
        security: [{ BearerAuth: [] }],
        summary: 'Crear orden con descuento atómico de inventario (LOCK.UPDATE)',
        responses: { 201: { description: 'Orden creada' }, 409: { description: 'Stock insuficiente' } },
      },
    },
    '/orders/my-orders': {
      get: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Historial de órdenes del comprador', responses: { 200: { description: 'Órdenes' } } },
    },
    '/orders/my-requests': {
      get: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Solicitudes y cotizaciones recibidas', responses: { 200: { description: 'Solicitudes' } } },
    },
    '/orders/my-claims': {
      get: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Reclamos de garantía del comprador', responses: { 200: { description: 'Reclamos' } } },
    },
    '/orders/requests': {
      post: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Crear solicitud de pieza no publicada', responses: { 201: { description: 'Solicitud creada' } } },
    },
    '/orders/quotes/{quoteId}/accept': {
      patch: {
        tags: ['Orders'],
        security: [{ BearerAuth: [] }],
        summary: 'Aceptar cotización y generar Order vinculada',
        parameters: [{ name: 'quoteId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 201: { description: 'Orden generada desde cotización' } },
      },
    },
    '/orders/{id}/tracking': {
      get: {
        tags: ['Orders'],
        security: [{ BearerAuth: [] }],
        summary: 'Consultar trazabilidad logística de la orden',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Hitos de la orden' } },
      },
      post: {
        tags: ['Orders'],
        security: [{ BearerAuth: [] }],
        summary: 'Registrar nuevo hito logístico',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 201: { description: 'Hito agregado' } },
      },
    },
    '/orders/{id}/receipt': {
      get: {
        tags: ['Orders'],
        security: [{ BearerAuth: [] }],
        summary: 'Comprobante digital oficial verificable con hash SHA-256',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Comprobante con verification_hash SHA-256' }, 403: { description: 'Acceso denegado' } },
      },
    },
    '/orders/claims': {
      post: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Abrir reclamo de garantía', responses: { 201: { description: 'Reclamo abierto' } } },
    },
    '/integrations/bccr/current': {
      get: { tags: ['Integrations'], summary: 'Tipo de cambio USD/CRC BCCR vigente', responses: { 200: { description: 'Tasa BCCR o fallback' } } },
    },
    '/integrations/bccr/sync': {
      post: { tags: ['Integrations'], security: [{ BearerAuth: [] }], summary: 'Forzar sincronización BCCR (admin)', responses: { 200: { description: 'Sincronizado' } } },
    },
    '/integrations/hacienda/{legalId}': {
      get: {
        tags: ['Integrations'],
        security: [{ BearerAuth: [] }],
        summary: 'Consulta tributaria pública Ministerio de Hacienda CR',
        parameters: [{ name: 'legalId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Dictamen tributario' } },
      },
    },
    '/integrations/pricing/calculate': {
      post: { tags: ['Integrations'], security: [{ BearerAuth: [] }], summary: 'Cálculo comparativo Modalidad A vs Modalidad B', responses: { 200: { description: 'Desglose determinista USD/CRC' } } },
    },
    '/integrations/logs': {
      get: { tags: ['Integrations'], security: [{ BearerAuth: [] }], summary: 'Historial de integraciones externas', responses: { 200: { description: 'Bitácora' } } },
    },
    '/integrations/vehicles/models': {
      get: {
        tags: ['Integrations'],
        summary: 'Consulta modelos reales de motocicletas por marca y año (NHTSA vPIC)',
        parameters: [
          { name: 'make', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'year', in: 'query', required: true, schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Modelos normalizados { make, model, year, displacement_cc }' } },
      },
    },
    '/integrations/vehicles/vin/{vin}': {
      get: {
        tags: ['Integrations'],
        summary: 'Decodificación de número de chasis (VIN) vía NHTSA vPIC',
        parameters: [{ name: 'vin', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Marca, modelo, año y cilindraje' } },
      },
    },
    '/oem-parts/bulk': {
      post: {
        tags: ['Catalog'],
        security: [{ BearerAuth: [] }],
        summary: 'Inserción masiva idempotente de repuestos OEM (admin / taller)',
        responses: { 201: { description: 'Lote procesado con Sequelize bulkCreate' }, 403: { description: 'Sin permisos' } },
      },
    },
    '/ai/agents': {
      get: { tags: ['AI'], security: [{ BearerAuth: [] }], summary: 'Catálogo de los 16 agentes especializados', responses: { 200: { description: 'Lista de agentes' } } },
    },
    '/ai/agents/{agentNumber}/execute': {
      post: {
        tags: ['AI'],
        security: [{ BearerAuth: [] }],
        summary: 'Ejecutar agente IA con auditoría en AiExecutionLog',
        parameters: [{ name: 'agentNumber', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Resultado del agente' }, 403: { description: 'Bloqueado por RBAC' } },
      },
    },
    '/ai/background/run-cycle': {
      post: { tags: ['AI'], security: [{ BearerAuth: [] }], summary: 'Ejecutar lote de agentes 12 al 16 (admin)', responses: { 200: { description: 'Resultados batch' } } },
    },
    '/ai/logs': {
      get: { tags: ['AI'], security: [{ BearerAuth: [] }], summary: 'Bitácora de ejecuciones IA (admin / auditor)', responses: { 200: { description: 'Logs IA' } } },
    },
    '/n8n/webhooks/bccr-sync': {
      post: { tags: ['N8N'], security: [{ N8nSecretAuth: [] }], summary: 'Webhook Workflow 01: Sincronización BCCR', responses: { 200: { description: 'OK' }, 401: { description: 'Secreto inválido' } } },
    },
    '/n8n/webhooks/notifications': {
      post: { tags: ['N8N'], security: [{ N8nSecretAuth: [] }], summary: 'Webhook Workflow 02: Notificaciones', responses: { 200: { description: 'OK' } } },
    },
    '/n8n/webhooks/privacy-deletion': {
      post: { tags: ['N8N'], security: [{ N8nSecretAuth: [] }], summary: 'Webhook Workflow 03: Baja ARCO Ley 8968', responses: { 200: { description: 'OK' } } },
    },
    '/uploads/evidence': {
      post: { tags: ['Uploads'], security: [{ BearerAuth: [] }], summary: 'Subir evidencia (.jpg/.png/.webp/.pdf <= 5MB)', responses: { 201: { description: 'Archivo subido' } } },
    },
    '/uploads/model-3d': {
      post: { tags: ['Uploads'], security: [{ BearerAuth: [] }], summary: 'Subir modelo 3D (.glb/.gltf <= 25MB, admin)', responses: { 201: { description: 'Modelo subido' } } },
    },
    '/admin/overview': {
      get: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Métricas globales en tiempo real (admin / auditor)', responses: { 200: { description: 'Overview' } } },
    },
    '/admin/users': {
      get: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Gestión de usuarios (admin)', responses: { 200: { description: 'Usuarios' } } },
    },
    '/admin/users/{id}/role-status': {
      patch: {
        tags: ['Admin'],
        security: [{ BearerAuth: [] }],
        summary: 'Cambiar rol o estado con auditoría (bloquea auto-degradación)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Actualizado' }, 403: { description: 'Bloqueado' } },
      },
    },
    '/admin/orders': {
      get: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Control logístico global de órdenes', responses: { 200: { description: 'Órdenes' } } },
    },
    '/admin/claims': {
      get: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Gestión global de reclamos', responses: { 200: { description: 'Reclamos' } } },
    },
    '/admin/policies': {
      post: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Publicar nueva versión de política legal Ley 8968', responses: { 201: { description: 'Política publicada' } } },
    },
    '/admin/workshops/pending': {
      get: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Talleres pendientes de aprobación', responses: { 200: { description: 'Lista de talleres' } } },
    },
    '/admin/workshops/{id}/review': {
      patch: {
        tags: ['Admin'],
        security: [{ BearerAuth: [] }],
        summary: 'Aprobar, rechazar o subsanar taller',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Taller actualizado' } },
      },
    },
    '/admin/inventory/pending': {
      get: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Ofertas de inventario pendientes de moderación', responses: { 200: { description: 'Lista pendiente' } } },
    },
    '/admin/inventory/{id}/moderate': {
      patch: {
        tags: ['Admin'],
        security: [{ BearerAuth: [] }],
        summary: 'Aprobar a producción u observar publicación de repuesto',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Moderado' } },
      },
    },
    '/admin/catalog/master': {
      post: { tags: ['Admin'], security: [{ BearerAuth: [] }], summary: 'Alta maestra de vehículo, modelo 3D, pieza OEM o kit', responses: { 201: { description: 'Creado' } } },
    },
    '/admin/claims/{id}/resolve': {
      patch: {
        tags: ['Admin'],
        security: [{ BearerAuth: [] }],
        summary: 'Resolver reclamo de garantía',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Resuelto' } },
      },
    },
    '/audit/logs': {
      get: { tags: ['Audit'], security: [{ BearerAuth: [] }], summary: 'Consulta paginada y filtrable de AuditLog', responses: { 200: { description: 'Bitácora general' } } },
    },
    '/audit/export/csv': {
      get: { tags: ['Audit'], security: [{ BearerAuth: [] }], summary: 'Exportación descargable CSV de AuditLog (text/csv)', responses: { 200: { description: 'Archivo CSV' } } },
    },
  },
};

export default swaggerSpec;
