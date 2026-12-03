import {
  ACQUISITION_MODES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  PART_REQUEST_URGENCIES,
  PART_VERIFICATION_LEVELS,
  QUOTE_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';

async function createTableIfMissing(queryInterface, tableName, columns, indexes = []) {
  const tables = await queryInterface.showAllTables();
  const normalized = new Set(tables.map((t) => String(t).toLowerCase()));
  if (normalized.has(tableName.toLowerCase())) {
    return false;
  }

  await queryInterface.createTable(tableName, columns, {
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
  });

  for (const idx of indexes) {
    await queryInterface.addIndex(tableName, idx.fields, {
      name: idx.name,
      unique: Boolean(idx.unique),
    });
  }
  return true;
}

export async function up({ queryInterface, Sequelize }) {
  const timestamps = {
    created_at: {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
    },
    updated_at: {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
    },
  };

  await createTableIfMissing(
    queryInterface,
    'users',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      full_name: { type: Sequelize.STRING(150), allowNull: false },
      email: { type: Sequelize.STRING(150), allowNull: false },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      password_hash: { type: Sequelize.STRING(255), allowNull: false },
      role: {
        type: Sequelize.ENUM(...Object.values(USER_ROLES)),
        allowNull: false,
        defaultValue: USER_ROLES.COMPRADOR,
      },
      status: {
        type: Sequelize.ENUM(...Object.values(USER_STATUSES)),
        allowNull: false,
        defaultValue: USER_STATUSES.ACTIVO,
      },
      ...timestamps,
    },
    [
      { name: 'uq_users_email', fields: ['email'], unique: true },
      { name: 'idx_users_role_status', fields: ['role', 'status'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'legal_policies',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      policy_type: {
        type: Sequelize.ENUM('privacidad', 'terminos', 'garantia', 'logistica'),
        allowNull: false,
      },
      version: { type: Sequelize.STRING(30), allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      content: { type: Sequelize.TEXT('long'), allowNull: false },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestamps,
    },
    [{ name: 'uq_legal_policies_type_version', fields: ['policy_type', 'version'], unique: true }]
  );

  await createTableIfMissing(
    queryInterface,
    'user_consents',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      policy_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'legal_policies', key: 'id' },
        onDelete: 'RESTRICT',
      },
      accepted_at: { type: Sequelize.DATE, allowNull: false },
      ip_address: { type: Sequelize.STRING(45), allowNull: true },
      purpose: { type: Sequelize.STRING(150), allowNull: false },
      ...timestamps,
    },
    [{ name: 'uq_user_consents_user_policy', fields: ['user_id', 'policy_id'], unique: true }]
  );

  await createTableIfMissing(
    queryInterface,
    'data_deletion_requests',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      reason: { type: Sequelize.TEXT, allowNull: false },
      status: {
        type: Sequelize.ENUM('pendiente', 'procesado', 'retenido_legal'),
        allowNull: false,
        defaultValue: 'pendiente',
      },
      processed_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },
      resolution_notes: { type: Sequelize.TEXT, allowNull: true },
      processed_at: { type: Sequelize.DATE, allowNull: true },
      ...timestamps,
    },
    [{ name: 'idx_data_deletion_user_status', fields: ['user_id', 'status'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'revoked_tokens',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      token_jti: { type: Sequelize.STRING(120), allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      revoked_at: { type: Sequelize.DATE, allowNull: false },
      ...timestamps,
    },
    [
      { name: 'uq_revoked_tokens_jti', fields: ['token_jti'], unique: true },
      { name: 'idx_revoked_tokens_user_expires', fields: ['user_id', 'expires_at'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'password_reset_tokens',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      code_hash: { type: Sequelize.STRING(255), allowNull: false },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...timestamps,
    },
    [{ name: 'idx_password_reset_user_used', fields: ['user_id', 'used', 'expires_at'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'workshops',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      business_name: { type: Sequelize.STRING(180), allowNull: false },
      legal_id: { type: Sequelize.STRING(50), allowNull: false },
      province: { type: Sequelize.STRING(80), allowNull: false },
      canton: { type: Sequelize.STRING(80), allowNull: false },
      address: { type: Sequelize.STRING(255), allowNull: false },
      authorized_brands: { type: Sequelize.JSON, allowNull: false },
      hacienda_verified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      approval_status: {
        type: Sequelize.ENUM(...Object.values(WORKSHOP_APPROVAL_STATUSES)),
        allowNull: false,
        defaultValue: WORKSHOP_APPROVAL_STATUSES.PENDIENTE,
      },
      admin_notes: { type: Sequelize.TEXT, allowNull: true },
      rating: { type: Sequelize.DECIMAL(3, 2), allowNull: false, defaultValue: 0.0 },
      ...timestamps,
    },
    [
      { name: 'uq_workshops_legal_id', fields: ['legal_id'], unique: true },
      { name: 'idx_workshops_approval_status', fields: ['approval_status'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'motorcycle_catalog',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      brand: { type: Sequelize.STRING(80), allowNull: false },
      model: { type: Sequelize.STRING(120), allowNull: false },
      year: { type: Sequelize.INTEGER, allowNull: false },
      version: { type: Sequelize.STRING(80), allowNull: false, defaultValue: 'Standard' },
      engine_cc: { type: Sequelize.INTEGER, allowNull: false },
      category: { type: Sequelize.STRING(80), allowNull: false },
      ...timestamps,
    },
    [
      {
        name: 'uq_motorcycle_catalog_spec',
        fields: ['brand', 'model', 'year', 'version'],
        unique: true,
      },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'user_garages',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'RESTRICT',
      },
      nickname: { type: Sequelize.STRING(100), allowNull: true },
      vin_optional: { type: Sequelize.STRING(50), allowNull: true },
      ...timestamps,
    },
    [{ name: 'idx_user_garages_user_moto', fields: ['user_id', 'motorcycle_id'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'model_3d_assets',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'CASCADE',
      },
      system_name: { type: Sequelize.STRING(120), allowNull: false },
      glb_url: { type: Sequelize.STRING(500), allowNull: false },
      version: { type: Sequelize.STRING(30), allowNull: false, defaultValue: '1.0.0' },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestamps,
    },
    [{ name: 'idx_model_3d_moto_system', fields: ['motorcycle_id', 'system_name'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'oem_parts',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'CASCADE',
      },
      model_3d_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'model_3d_assets', key: 'id' },
        onDelete: 'SET NULL',
      },
      mesh_node_id: { type: Sequelize.STRING(120), allowNull: true },
      system_name: { type: Sequelize.STRING(120), allowNull: false },
      oem_code: { type: Sequelize.STRING(80), allowNull: false },
      superseded_by_code: { type: Sequelize.STRING(80), allowNull: true },
      name: { type: Sequelize.STRING(180), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      verification_level: {
        type: Sequelize.ENUM(...Object.values(PART_VERIFICATION_LEVELS)),
        allowNull: false,
        defaultValue: PART_VERIFICATION_LEVELS.ORIENTATIVO,
      },
      reference_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
      ...timestamps,
    },
    [
      { name: 'uq_oem_parts_moto_code', fields: ['motorcycle_id', 'oem_code'], unique: true },
      { name: 'idx_oem_parts_code', fields: ['oem_code'] },
      { name: 'idx_oem_parts_system', fields: ['system_name'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'workshop_inventories',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      workshop_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'workshops', key: 'id' },
        onDelete: 'CASCADE',
      },
      oem_part_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'oem_parts', key: 'id' },
        onDelete: 'CASCADE',
      },
      price_crc: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      price_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      stock_qty: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      availability_type: {
        type: Sequelize.ENUM('inmediato_cr', 'pedido_local', 'importacion'),
        allowNull: false,
        defaultValue: 'inmediato_cr',
      },
      delivery_days: { type: Sequelize.INTEGER, allowNull: false },
      warranty_days: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 30 },
      evidence_url: { type: Sequelize.STRING(500), allowNull: true },
      moderation_status: {
        type: Sequelize.ENUM(...Object.values(MODERATION_STATUSES)),
        allowNull: false,
        defaultValue: MODERATION_STATUSES.PENDIENTE_APROBACION,
      },
      moderation_notes: { type: Sequelize.TEXT, allowNull: true },
      ...timestamps,
    },
    [
      { name: 'idx_inventory_workshop_part', fields: ['workshop_id', 'oem_part_id'] },
      { name: 'idx_inventory_moderation_status', fields: ['moderation_status'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'part_requests',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      buyer_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'RESTRICT',
      },
      requested_oem_code: { type: Sequelize.STRING(80), allowNull: true },
      part_name: { type: Sequelize.STRING(180), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      urgency: {
        type: Sequelize.ENUM(...Object.values(PART_REQUEST_URGENCIES)),
        allowNull: false,
        defaultValue: PART_REQUEST_URGENCIES.INMEDIATA,
      },
      evidence_url: { type: Sequelize.STRING(500), allowNull: true },
      status: {
        type: Sequelize.ENUM(...Object.values(PART_REQUEST_STATUSES)),
        allowNull: false,
        defaultValue: PART_REQUEST_STATUSES.ABIERTA,
      },
      ...timestamps,
    },
    [{ name: 'idx_part_requests_buyer_status', fields: ['buyer_id', 'status'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'workshop_quotes',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      request_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'part_requests', key: 'id' },
        onDelete: 'CASCADE',
      },
      workshop_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'workshops', key: 'id' },
        onDelete: 'CASCADE',
      },
      price_crc: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      price_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      delivery_days: { type: Sequelize.INTEGER, allowNull: false },
      warranty_days: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 30 },
      originality_declared: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      status: {
        type: Sequelize.ENUM(...Object.values(QUOTE_STATUSES)),
        allowNull: false,
        defaultValue: QUOTE_STATUSES.ENVIADA,
      },
      ...timestamps,
    },
    [{ name: 'idx_workshop_quotes_request_workshop', fields: ['request_id', 'workshop_id'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'orders',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      order_code: { type: Sequelize.STRING(40), allowNull: false },
      buyer_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'RESTRICT',
      },
      workshop_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'workshops', key: 'id' },
        onDelete: 'RESTRICT',
      },
      oem_part_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'oem_parts', key: 'id' },
        onDelete: 'SET NULL',
      },
      quote_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'workshop_quotes', key: 'id' },
        onDelete: 'SET NULL',
      },
      acquisition_mode: {
        type: Sequelize.ENUM(...Object.values(ACQUISITION_MODES)),
        allowNull: false,
      },
      part_price_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      freight_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0.0 },
      customs_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0.0 },
      delivery_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0.0 },
      total_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      total_crc: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      exchange_rate_used: { type: Sequelize.DECIMAL(10, 4), allowNull: false },
      status: {
        type: Sequelize.ENUM(...Object.values(ORDER_STATUSES)),
        allowNull: false,
        defaultValue: ORDER_STATUSES.CONFIRMADA,
      },
      ...timestamps,
    },
    [
      { name: 'uq_orders_code', fields: ['order_code'], unique: true },
      { name: 'idx_orders_buyer_status', fields: ['buyer_id', 'status'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'order_tracking_events',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      order_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'orders', key: 'id' },
        onDelete: 'CASCADE',
      },
      milestone: { type: Sequelize.STRING(80), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      location: { type: Sequelize.STRING(150), allowNull: true },
      updated_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },
      event_date: { type: Sequelize.DATE, allowNull: false },
      ...timestamps,
    },
    [{ name: 'idx_order_tracking_order_date', fields: ['order_id', 'event_date'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'warranty_claims',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      order_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'orders', key: 'id' },
        onDelete: 'CASCADE',
      },
      buyer_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'RESTRICT',
      },
      workshop_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'workshops', key: 'id' },
        onDelete: 'RESTRICT',
      },
      reason: { type: Sequelize.STRING(150), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: false },
      evidence_url: { type: Sequelize.STRING(500), allowNull: true },
      status: {
        type: Sequelize.ENUM(...Object.values(WARRANTY_STATUSES)),
        allowNull: false,
        defaultValue: WARRANTY_STATUSES.ABIERTO,
      },
      resolution_notes: { type: Sequelize.TEXT, allowNull: true },
      ...timestamps,
    },
    [{ name: 'idx_warranty_claims_order_status', fields: ['order_id', 'status'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'exchange_rate_logs',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      currency: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'USD' },
      buy_rate: { type: Sequelize.DECIMAL(10, 4), allowNull: false },
      sell_rate: { type: Sequelize.DECIMAL(10, 4), allowNull: false },
      effective_date: { type: Sequelize.DATEONLY, allowNull: false },
      source: { type: Sequelize.STRING(60), allowNull: false, defaultValue: 'BCCR' },
      status: { type: Sequelize.STRING(30), allowNull: false, defaultValue: 'vigente' },
      ...timestamps,
    },
    [
      {
        name: 'uq_exchange_rate_currency_date_source',
        fields: ['currency', 'effective_date', 'source'],
        unique: true,
      },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'ai_execution_logs',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      agent_number: { type: Sequelize.INTEGER, allowNull: false },
      agent_name: { type: Sequelize.STRING(120), allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },
      user_role: { type: Sequelize.STRING(40), allowNull: true },
      sanitized_input: { type: Sequelize.TEXT, allowNull: true },
      output_summary: { type: Sequelize.TEXT, allowNull: true },
      sources_cited: { type: Sequelize.JSON, allowNull: true },
      latency_ms: { type: Sequelize.INTEGER, allowNull: true },
      status: {
        type: Sequelize.ENUM('exitoso', 'bloqueado_politica', 'fallback', 'error'),
        allowNull: false,
        defaultValue: 'exitoso',
      },
      ...timestamps,
    },
    [{ name: 'idx_ai_logs_agent_status', fields: ['agent_number', 'status'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'audit_logs',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      actor_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },
      actor_role: { type: Sequelize.STRING(40), allowNull: true },
      action: { type: Sequelize.STRING(120), allowNull: false },
      entity_type: { type: Sequelize.STRING(80), allowNull: false },
      entity_id: { type: Sequelize.STRING(80), allowNull: true },
      details: { type: Sequelize.JSON, allowNull: true },
      ...timestamps,
    },
    [
      { name: 'idx_audit_logs_entity', fields: ['entity_type', 'entity_id'] },
      { name: 'idx_audit_logs_actor', fields: ['actor_id'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'wishlist_alerts',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      oem_part_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'oem_parts', key: 'id' },
        onDelete: 'CASCADE',
      },
      target_price_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
      notify_local_stock: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      is_triggered: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      last_notified_at: { type: Sequelize.DATE, allowNull: true },
      ...timestamps,
    },
    [{ name: 'uq_wishlist_user_part', fields: ['user_id', 'oem_part_id'], unique: true }]
  );

  await createTableIfMissing(
    queryInterface,
    'maintenance_kits',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'CASCADE',
      },
      name: { type: Sequelize.STRING(180), allowNull: false },
      interval_label: { type: Sequelize.STRING(80), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      oem_part_ids: { type: Sequelize.JSON, allowNull: false },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestamps,
    },
    [{ name: 'idx_maintenance_kits_moto_active', fields: ['motorcycle_id', 'is_active'] }]
  );
}

export async function down({ queryInterface }) {
  const dropOrder = [
    'maintenance_kits',
    'wishlist_alerts',
    'audit_logs',
    'ai_execution_logs',
    'exchange_rate_logs',
    'warranty_claims',
    'order_tracking_events',
    'orders',
    'workshop_quotes',
    'part_requests',
    'workshop_inventories',
    'oem_parts',
    'model_3d_assets',
    'user_garages',
    'motorcycle_catalog',
    'workshops',
    'password_reset_tokens',
    'revoked_tokens',
    'data_deletion_requests',
    'user_consents',
    'legal_policies',
    'users',
  ];

  for (const tableName of dropOrder) {
    await queryInterface.dropTable(tableName);
  }
}
