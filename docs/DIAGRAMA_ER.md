# Diagrama Entidad-Relación (ER) — Base de Datos APEX OEM CR

Este documento describe el modelo relacional normalizado completo (**34 tablas** en MySQL 8 mediante Sequelize ORM), incluyendo la tabla normalizada `roles`, trazabilidad OEM 3D, cotizaciones BCCR, órdenes, lealtad `4=1`, telemetría de horómetros, auditoría IA/ARCO y CRM MX/Enduro.

```mermaid
erDiagram
    roles {
        int id PK
        string code UK
        string name
        text description
        json permissions_json
    }
    users {
        int id PK
        int role_id FK
        string full_name
        string email UK
        string phone UK
        boolean phone_verified
        string google_id UK
        string avatar_url
        string national_id
        text exact_address
        int completed_orders_count
        boolean is_trusted_customer
        enum role
        enum status
    }
    legal_policies {
        int id PK
        enum policy_type
        string version
        string title
        text content
        boolean is_active
    }
    user_consents {
        int id PK
        int user_id FK
        int policy_id FK
        datetime accepted_at
        string ip_address
        string purpose
    }
    data_deletion_requests {
        int id PK
        int user_id FK
        int processed_by FK
        text reason
        enum status
        datetime processed_at
    }
    revoked_tokens {
        int id PK
        string token_jti UK
        int user_id FK
        datetime expires_at
        datetime revoked_at
    }
    password_reset_tokens {
        int id PK
        int user_id FK
        string code_hash
        datetime expires_at
        boolean used
    }
    phone_otp_codes {
        int id PK
        string phone
        string code_hash
        int attempts
        boolean used
    }
    workshops {
        int id PK
        int user_id FK
        string business_name
        string legal_id UK
        string province
        enum approval_status
        enum agreement_status
        decimal loyalty_reimbursement_crc
    }
    motorcycle_catalog {
        int id PK
        string brand
        string model
        int year
        string version
        int engine_cc
        string category
    }
    user_garages {
        int id PK
        int user_id FK
        int motorcycle_id FK
        string nickname
        string vin_optional
        decimal total_engine_hours
        decimal hours_offset
    }
    model_3d_assets {
        int id PK
        int motorcycle_id FK
        string system_name
        string glb_url
        string version
        boolean is_active
    }
    oem_parts {
        int id PK
        int motorcycle_id FK
        int model_3d_id FK
        string mesh_node_id
        string oem_code
        string superseded_by_code
        string name
        enum verification_level
        decimal reference_usd
    }
    workshop_inventories {
        int id PK
        int workshop_id FK
        int oem_part_id FK
        decimal price_crc
        decimal price_usd
        int stock_qty
        enum availability_type
        enum moderation_status
    }
    maintenance_kits {
        int id PK
        int motorcycle_id FK
        string code
        string name
        int interval_hours
        decimal discount_percent
        json oem_part_ids
        json items_spec
    }
    wishlist_alerts {
        int id PK
        int user_id FK
        int oem_part_id FK
        decimal target_price_usd
        boolean is_triggered
    }
    part_requests {
        int id PK
        int buyer_id FK
        int motorcycle_id FK
        string requested_oem_code
        string part_name
        enum urgency
        enum status
    }
    workshop_quotes {
        int id PK
        int request_id FK
        int workshop_id FK
        decimal price_crc
        decimal price_usd
        int delivery_days
        enum status
    }
    orders {
        int id PK
        string order_code UK
        int buyer_id FK
        int workshop_id FK
        int oem_part_id FK
        int quote_id FK
        enum acquisition_mode
        decimal total_usd
        decimal total_crc
        decimal exchange_rate_used
        enum status
        enum payment_method
        enum payment_status
    }
    order_items {
        int id PK
        int order_id FK
        int oem_part_id FK
        int inventory_item_id FK
        int quantity
        decimal subtotal_usd
        decimal subtotal_crc
    }
    order_tracking_events {
        int id PK
        int order_id FK
        int updated_by FK
        string milestone
        string location
        datetime event_date
    }
    warranty_claims {
        int id PK
        int order_id FK
        int buyer_id FK
        int workshop_id FK
        string reason
        enum status
    }
    payment_transactions {
        int id PK
        int order_id FK
        int user_id FK
        enum method
        decimal amount_usd
        decimal amount_crc
        enum status
        string idempotency_key UK
    }
    loyalty_accounts {
        int id PK
        int user_id FK
        int motorcycle_id FK
        int oil_change_count
        int total_services_count
        int free_vouchers_available
        int free_vouchers_redeemed
    }
    loyalty_service_logs {
        int id PK
        int loyalty_account_id FK
        int user_id FK
        int workshop_id FK
        string voucher_code
        enum voucher_status
        decimal settlement_amount_crc
    }
    hour_meter_devices {
        int id PK
        int user_id FK
        int motorcycle_id FK
        string serial_number UK
        string connection_type
        decimal current_hours
        decimal hours_offset
    }
    motor_hour_readings {
        int id PK
        int device_id FK
        int user_id FK
        int motorcycle_id FK
        decimal hours_recorded
        enum capture_method
        enum status
    }
    motorcycle_maintenance_plans {
        int id PK
        int motorcycle_id FK
        string service_key
        decimal interval_hours
        json recommended_oem_codes
    }
    compatible_hardware_items {
        int id PK
        string sku UK
        string name
        string category
        enum certification_level
    }
    external_supplier_sources {
        int id PK
        string code UK
        string name
        enum api_type
        boolean only_mx_enduro
    }
    exchange_rate_logs {
        int id PK
        string currency
        decimal buy_rate
        decimal sell_rate
        date effective_date
        string status
    }
    ai_execution_logs {
        int id PK
        int user_id FK
        int agent_number
        string agent_name
        json sources_cited
        enum status
    }
    audit_logs {
        int id PK
        int actor_id FK
        string action
        string entity_type
        string entity_id
        json details
    }
    crm_leads {
        int id PK
        int user_id FK
        string contact_name
        enum customer_type
        enum pipeline_stage
        decimal estimated_value_usd
    }

    roles ||--o{ users : "clasifica"
    users ||--o{ user_consents : "otorga"
    legal_policies ||--o{ user_consents : "versiona"
    users ||--o{ data_deletion_requests : "solicita"
    users ||--o{ revoked_tokens : "revoca"
    users ||--o{ password_reset_tokens : "genera"
    users ||--o| workshops : "administra"
    users ||--o{ user_garages : "registra"
    motorcycle_catalog ||--o{ user_garages : "pertenece"
    motorcycle_catalog ||--o{ model_3d_assets : "visualiza"
    motorcycle_catalog ||--o{ oem_parts : "contiene"
    model_3d_assets ||--o{ oem_parts : "mapea_nodos"
    motorcycle_catalog ||--o{ maintenance_kits : "agrupa"
    workshops ||--o{ workshop_inventories : "oferta"
    oem_parts ||--o{ workshop_inventories : "cotiza"
    users ||--o{ wishlist_alerts : "monitorea"
    oem_parts ||--o{ wishlist_alerts : "alerta"
    users ||--o{ part_requests : "solicita"
    motorcycle_catalog ||--o{ part_requests : "referencia"
    part_requests ||--o{ workshop_quotes : "recibe"
    workshops ||--o{ workshop_quotes : "responde"
    users ||--o{ orders : "compra"
    workshops ||--o{ orders : "atiende"
    oem_parts ||--o{ orders : "incluye"
    workshop_quotes ||--o| orders : "origina"
    orders ||--o{ order_items : "detalla"
    oem_parts ||--o{ order_items : "referencia"
    workshop_inventories ||--o{ order_items : "asigna"
    orders ||--o{ order_tracking_events : "registra"
    users ||--o{ order_tracking_events : "actualiza"
    orders ||--o{ warranty_claims : "respalda"
    users ||--o{ warranty_claims : "reclama"
    workshops ||--o{ warranty_claims : "responde"
    orders ||--o{ payment_transactions : "liquida"
    users ||--o{ payment_transactions : "paga"
    users ||--o{ loyalty_accounts : "acumula"
    motorcycle_catalog ||--o{ loyalty_accounts : "vincula"
    loyalty_accounts ||--o{ loyalty_service_logs : "registra"
    workshops ||--o{ loyalty_service_logs : "valida"
    users ||--o{ hour_meter_devices : "instala"
    motorcycle_catalog ||--o{ hour_meter_devices : "monitorea"
    hour_meter_devices ||--o{ motor_hour_readings : "telemetria"
    motorcycle_catalog ||--o{ motorcycle_maintenance_plans : "define"
    users ||--o{ ai_execution_logs : "consulta"
    users ||--o{ audit_logs : "audita"
    users ||--o{ crm_leads : "vincula"
```
