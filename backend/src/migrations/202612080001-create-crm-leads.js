/**
 * Migración idempotente para crear la tabla `crm_leads` (Módulo CRM y Postventa MX/Enduro).
 */
export async function up({ queryInterface, Sequelize }) {
  const tables = await queryInterface.showAllTables();
  const normalized = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );

  if (!normalized.has('crm_leads')) {
    await queryInterface.createTable('crm_leads', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      contact_name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      contact_email: {
        type: Sequelize.STRING(150),
        allowNull: true,
      },
      contact_phone: {
        type: Sequelize.STRING(40),
        allowNull: true,
      },
      customer_type: {
        type: Sequelize.ENUM('rider', 'workshop'),
        allowNull: false,
        defaultValue: 'rider',
      },
      motorcycle_summary: {
        type: Sequelize.STRING(220),
        allowNull: false,
      },
      pipeline_stage: {
        type: Sequelize.ENUM(
          'nuevo',
          'cotizado',
          'seguimiento_whatsapp',
          'cerrado_ganado',
          'postventa_horometro'
        ),
        allowNull: false,
        defaultValue: 'nuevo',
      },
      priority: {
        type: Sequelize.ENUM('alta', 'media', 'baja'),
        allowNull: false,
        defaultValue: 'media',
      },
      estimated_value_usd: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0.0,
      },
      next_action: {
        type: Sequelize.STRING(240),
        allowNull: false,
      },
      next_contact_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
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
    });

    await queryInterface.addIndex('crm_leads', ['pipeline_stage'], {
      name: 'idx_crm_leads_stage',
    });
    await queryInterface.addIndex('crm_leads', ['user_id'], {
      name: 'idx_crm_leads_user_id',
    });
    await queryInterface.addIndex('crm_leads', ['priority'], {
      name: 'idx_crm_leads_priority',
    });
  }
}

export async function down({ queryInterface }) {
  const tables = await queryInterface.showAllTables();
  const normalized = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );

  if (normalized.has('crm_leads')) {
    await queryInterface.dropTable('crm_leads');
  }
}
