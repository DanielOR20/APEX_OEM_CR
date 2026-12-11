import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jest } from '@jest/globals';
import { models, sequelize } from '../models/index.js';
import { ROLE_DEFINITIONS } from '../models/Role.js';
import * as migRoles from '../migrations/202612110001-create-roles-and-link-users.js';
import {
  USER_ROLES,
  AI_EXECUTION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
} from '../config/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('Sequelize Models and Associations', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('registers all 34 domain models in Sequelize', () => {
    const expectedModels = [
      'Role',
      'User',
      'LegalPolicy',
      'UserConsent',
      'DataDeletionRequest',
      'Workshop',
      'MotorcycleCatalog',
      'UserGarage',
      'Model3DAsset',
      'OemPart',
      'WorkshopInventory',
      'PartRequest',
      'WorkshopQuote',
      'Order',
      'OrderItem',
      'OrderTrackingEvent',
      'WarrantyClaim',
      'ExchangeRateLog',
      'AiExecutionLog',
      'AuditLog',
      'WishlistAlert',
      'MaintenanceKit',
      'RevokedToken',
      'PasswordResetToken',
      'PhoneOtpCode',
      'LoyaltyAccount',
      'LoyaltyServiceLog',
      'PaymentTransaction',
      'HourMeterDevice',
      'MotorHourReading',
      'MotorcycleMaintenancePlan',
      'CompatibleHardwareItem',
      'ExternalSupplierSource',
      'CrmLead',
    ];

    expect(Object.keys(models)).toHaveLength(34);
    for (const modelName of expectedModels) {
      expect(models[modelName]).toBeDefined();
      expect(sequelize.models[modelName]).toBeDefined();
    }
  });

  test('defines expected ENUMs on User, WorkshopInventory, Order, and AiExecutionLog', () => {
    expect(models.User.rawAttributes.role.values).toEqual(Object.values(USER_ROLES));
    expect(models.User.rawAttributes.role_id).toBeDefined();
    expect(models.Role.rawAttributes.code).toBeDefined();
    expect(models.WorkshopInventory.rawAttributes.moderation_status.values).toEqual(
      Object.values(MODERATION_STATUSES)
    );
    expect(models.Order.rawAttributes.status.values).toEqual(Object.values(ORDER_STATUSES));
    expect(models.AiExecutionLog.rawAttributes.status.values).toEqual(
      Object.values(AI_EXECUTION_STATUSES)
    );
  });

  test('configures bidirectional associations across core entities', () => {
    expect(models.Role.associations.users).toBeDefined();
    expect(models.User.associations.roleRecord).toBeDefined();
    expect(models.User.associations.workshop).toBeDefined();
    expect(models.User.associations.consents).toBeDefined();
    expect(models.User.associations.garageVehicles).toBeDefined();
    expect(models.User.associations.wishlistAlerts).toBeDefined();
    expect(models.User.associations.revokedTokens).toBeDefined();
    expect(models.User.associations.passwordResetTokens).toBeDefined();
    expect(models.Workshop.associations.owner).toBeDefined();
    expect(models.Workshop.associations.inventoryItems).toBeDefined();
    expect(models.MotorcycleCatalog.associations.oemParts).toBeDefined();
    expect(models.MotorcycleCatalog.associations.models3D).toBeDefined();
    expect(models.MotorcycleCatalog.associations.maintenanceKits).toBeDefined();
    expect(models.OemPart.associations.workshopOffers).toBeDefined();
    expect(models.OemPart.associations.wishlistAlerts).toBeDefined();
    expect(models.PartRequest.associations.quotes).toBeDefined();
    expect(models.Order.associations.items).toBeDefined();
    expect(models.Order.associations.trackingEvents).toBeDefined();
    expect(models.Order.associations.warrantyClaims).toBeDefined();
    expect(models.User.associations.crmLeads).toBeDefined();
    expect(models.CrmLead.associations.user).toBeDefined();
  });

  test('migración 202612110001 crea roles y vincula role_id idempotente, y docs legales cubren Ley 8968 completa', async () => {
    const createTable = jest.fn(async () => {});
    const addIndex = jest.fn(async () => {});
    const addColumn = jest.fn(async () => {});
    const roleFindOrCreateSpy = jest
      .spyOn(models.Role, 'findOrCreate')
      .mockImplementation(async ({ where, defaults }) => [
        { id: ROLE_DEFINITIONS.findIndex((r) => r.code === where.code) + 1, ...defaults },
        true,
      ]);
    const userUpdateSpy = jest.spyOn(models.User, 'update').mockResolvedValue([1]);

    try {
      await migRoles.up({
        queryInterface: {
          showAllTables: jest.fn(async () => ['users']),
          createTable,
          addIndex,
          describeTable: jest.fn(async () => ({ id: {}, email: {}, role: {} })),
          addColumn,
        },
        Sequelize: sequelize.Sequelize,
      });

      expect(createTable).toHaveBeenCalledTimes(1);
      expect(createTable.mock.calls[0][0]).toBe('roles');
      expect(addColumn).toHaveBeenCalledWith(
        'users',
        'role_id',
        expect.objectContaining({ allowNull: true })
      );
      expect(roleFindOrCreateSpy).toHaveBeenCalledTimes(4);
      expect(userUpdateSpy).toHaveBeenCalledTimes(4);
    } finally {
      roleFindOrCreateSpy.mockRestore();
      userUpdateSpy.mockRestore();
    }

    const privacyMd = fs.readFileSync(
      path.resolve(__dirname, '../../../docs/legal/politica_privacidad_ley8968.md'),
      'utf8'
    );
    expect(privacyMd).toContain('AES-256-GCM');
    expect(privacyMd).toContain('OpenRouter');
    expect(privacyMd).toContain('BCCR');
    expect(privacyMd).toContain('ARCO');

    const termsMd = fs.readFileSync(
      path.resolve(__dirname, '../../../docs/legal/terminos_condiciones_ia.md'),
      'utf8'
    );
    expect(termsMd).toContain('17 agentes');
    expect(termsMd).toContain('Human-in-the-Loop');
  });
});
