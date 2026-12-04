async function addColumnIfMissing(queryInterface, tableName, columnName, definition) {
  const cols = await queryInterface.describeTable(tableName);
  if (!cols[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

export async function up({ queryInterface, Sequelize }) {
  const tables = await queryInterface.showAllTables();
  const normalizedTables = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );

  if (!normalizedTables.has('order_items')) {
    await queryInterface.createTable('order_items', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      order_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'orders',
          key: 'id',
        },
        onDelete: 'CASCADE',
      },
      oem_part_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'oem_parts',
          key: 'id',
        },
        onDelete: 'SET NULL',
      },
      inventory_item_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'workshop_inventories',
          key: 'id',
        },
        onDelete: 'SET NULL',
      },
      part_name: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      oem_code: {
        type: Sequelize.STRING(80),
        allowNull: true,
      },
      quantity: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      unit_price_usd: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      unit_price_crc: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: false,
      },
      subtotal_usd: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      subtotal_crc: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('order_items', ['order_id'], {
      name: 'idx_order_items_order',
    });
    await queryInterface.addIndex('order_items', ['oem_part_id'], {
      name: 'idx_order_items_part',
    });
  }

  await addColumnIfMissing(queryInterface, 'orders', 'tracking_number', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'orders', 'carrier_name', {
    type: Sequelize.STRING(100),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'orders', 'delivered_at', {
    type: Sequelize.DATE,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'orders', 'delivery_confirmed_by_buyer', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });
  await addColumnIfMissing(queryInterface, 'orders', 'delivery_address_snapshot', {
    type: Sequelize.TEXT,
    allowNull: true,
  });

  await addColumnIfMissing(queryInterface, 'order_tracking_events', 'status', {
    type: Sequelize.STRING(60),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'order_tracking_events', 'title', {
    type: Sequelize.STRING(180),
    allowNull: true,
  });
}

export async function down({ queryInterface }) {
  const evtCols = await queryInterface.describeTable('order_tracking_events');
  if (evtCols.title) await queryInterface.removeColumn('order_tracking_events', 'title');
  if (evtCols.status) await queryInterface.removeColumn('order_tracking_events', 'status');

  const ordCols = await queryInterface.describeTable('orders');
  if (ordCols.delivery_address_snapshot) {
    await queryInterface.removeColumn('orders', 'delivery_address_snapshot');
  }
  if (ordCols.delivery_confirmed_by_buyer) {
    await queryInterface.removeColumn('orders', 'delivery_confirmed_by_buyer');
  }
  if (ordCols.delivered_at) await queryInterface.removeColumn('orders', 'delivered_at');
  if (ordCols.carrier_name) await queryInterface.removeColumn('orders', 'carrier_name');
  if (ordCols.tracking_number) await queryInterface.removeColumn('orders', 'tracking_number');

  const tables = await queryInterface.showAllTables();
  const normalizedTables = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );
  if (normalizedTables.has('order_items')) {
    await queryInterface.dropTable('order_items');
  }
}
