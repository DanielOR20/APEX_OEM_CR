import { models, sequelize } from '../models/index.js';
import {
  USER_ROLES,
  AI_EXECUTION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
} from '../config/constants.js';

describe('Sequelize Models and Associations', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('registers all 32 domain models in Sequelize', () => {
    const expectedModels = [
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

    expect(Object.keys(models)).toHaveLength(33);
    for (const modelName of expectedModels) {
      expect(models[modelName]).toBeDefined();
      expect(sequelize.models[modelName]).toBeDefined();
    }
  });

  test('defines expected ENUMs on User, WorkshopInventory, Order, and AiExecutionLog', () => {
    expect(models.User.rawAttributes.role.values).toEqual(Object.values(USER_ROLES));
    expect(models.WorkshopInventory.rawAttributes.moderation_status.values).toEqual(
      Object.values(MODERATION_STATUSES)
    );
    expect(models.Order.rawAttributes.status.values).toEqual(Object.values(ORDER_STATUSES));
    expect(models.AiExecutionLog.rawAttributes.status.values).toEqual(
      Object.values(AI_EXECUTION_STATUSES)
    );
  });

  test('configures bidirectional associations across core entities', () => {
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
});
