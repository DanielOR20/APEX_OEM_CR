async function addColumnIfMissing(queryInterface, tableName, columnName, definition) {
  const cols = await queryInterface.describeTable(tableName);
  if (!cols[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

async function addIndexIfMissing(queryInterface, tableName, fields, options) {
  const indexes = await queryInterface.showIndex(tableName);
  if (!indexes.some((ix) => ix.name === options.name)) {
    await queryInterface.addIndex(tableName, fields, options);
    return true;
  }
  return false;
}

export async function up({ queryInterface, Sequelize }) {
  await addColumnIfMissing(queryInterface, 'user_garages', 'total_engine_hours', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: false,
    defaultValue: 0.0,
  });
  await addColumnIfMissing(queryInterface, 'user_garages', 'hours_offset', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: false,
    defaultValue: 0.0,
  });

  await addColumnIfMissing(queryInterface, 'hour_meter_devices', 'manufacturer', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'hour_meter_devices', 'connection_type', {
    type: Sequelize.STRING(60),
    allowNull: false,
    defaultValue: 'ble_gatt',
  });
  await addColumnIfMissing(queryInterface, 'hour_meter_devices', 'hours_offset', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: false,
    defaultValue: 0.0,
  });

  // Permite lecturas manuales sin dispositivo físico y agrega campos del Protocol Adapter
  await queryInterface.changeColumn('motor_hour_readings', 'device_id', {
    type: Sequelize.INTEGER,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'device_serial', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'manufacturer', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'model', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'raw_reading_hours', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'hours_offset_applied', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: false,
    defaultValue: 0.0,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'capture_method', {
    type: Sequelize.ENUM('automatic_ble', 'adapter_esp32', 'manual'),
    allowNull: false,
    defaultValue: 'manual',
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'connection_type', {
    type: Sequelize.STRING(60),
    allowNull: false,
    defaultValue: 'manual_entry',
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'idempotency_key', {
    type: Sequelize.STRING(120),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'status', {
    type: Sequelize.ENUM('verified', 'flagged_anomaly', 'corrected'),
    allowNull: false,
    defaultValue: 'verified',
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'anomaly_reason', {
    type: Sequelize.TEXT,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motor_hour_readings', 'evidence_url', {
    type: Sequelize.STRING(500),
    allowNull: true,
  });
  await addIndexIfMissing(queryInterface, 'motor_hour_readings', ['idempotency_key'], {
    name: 'uq_motor_reading_idempotency',
    unique: true,
  });

  await addColumnIfMissing(queryInterface, 'motorcycle_maintenance_plans', 'user_id', {
    type: Sequelize.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
  });
  await addColumnIfMissing(queryInterface, 'motorcycle_maintenance_plans', 'service_key', {
    type: Sequelize.STRING(60),
    allowNull: true,
  });
  await queryInterface.changeColumn('motorcycle_maintenance_plans', 'interval_hours', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: false,
  });
  await addColumnIfMissing(queryInterface, 'motorcycle_maintenance_plans', 'last_service_hours', {
    type: Sequelize.DECIMAL(8, 2),
    allowNull: false,
    defaultValue: 0.0,
  });
  await addColumnIfMissing(queryInterface, 'motorcycle_maintenance_plans', 'last_service_at', {
    type: Sequelize.DATE,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'motorcycle_maintenance_plans', 'warning_threshold_pct', {
    type: Sequelize.INTEGER,
    allowNull: false,
    defaultValue: 85,
  });
  await addColumnIfMissing(queryInterface, 'motorcycle_maintenance_plans', 'is_active', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  });

  await addColumnIfMissing(queryInterface, 'compatible_hardware_items', 'manufacturer', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'compatible_hardware_items', 'protocol', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'compatible_hardware_items', 'supported_os', {
    type: Sequelize.JSON,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'compatible_hardware_items', 'certification_level', {
    type: Sequelize.ENUM(
      'Certificado en Laboratorio',
      'Protocolo Abierto',
      'Requiere Adaptador'
    ),
    allowNull: false,
    defaultValue: 'Certificado en Laboratorio',
  });
  await addColumnIfMissing(queryInterface, 'compatible_hardware_items', 'test_report', {
    type: Sequelize.TEXT,
    allowNull: true,
  });
}

export async function down({ queryInterface }) {
  const dropCols = async (table, cols) => {
    const existing = await queryInterface.describeTable(table);
    for (const c of cols) {
      if (existing[c]) await queryInterface.removeColumn(table, c);
    }
  };

  await dropCols('compatible_hardware_items', [
    'test_report',
    'certification_level',
    'supported_os',
    'protocol',
    'manufacturer',
  ]);
  await dropCols('motorcycle_maintenance_plans', [
    'is_active',
    'warning_threshold_pct',
    'last_service_at',
    'last_service_hours',
    'service_key',
    'user_id',
  ]);
  await dropCols('motor_hour_readings', [
    'evidence_url',
    'anomaly_reason',
    'status',
    'idempotency_key',
    'connection_type',
    'capture_method',
    'hours_offset_applied',
    'raw_reading_hours',
    'model',
    'manufacturer',
    'device_serial',
  ]);
  await dropCols('hour_meter_devices', ['hours_offset', 'connection_type', 'manufacturer']);
  await dropCols('user_garages', ['hours_offset', 'total_engine_hours']);
}
