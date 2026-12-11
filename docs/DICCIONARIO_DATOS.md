# Diccionario de Datos — APEX OEM CR (MySQL 8 / Sequelize ORM)

**Motor de Base de Datos:** MySQL 8 (`InnoDB`, `utf8mb4`)  
**ORM:** Sequelize v6 (`underscored: true`, timestamps `created_at` / `updated_at`)  
**Total de Entidades:** 34 tablas verificadas en `backend/src/models/index.js`

---

## 1. Identidad, Roles y Gobernanza Ley N.° 8968

### 1.1 `roles` (Modelo `Role`)
Catálogo normalizado de roles RBAC del sistema.
| Columna | Tipo | Restricciones | Descripción y Reglas de Negocio |
|---|---|---|---|
| `id` | `INTEGER` | PK, `AUTO_INCREMENT` | Identificador único del rol. |
| `code` | `STRING(40)` | `NOT NULL`, `UNIQUE` (`uq_roles_code`) | Código técnico: `comprador`, `colaborador`, `admin`, `auditor`. |
| `name` | `STRING(100)` | `NOT NULL` | Nombre legible del perfil operativo. |
| `description` | `TEXT` | `NULL` | Descripción funcional del rol. |
| `permissions_json` | `JSON` | `NOT NULL` | Arreglo de permisos base declarativos asignados al rol. |

### 1.2 `users` (Modelo `User`)
Cuentas de usuarios con aislamiento de credenciales (`defaultScope` excluye `password_hash`) y cifrado AES-256-GCM en campos PII críticos.
| Columna | Tipo | Restricciones | Descripción y Reglas de Negocio |
|---|---|---|---|
| `id` | `INTEGER` | PK, `AUTO_INCREMENT` | Identificador del usuario. |
| `role_id` | `INTEGER` | `NULL`, FK -> `roles.id` (`ON DELETE SET NULL`) | Referencia normalizada al catálogo `roles`. |
| `full_name` | `STRING(150)` | `NOT NULL` | Nombre completo; anonimizado tras baja ARCO. |
| `email` | `STRING(150)` | `NOT NULL`, `UNIQUE` (`uq_users_email`) | Correo de acceso en minúsculas. |
| `phone` | `STRING(30)` | `NULL`, `UNIQUE` (`uq_users_phone`) | Teléfono Costa Rica (`+506 XXXX-XXXX`). |
| `phone_verified` | `BOOLEAN` | `NOT NULL`, `DEFAULT false` | Protegido en servidor; verificado vía OTP `+506`. |
| `google_id` | `STRING(120)` | `NULL`, `UNIQUE` (`uq_users_google_id`) | Identificador `sub` verificado por Google OAuth. |
| `avatar_url` | `STRING(512)` | `NULL` | Ruta de avatar bajo `/uploads/avatars/...`. |
| `national_id` | `STRING(255)` | `NULL` | Cédula física o jurídica cifrada en reposo con `AES-256-GCM` (`enc:v1:`). |
| `province`, `canton`, `district` | `STRING(80)` | `NULL` | Ubicación geográfica oficial en Costa Rica. |
| `exact_address` | `TEXT` | `NULL` | Señas exactas de entrega cifradas en reposo con `AES-256-GCM` (`enc:v1:`). |
| `delivery_notes` | `TEXT` | `NULL` | Indicaciones adicionales de envío. |
| `completed_orders_count` | `INTEGER` | `NOT NULL`, `DEFAULT 0` | Contador calculado en servidor de órdenes entregadas. |
| `is_trusted_customer` | `BOOLEAN` | `NOT NULL`, `DEFAULT false` | Habilita pago contra entrega (`cash_on_delivery`) al cumplir umbral (`>= 3` órdenes entregadas). |
| `password_hash` | `STRING(255)` | `NOT NULL` | Hash `bcryptjs` (12 rondas). Excluido por `defaultScope`. |
| `role` | `ENUM` | `NOT NULL`, `DEFAULT 'comprador'` | Valores: `comprador`, `colaborador`, `admin`, `auditor` (sincronizado con `role_id`). |
| `status` | `ENUM` | `NOT NULL`, `DEFAULT 'activo'` | Valores: `activo`, `pendiente`, `suspendido`, `anonimizado`. |

### 1.3 `legal_policies` (Modelo `LegalPolicy`)
Políticas normativas versionadas utilizadas en consentimientos y en el motor RAG.
| Columna | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `INTEGER` | PK, `AUTO_INCREMENT` | Identificador único. |
| `policy_type` | `ENUM` | `NOT NULL` | `privacidad`, `terminos`, `garantia`, `logistica`. |
| `version` | `STRING(30)` | `NOT NULL` | Versión única por tipo (`uq_legal_policies_type_version`). |
| `title` | `STRING(200)` | `NOT NULL` | Título oficial del documento normativo. |
| `content` | `TEXT('long')` | `NOT NULL` | Texto legal completo indexado también por `ragKnowledgeBase.js`. |
| `is_active` | `BOOLEAN` | `NOT NULL`, `DEFAULT true` | Indica si la versión se encuentra vigente. |

### 1.4 `user_consents` (Modelo `UserConsent`)
Registro inmutable de consentimientos explícitos (Ley N.° 8968).
- **PK:** `id` | **FK:** `user_id -> users.id`, `policy_id -> legal_policies.id`.
- **Columnas:** `accepted_at` (`DATE`), `ip_address` (`STRING`), `purpose` (`STRING`).

### 1.5 `data_deletion_requests` (Modelo `DataDeletionRequest`)
Solicitudes de baja/anonimización ARCO.
- **PK:** `id` | **FK:** `user_id -> users.id`, `processed_by -> users.id`.
- **Columnas:** `reason` (`TEXT`), `status` (`ENUM`: `solicitado`, `retenido_legal`, `procesado`, `rechazado`), `resolution_notes` (`TEXT`), `processed_at` (`DATE`).

### 1.6 `revoked_tokens`, `password_reset_tokens` y `phone_otp_codes`
- **`revoked_tokens`:** `id` (PK), `token_jti` (`UNIQUE`), `user_id` (FK -> `users.id`), `expires_at`, `revoked_at`. Garantiza cierre de sesión JWT inmediato.
- **`password_reset_tokens`:** `id` (PK), `user_id` (FK -> `users.id`), `code_hash` (bcrypt, excluido de `defaultScope`), `expires_at`, `used`.
- **`phone_otp_codes`:** `id` (PK), `phone`, `code_hash` (bcrypt), `attempts`, `max_attempts` (`3`), `expires_at`, `used`.

---

## 2. Talleres, Catálogo OEM, Visor 3D y Kits

### 2.1 `workshops` (Modelo `Workshop`)
Talleres colaboradores en Costa Rica verificados ante Hacienda.
- **PK:** `id` | **FK:** `user_id -> users.id`.
- **Columnas:** `business_name`, `legal_id` (`UNIQUE`), `province`, `canton`, `address`, `authorized_brands` (`JSON`), `hacienda_verified` (`BOOLEAN`), `approval_status` (`ENUM`: `pendiente`, `aprobado`, `rechazado`, `subsanar`), `admin_notes`, `rating` (`DECIMAL`), `agreement_status` (`ENUM`), `agreement_code`, `commission_rate` (`DECIMAL`), `participates_in_loyalty` (`BOOLEAN`), `loyalty_reimbursement_crc` (`DECIMAL`), `agreement_signed_at`, `exact_address`, `phone_whatsapp`.

### 2.2 `motorcycle_catalog` (Modelo `MotorcycleCatalog`)
Catálogo oficial MX y Enduro (`1988–2027`).
- **PK:** `id`
- **Columnas:** `brand`, `model`, `year`, `version`, `engine_cc`, `category`, `image_url`.

### 2.3 `user_garages` (Modelo `UserGarage`)
Garaje personal del piloto y horómetro acumulado.
- **PK:** `id` | **FK:** `user_id -> users.id`, `motorcycle_id -> motorcycle_catalog.id`.
- **Columnas:** `nickname`, `vin_optional`, `photo_url`, `total_engine_hours` (`DECIMAL`), `hours_offset` (`DECIMAL`).

### 2.4 `model_3d_assets` (Modelo `Model3DAsset`)
Archivos `.glb`/`.gltf` por motocicleta y sistema mecánico.
- **PK:** `id` | **FK:** `motorcycle_id -> motorcycle_catalog.id`.
- **Columnas:** `system_name`, `glb_url`, `version`, `is_active` (`BOOLEAN`).

### 2.5 `oem_parts` (Modelo `OemPart`)
Repuestos originales vinculados a moto y malla 3D (`mesh_node_id`).
- **PK:** `id` | **FK:** `motorcycle_id -> motorcycle_catalog.id`, `model_3d_id -> model_3d_assets.id`.
- **Columnas:** `mesh_node_id`, `system_name`, `oem_code`, `superseded_by_code`, `name`, `description`, `verification_level` (`ENUM`), `reference_usd` (`DECIMAL`), `image_url`.

### 2.6 `workshop_inventories` (Modelo `WorkshopInventory`)
Ofertas locales e importadas sujetas a moderación editorial y auditoría de precios.
- **PK:** `id` | **FK:** `workshop_id -> workshops.id`, `oem_part_id -> oem_parts.id`.
- **Columnas:** `price_crc`, `price_usd`, `stock_qty`, `availability_type` (`inmediato_cr`, `importacion_eeuu`, `importacion_europa`), `delivery_days`, `warranty_days`, `evidence_url`, `moderation_status` (`pendiente_aprobacion`, `aprobado_produccion`, `observado`, `rechazado`), `moderation_notes`.

### 2.7 `maintenance_kits` y `wishlist_alerts`
- **`maintenance_kits`:** `id` (PK), `motorcycle_id` (FK -> `motorcycle_catalog.id`), `code`, `name`, `interval_label`, `interval_hours`, `description`, `compatible_brands` (`JSON`), `year_from`, `year_to`, `discount_percent`, `oem_part_ids` (`JSON`), `items_spec` (`JSON`), `is_active`.
- **`wishlist_alerts`:** `id` (PK), `user_id` (FK -> `users.id`), `oem_part_id` (FK -> `oem_parts.id`), `target_price_usd`, `notify_local_stock`, `is_triggered`, `last_notified_at`.

---

## 3. Solicitudes, Cotizaciones, Órdenes, Pagos y Garantías

### 3.1 `part_requests` y `workshop_quotes`
- **`part_requests`:** `id` (PK), `buyer_id` (FK -> `users.id`), `motorcycle_id` (FK -> `motorcycle_catalog.id`), `requested_oem_code`, `part_name`, `description`, `urgency` (`inmediata`, `importacion`), `evidence_url`, `status`.
- **`workshop_quotes`:** `id` (PK), `request_id` (FK -> `part_requests.id`), `workshop_id` (FK -> `workshops.id`), `price_crc`, `price_usd`, `delivery_days`, `warranty_days`, `originality_declared`, `status`.

### 3.2 `orders`, `order_items` y `order_tracking_events`
- **`orders`:** `id` (PK), `order_code` (`UNIQUE`), `buyer_id` (FK -> `users.id`), `workshop_id` (FK -> `workshops.id`), `oem_part_id` (FK -> `oem_parts.id`), `quote_id` (FK -> `workshop_quotes.id`), `acquisition_mode` (`contacto_directo`, `logistica_integral`), `part_price_usd`, `freight_usd`, `customs_usd`, `delivery_usd`, `total_usd`, `total_crc`, `exchange_rate_used`, `status` (`ENUM`), `payment_method` (`ENUM`), `payment_status` (`ENUM`), `tracking_number`, `carrier_name`, `delivered_at`, `delivery_confirmed_by_buyer`, `delivery_address_snapshot`.
- **`order_items`:** `id` (PK), `order_id` (FK -> `orders.id`), `oem_part_id` (FK -> `oem_parts.id`), `inventory_item_id` (FK -> `workshop_inventories.id`), `part_name`, `oem_code`, `quantity`, `unit_price_usd`, `unit_price_crc`, `subtotal_usd`, `subtotal_crc`.
- **`order_tracking_events`:** `id` (PK), `order_id` (FK -> `orders.id`), `updated_by` (FK -> `users.id`), `milestone`, `status`, `title`, `description`, `location`, `event_date`.

### 3.3 `payment_transactions` y `warranty_claims`
- **`payment_transactions`:** `id` (PK), `order_id` (FK -> `orders.id`), `user_id` (FK -> `users.id`), `method`, `provider_reference`, `amount_usd`, `amount_crc`, `exchange_rate_bccr`, `status`, `idempotency_key` (`UNIQUE`), `raw_summary` (`JSON`).
- **`warranty_claims`:** `id` (PK), `order_id` (FK -> `orders.id`), `buyer_id` (FK -> `users.id`), `workshop_id` (FK -> `workshops.id`), `reason`, `description`, `evidence_url`, `status` (`abierto`, `en_revision`, `aprobado_reposicion`, `reembolsado`, `cerrado`), `resolution_notes`. *Nota: El Agente #9 jamás auto-cierra reclamos.*

---

## 4. Lealtad (`4 = 1 Gratis`), Telemetría, Auditoría IA/BCCR y CRM

### 4.1 `loyalty_accounts` y `loyalty_service_logs`
- **`loyalty_accounts`:** `id` (PK), `user_id` (FK -> `users.id`), `motorcycle_id` (FK -> `motorcycle_catalog.id`), `oil_change_count`, `total_services_count`, `free_vouchers_available`, `free_vouchers_redeemed`.
- **`loyalty_service_logs`:** `id` (PK), `loyalty_account_id` (FK -> `loyalty_accounts.id`), `user_id` (FK -> `users.id`), `workshop_id` (FK -> `workshops.id`), `order_id`, `service_type`, `verified_by_workshop`, `voucher_earned`, `voucher_redeemed`, `voucher_code`, `voucher_status` (`earned`, `redeemed`, `settled`), `settled_by_admin_id`, `settled_at`, `settlement_amount_crc`, `notes`, `service_date`.

### 4.2 `hour_meter_devices`, `motor_hour_readings`, `motorcycle_maintenance_plans`, `compatible_hardware_items`
- **`hour_meter_devices`:** `id` (PK), `user_id` (FK -> `users.id`), `motorcycle_id` (FK -> `motorcycle_catalog.id`), `serial_number` (`UNIQUE`), `device_type`, `brand`, `manufacturer`, `model`, `connection_type`, `current_hours`, `hours_offset`, `is_active`.
- **`motor_hour_readings`:** `id` (PK), `device_id` (FK -> `hour_meter_devices.id`), `user_id` (FK -> `users.id`), `motorcycle_id` (FK -> `motorcycle_catalog.id`), `device_serial`, `manufacturer`, `model`, `hours_recorded`, `raw_reading_hours`, `hours_offset_applied`, `capture_method`, `connection_type`, `idempotency_key`, `status` (`verified`, `flagged_anomaly`, `manual_verified`, `hardware_verified`), `anomaly_reason`, `evidence_url`, `source`, `recorded_at`, `notes`.
- **`motorcycle_maintenance_plans`:** `id` (PK), `motorcycle_id` (FK -> `motorcycle_catalog.id`), `user_id`, `service_key`, `interval_hours`, `last_service_hours`, `last_service_at`, `warning_threshold_pct`, `task_title`, `system_name`, `recommended_oem_codes` (`JSON`), `description`, `priority`, `is_active`.
- **`compatible_hardware_items`:** `id` (PK), `name`, `category`, `brand`, `manufacturer`, `protocol`, `supported_os` (`JSON`), `certification_level`, `test_report`, `sku` (`UNIQUE`), `price_usd`, `price_crc`, `compatible_brands` (`JSON`), `specs` (`JSON`), `image_url`, `is_active`.

### 4.3 `exchange_rate_logs`, `external_supplier_sources`, `ai_execution_logs`, `audit_logs`, `crm_leads`
- **`exchange_rate_logs`:** `id` (PK), `currency`, `buy_rate`, `sell_rate`, `effective_date` (`DATEONLY`), `source` (`BCCR`), `status`. Histórico diario consultado por `GET /api/v1/integrations/bccr/history`.
- **`external_supplier_sources`:** `id` (PK), `name`, `code` (`UNIQUE`), `base_url`, `api_type`, `country_code`, `auth_header_name`, `is_active`, `only_mx_enduro`, `timeout_ms`, `priority_order`, `last_sync_at`.
- **`ai_execution_logs`:** `id` (PK), `agent_number`, `agent_name`, `user_id` (FK -> `users.id`), `user_role`, `sanitized_input`, `output_summary`, `sources_cited` (`JSON`), `latency_ms`, `status` (`exitoso`, `bloqueado_politica`, `error`).
- **`audit_logs`:** `id` (PK), `actor_id` (FK -> `users.id`), `actor_role`, `action`, `entity_type`, `entity_id`, `details` (`JSON`). Bitácora inmutable de seguridad, moderación, integraciones y webhooks n8n.
- **`crm_leads`:** `id` (PK), `user_id` (FK -> `users.id`, `ON DELETE SET NULL`), `contact_name`, `contact_email`, `contact_phone`, `customer_type` (`rider`, `workshop`), `motorcycle_summary`, `pipeline_stage` (`nuevo`, `cotizado`, `seguimiento_whatsapp`, `cerrado_ganado`, `postventa_horometro`), `priority` (`alta`, `media`, `baja`), `estimated_value_usd`, `next_action`, `next_contact_at`, `notes`.
