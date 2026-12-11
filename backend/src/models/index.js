import { sequelize } from '../config/database.js';
import { Role } from './Role.js';
import { User } from './User.js';
import { LegalPolicy } from './LegalPolicy.js';
import { UserConsent } from './UserConsent.js';
import { DataDeletionRequest } from './DataDeletionRequest.js';
import { Workshop } from './Workshop.js';
import { MotorcycleCatalog } from './MotorcycleCatalog.js';
import { UserGarage } from './UserGarage.js';
import { Model3DAsset } from './Model3DAsset.js';
import { OemPart } from './OemPart.js';
import { WorkshopInventory } from './WorkshopInventory.js';
import { PartRequest } from './PartRequest.js';
import { WorkshopQuote } from './WorkshopQuote.js';
import { Order } from './Order.js';
import { OrderItem } from './OrderItem.js';
import { OrderTrackingEvent } from './OrderTrackingEvent.js';
import { WarrantyClaim } from './WarrantyClaim.js';
import { ExchangeRateLog } from './ExchangeRateLog.js';
import { AiExecutionLog } from './AiExecutionLog.js';
import { AuditLog } from './AuditLog.js';
import { WishlistAlert } from './WishlistAlert.js';
import { MaintenanceKit } from './MaintenanceKit.js';
import { RevokedToken } from './RevokedToken.js';
import { PasswordResetToken } from './PasswordResetToken.js';
import { PhoneOtpCode } from './PhoneOtpCode.js';
import { LoyaltyAccount } from './LoyaltyAccount.js';
import { LoyaltyServiceLog } from './LoyaltyServiceLog.js';
import { PaymentTransaction } from './PaymentTransaction.js';
import { HourMeterDevice } from './HourMeterDevice.js';
import { MotorHourReading } from './MotorHourReading.js';
import { MotorcycleMaintenancePlan } from './MotorcycleMaintenancePlan.js';
import { CompatibleHardwareItem } from './CompatibleHardwareItem.js';
import { ExternalSupplierSource } from './ExternalSupplierSource.js';
import { CrmLead } from './CrmLead.js';

// --- Roles Normalizados ---
Role.hasMany(User, { foreignKey: 'role_id', as: 'users', onDelete: 'RESTRICT' });
User.belongsTo(Role, { foreignKey: 'role_id', as: 'roleRecord' });

// --- Privacidad, Consentimientos, Sesiones y Derechos ARCO ---
User.hasMany(UserConsent, { foreignKey: 'user_id', as: 'consents', onDelete: 'CASCADE' });
UserConsent.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

LegalPolicy.hasMany(UserConsent, { foreignKey: 'policy_id', as: 'consents', onDelete: 'RESTRICT' });
UserConsent.belongsTo(LegalPolicy, { foreignKey: 'policy_id', as: 'policy' });

User.hasMany(DataDeletionRequest, { foreignKey: 'user_id', as: 'deletionRequests', onDelete: 'CASCADE' });
DataDeletionRequest.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasMany(DataDeletionRequest, { foreignKey: 'processed_by', as: 'processedDeletionRequests', onDelete: 'SET NULL' });
DataDeletionRequest.belongsTo(User, { foreignKey: 'processed_by', as: 'processor' });

User.hasMany(RevokedToken, { foreignKey: 'user_id', as: 'revokedTokens', onDelete: 'CASCADE' });
RevokedToken.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasMany(PasswordResetToken, { foreignKey: 'user_id', as: 'passwordResetTokens', onDelete: 'CASCADE' });
PasswordResetToken.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// --- Talleres Colaboradores ---
User.hasOne(Workshop, { foreignKey: 'user_id', as: 'workshop', onDelete: 'CASCADE' });
Workshop.belongsTo(User, { foreignKey: 'user_id', as: 'owner' });

// --- Catálogo de Motocicletas, Garaje, Kits y Modelos 3D ---
User.hasMany(UserGarage, { foreignKey: 'user_id', as: 'garageVehicles', onDelete: 'CASCADE' });
UserGarage.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

MotorcycleCatalog.hasMany(UserGarage, { foreignKey: 'motorcycle_id', as: 'garageEntries', onDelete: 'RESTRICT' });
UserGarage.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

MotorcycleCatalog.hasMany(Model3DAsset, { foreignKey: 'motorcycle_id', as: 'models3D', onDelete: 'CASCADE' });
Model3DAsset.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

MotorcycleCatalog.hasMany(MaintenanceKit, { foreignKey: 'motorcycle_id', as: 'maintenanceKits', onDelete: 'CASCADE' });
MaintenanceKit.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

// --- Repuestos OEM, Lista de Deseos e Inventario de Talleres ---
MotorcycleCatalog.hasMany(OemPart, { foreignKey: 'motorcycle_id', as: 'oemParts', onDelete: 'CASCADE' });
OemPart.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

Model3DAsset.hasMany(OemPart, { foreignKey: 'model_3d_id', as: 'oemParts', onDelete: 'SET NULL' });
OemPart.belongsTo(Model3DAsset, { foreignKey: 'model_3d_id', as: 'model3DAsset' });

User.hasMany(WishlistAlert, { foreignKey: 'user_id', as: 'wishlistAlerts', onDelete: 'CASCADE' });
WishlistAlert.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

OemPart.hasMany(WishlistAlert, { foreignKey: 'oem_part_id', as: 'wishlistAlerts', onDelete: 'CASCADE' });
WishlistAlert.belongsTo(OemPart, { foreignKey: 'oem_part_id', as: 'oemPart' });

Workshop.hasMany(WorkshopInventory, { foreignKey: 'workshop_id', as: 'inventoryItems', onDelete: 'CASCADE' });
WorkshopInventory.belongsTo(Workshop, { foreignKey: 'workshop_id', as: 'workshop' });

OemPart.hasMany(WorkshopInventory, { foreignKey: 'oem_part_id', as: 'workshopOffers', onDelete: 'CASCADE' });
WorkshopInventory.belongsTo(OemPart, { foreignKey: 'oem_part_id', as: 'oemPart' });

// --- Solicitudes de Repuestos y Cotizaciones ---
User.hasMany(PartRequest, { foreignKey: 'buyer_id', as: 'partRequests', onDelete: 'CASCADE' });
PartRequest.belongsTo(User, { foreignKey: 'buyer_id', as: 'buyer' });

MotorcycleCatalog.hasMany(PartRequest, { foreignKey: 'motorcycle_id', as: 'partRequests', onDelete: 'RESTRICT' });
PartRequest.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

PartRequest.hasMany(WorkshopQuote, { foreignKey: 'request_id', as: 'quotes', onDelete: 'CASCADE' });
WorkshopQuote.belongsTo(PartRequest, { foreignKey: 'request_id', as: 'partRequest' });

Workshop.hasMany(WorkshopQuote, { foreignKey: 'workshop_id', as: 'quotes', onDelete: 'CASCADE' });
WorkshopQuote.belongsTo(Workshop, { foreignKey: 'workshop_id', as: 'workshop' });

// --- Órdenes, Logística y Garantías ---
User.hasMany(Order, { foreignKey: 'buyer_id', as: 'orders', onDelete: 'RESTRICT' });
Order.belongsTo(User, { foreignKey: 'buyer_id', as: 'buyer' });

Workshop.hasMany(Order, { foreignKey: 'workshop_id', as: 'orders', onDelete: 'RESTRICT' });
Order.belongsTo(Workshop, { foreignKey: 'workshop_id', as: 'workshop' });

OemPart.hasMany(Order, { foreignKey: 'oem_part_id', as: 'orders', onDelete: 'SET NULL' });
Order.belongsTo(OemPart, { foreignKey: 'oem_part_id', as: 'oemPart' });

WorkshopQuote.hasOne(Order, { foreignKey: 'quote_id', as: 'order', onDelete: 'SET NULL' });
Order.belongsTo(WorkshopQuote, { foreignKey: 'quote_id', as: 'quote' });

Order.hasMany(OrderTrackingEvent, { foreignKey: 'order_id', as: 'trackingEvents', onDelete: 'CASCADE' });
OrderTrackingEvent.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

Order.hasMany(OrderItem, { foreignKey: 'order_id', as: 'items', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
OemPart.hasMany(OrderItem, { foreignKey: 'oem_part_id', as: 'orderItems', onDelete: 'SET NULL' });
OrderItem.belongsTo(OemPart, { foreignKey: 'oem_part_id', as: 'oemPart' });
WorkshopInventory.hasMany(OrderItem, { foreignKey: 'inventory_item_id', as: 'orderItems', onDelete: 'SET NULL' });
OrderItem.belongsTo(WorkshopInventory, { foreignKey: 'inventory_item_id', as: 'inventoryItem' });

User.hasMany(OrderTrackingEvent, { foreignKey: 'updated_by', as: 'trackingUpdates', onDelete: 'SET NULL' });
OrderTrackingEvent.belongsTo(User, { foreignKey: 'updated_by', as: 'updater' });

Order.hasMany(WarrantyClaim, { foreignKey: 'order_id', as: 'warrantyClaims', onDelete: 'CASCADE' });
WarrantyClaim.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

User.hasMany(WarrantyClaim, { foreignKey: 'buyer_id', as: 'warrantyClaims', onDelete: 'RESTRICT' });
WarrantyClaim.belongsTo(User, { foreignKey: 'buyer_id', as: 'buyer' });

Workshop.hasMany(WarrantyClaim, { foreignKey: 'workshop_id', as: 'warrantyClaims', onDelete: 'RESTRICT' });
WarrantyClaim.belongsTo(Workshop, { foreignKey: 'workshop_id', as: 'workshop' });

// --- Trazabilidad IA y Auditoría ---
User.hasMany(AiExecutionLog, { foreignKey: 'user_id', as: 'aiExecutions', onDelete: 'SET NULL' });
AiExecutionLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasMany(AuditLog, { foreignKey: 'actor_id', as: 'auditLogs', onDelete: 'SET NULL' });
AuditLog.belongsTo(User, { foreignKey: 'actor_id', as: 'actor' });

// --- Lealtad, Pagos y Telemetría de Horómetros ---
User.hasMany(LoyaltyAccount, { foreignKey: 'user_id', as: 'loyaltyAccounts', onDelete: 'CASCADE' });
LoyaltyAccount.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
MotorcycleCatalog.hasMany(LoyaltyAccount, { foreignKey: 'motorcycle_id', as: 'loyaltyAccounts', onDelete: 'SET NULL' });
LoyaltyAccount.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

LoyaltyAccount.hasMany(LoyaltyServiceLog, { foreignKey: 'loyalty_account_id', as: 'serviceLogs', onDelete: 'CASCADE' });
LoyaltyServiceLog.belongsTo(LoyaltyAccount, { foreignKey: 'loyalty_account_id', as: 'account' });
User.hasMany(LoyaltyServiceLog, { foreignKey: 'user_id', as: 'loyaltyLogs', onDelete: 'CASCADE' });
LoyaltyServiceLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Workshop.hasMany(LoyaltyServiceLog, { foreignKey: 'workshop_id', as: 'loyaltyServices', onDelete: 'SET NULL' });
LoyaltyServiceLog.belongsTo(Workshop, { foreignKey: 'workshop_id', as: 'workshop' });

Order.hasMany(PaymentTransaction, { foreignKey: 'order_id', as: 'paymentTransactions', onDelete: 'CASCADE' });
PaymentTransaction.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
User.hasMany(PaymentTransaction, { foreignKey: 'user_id', as: 'paymentTransactions', onDelete: 'RESTRICT' });
PaymentTransaction.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasMany(HourMeterDevice, { foreignKey: 'user_id', as: 'hourMeters', onDelete: 'CASCADE' });
HourMeterDevice.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
MotorcycleCatalog.hasMany(HourMeterDevice, { foreignKey: 'motorcycle_id', as: 'hourMeters', onDelete: 'CASCADE' });
HourMeterDevice.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

HourMeterDevice.hasMany(MotorHourReading, { foreignKey: 'device_id', as: 'readings', onDelete: 'CASCADE' });
MotorHourReading.belongsTo(HourMeterDevice, { foreignKey: 'device_id', as: 'device' });
MotorcycleCatalog.hasMany(MotorcycleMaintenancePlan, { foreignKey: 'motorcycle_id', as: 'maintenancePlans', onDelete: 'CASCADE' });
MotorcycleMaintenancePlan.belongsTo(MotorcycleCatalog, { foreignKey: 'motorcycle_id', as: 'motorcycle' });

// --- CRM y Postventa MX/Enduro ---
User.hasMany(CrmLead, { foreignKey: 'user_id', as: 'crmLeads', onDelete: 'SET NULL' });
CrmLead.belongsTo(User, { foreignKey: 'user_id', as: 'user', onDelete: 'SET NULL' });

export const models = {
  Role,
  User,
  LegalPolicy,
  UserConsent,
  DataDeletionRequest,
  Workshop,
  MotorcycleCatalog,
  UserGarage,
  Model3DAsset,
  OemPart,
  WorkshopInventory,
  PartRequest,
  WorkshopQuote,
  Order,
  OrderItem,
  OrderTrackingEvent,
  WarrantyClaim,
  ExchangeRateLog,
  AiExecutionLog,
  AuditLog,
  WishlistAlert,
  MaintenanceKit,
  RevokedToken,
  PasswordResetToken,
  PhoneOtpCode,
  LoyaltyAccount,
  LoyaltyServiceLog,
  PaymentTransaction,
  HourMeterDevice,
  MotorHourReading,
  MotorcycleMaintenancePlan,
  CompatibleHardwareItem,
  ExternalSupplierSource,
  CrmLead,
};

export {
  sequelize,
  Role,
  User,
  LegalPolicy,
  UserConsent,
  DataDeletionRequest,
  Workshop,
  MotorcycleCatalog,
  UserGarage,
  Model3DAsset,
  OemPart,
  WorkshopInventory,
  PartRequest,
  WorkshopQuote,
  Order,
  OrderItem,
  OrderTrackingEvent,
  WarrantyClaim,
  ExchangeRateLog,
  AiExecutionLog,
  AuditLog,
  WishlistAlert,
  MaintenanceKit,
  RevokedToken,
  PasswordResetToken,
  PhoneOtpCode,
  LoyaltyAccount,
  LoyaltyServiceLog,
  PaymentTransaction,
  HourMeterDevice,
  MotorHourReading,
  MotorcycleMaintenancePlan,
  CompatibleHardwareItem,
  ExternalSupplierSource,
  CrmLead,
};

export default models;
