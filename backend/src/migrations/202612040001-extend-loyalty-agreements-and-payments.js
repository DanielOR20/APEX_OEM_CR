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
  const exists = indexes.some((ix) => ix.name === options.name);
  if (!exists) {
    await queryInterface.addIndex(tableName, fields, options);
    return true;
  }
  return false;
}

export async function up({ queryInterface, Sequelize }) {
  // 1. Extender loyalty_service_logs con código de cupón QR/alfanumérico y liquidación administrativa
  await addColumnIfMissing(queryInterface, 'loyalty_service_logs', 'voucher_code', {
    type: Sequelize.STRING(40),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'loyalty_service_logs', 'voucher_status', {
    type: Sequelize.ENUM('issued', 'validated', 'settled', 'cancelled'),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'loyalty_service_logs', 'settled_by_admin_id', {
    type: Sequelize.INTEGER,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'loyalty_service_logs', 'settled_at', {
    type: Sequelize.DATE,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'loyalty_service_logs', 'settlement_amount_crc', {
    type: Sequelize.DECIMAL(12, 2),
    allowNull: true,
  });

  await addIndexIfMissing(queryInterface, 'loyalty_service_logs', ['voucher_code'], {
    name: 'uq_loyalty_voucher_code',
    unique: true,
  });

  // 2. Extender workshops con tarifa de reembolso por convenio y fecha de convenio
  await addColumnIfMissing(queryInterface, 'workshops', 'loyalty_reimbursement_crc', {
    type: Sequelize.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 25000.0,
  });
  await addColumnIfMissing(queryInterface, 'workshops', 'agreement_signed_at', {
    type: Sequelize.DATE,
    allowNull: true,
  });

  // 3. Extender orders con método y estado de pago
  await addColumnIfMissing(queryInterface, 'orders', 'payment_method', {
    type: Sequelize.ENUM('card', 'paypal', 'cash_on_delivery'),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'orders', 'payment_status', {
    type: Sequelize.ENUM('pending', 'authorized', 'paid', 'failed', 'refunded'),
    allowNull: true,
  });

  // 4. Permitir order_id nullable en payment_transactions para intenciones PayPal previas a captura
  const ptCols = await queryInterface.describeTable('payment_transactions').catch(() => null);
  if (ptCols?.order_id && ptCols.order_id.allowNull === false) {
    await queryInterface.changeColumn('payment_transactions', 'order_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
  }
}

export async function down({ queryInterface, Sequelize }) {
  const ptCols = await queryInterface.describeTable('payment_transactions').catch(() => null);
  if (ptCols?.order_id) {
    await queryInterface.changeColumn('payment_transactions', 'order_id', {
      type: Sequelize.INTEGER,
      allowNull: false,
    }).catch(() => {});
  }

  for (const [table, column] of [
    ['orders', 'payment_status'],
    ['orders', 'payment_method'],
    ['workshops', 'agreement_signed_at'],
    ['workshops', 'loyalty_reimbursement_crc'],
    ['loyalty_service_logs', 'settlement_amount_crc'],
    ['loyalty_service_logs', 'settled_at'],
    ['loyalty_service_logs', 'settled_by_admin_id'],
    ['loyalty_service_logs', 'voucher_status'],
    ['loyalty_service_logs', 'voucher_code'],
  ]) {
    const cols = await queryInterface.describeTable(table).catch(() => ({}));
    if (cols[column]) {
      await queryInterface.removeColumn(table, column);
    }
  }
  void Sequelize;
}
