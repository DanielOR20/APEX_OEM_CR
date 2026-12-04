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
    'phone_otp_codes',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      phone: { type: Sequelize.STRING(30), allowNull: false },
      code_hash: { type: Sequelize.STRING(255), allowNull: false },
      attempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      max_attempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 3 },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...timestamps,
    },
    [{ name: 'idx_phone_otp_lookup', fields: ['phone', 'used', 'expires_at'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'loyalty_accounts',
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
        allowNull: true,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'SET NULL',
      },
      oil_change_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      total_services_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      free_vouchers_available: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      free_vouchers_redeemed: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ...timestamps,
    },
    [{ name: 'idx_loyalty_user_moto', fields: ['user_id', 'motorcycle_id'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'loyalty_service_logs',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      loyalty_account_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'loyalty_accounts', key: 'id' },
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      workshop_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'workshops', key: 'id' },
        onDelete: 'SET NULL',
      },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'SET NULL',
      },
      order_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'orders', key: 'id' },
        onDelete: 'SET NULL',
      },
      service_type: { type: Sequelize.STRING(80), allowNull: false },
      verified_by_workshop: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      voucher_earned: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      voucher_redeemed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      notes: { type: Sequelize.TEXT, allowNull: true },
      service_date: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      ...timestamps,
    },
    [{ name: 'idx_loyalty_logs_user_account', fields: ['user_id', 'loyalty_account_id'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'payment_transactions',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      order_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'orders', key: 'id' },
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'RESTRICT',
      },
      method: {
        type: Sequelize.ENUM('card', 'paypal', 'cash_on_delivery'),
        allowNull: false,
      },
      provider_reference: { type: Sequelize.STRING(150), allowNull: true },
      amount_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      amount_crc: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      exchange_rate_bccr: { type: Sequelize.DECIMAL(10, 4), allowNull: false },
      status: {
        type: Sequelize.ENUM('pending', 'authorized', 'paid', 'failed', 'refunded'),
        allowNull: false,
        defaultValue: 'pending',
      },
      idempotency_key: { type: Sequelize.STRING(120), allowNull: false },
      raw_summary: { type: Sequelize.JSON, allowNull: true },
      ...timestamps,
    },
    [
      { name: 'uq_payment_idempotency_key', fields: ['idempotency_key'], unique: true },
      { name: 'idx_payment_order_user', fields: ['order_id', 'user_id', 'status'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'hour_meter_devices',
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
        onDelete: 'CASCADE',
      },
      serial_number: { type: Sequelize.STRING(80), allowNull: false },
      device_type: {
        type: Sequelize.STRING(60),
        allowNull: false,
        defaultValue: 'wireless_vibration',
      },
      brand: { type: Sequelize.STRING(80), allowNull: true },
      model: { type: Sequelize.STRING(80), allowNull: true },
      current_hours: { type: Sequelize.DECIMAL(8, 2), allowNull: false, defaultValue: 0.0 },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestamps,
    },
    [
      { name: 'uq_hour_meter_serial', fields: ['serial_number'], unique: true },
      { name: 'idx_hour_meter_user_moto', fields: ['user_id', 'motorcycle_id'] },
    ]
  );

  await createTableIfMissing(
    queryInterface,
    'motor_hour_readings',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      device_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'hour_meter_devices', key: 'id' },
        onDelete: 'CASCADE',
      },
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
        onDelete: 'CASCADE',
      },
      hours_recorded: { type: Sequelize.DECIMAL(8, 2), allowNull: false },
      source: {
        type: Sequelize.ENUM('manual', 'bluetooth_sync', 'workshop_scan'),
        allowNull: false,
        defaultValue: 'manual',
      },
      recorded_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      notes: { type: Sequelize.TEXT, allowNull: true },
      ...timestamps,
    },
    [{ name: 'idx_motor_readings_device_date', fields: ['device_id', 'recorded_at'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'motorcycle_maintenance_plans',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      motorcycle_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'motorcycle_catalog', key: 'id' },
        onDelete: 'CASCADE',
      },
      interval_hours: { type: Sequelize.INTEGER, allowNull: false },
      task_title: { type: Sequelize.STRING(180), allowNull: false },
      system_name: { type: Sequelize.STRING(120), allowNull: false },
      recommended_oem_codes: { type: Sequelize.JSON, allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      priority: {
        type: Sequelize.ENUM('alta', 'media', 'preventiva'),
        allowNull: false,
        defaultValue: 'preventiva',
      },
      ...timestamps,
    },
    [{ name: 'idx_maint_plan_moto_hours', fields: ['motorcycle_id', 'interval_hours'] }]
  );

  await createTableIfMissing(
    queryInterface,
    'compatible_hardware_items',
    {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: Sequelize.STRING(150), allowNull: false },
      category: { type: Sequelize.STRING(80), allowNull: false },
      brand: { type: Sequelize.STRING(80), allowNull: false },
      sku: { type: Sequelize.STRING(80), allowNull: false },
      price_usd: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      price_crc: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      compatible_brands: { type: Sequelize.JSON, allowNull: true },
      specs: { type: Sequelize.JSON, allowNull: true },
      image_url: { type: Sequelize.STRING(500), allowNull: true },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestamps,
    },
    [
      { name: 'uq_hardware_sku', fields: ['sku'], unique: true },
      { name: 'idx_hardware_category_active', fields: ['category', 'is_active'] },
    ]
  );
}

export async function down({ queryInterface }) {
  for (const tbl of [
    'compatible_hardware_items',
    'motorcycle_maintenance_plans',
    'motor_hour_readings',
    'hour_meter_devices',
    'payment_transactions',
    'loyalty_service_logs',
    'loyalty_accounts',
    'phone_otp_codes',
  ]) {
    await queryInterface.dropTable(tbl);
  }
}
