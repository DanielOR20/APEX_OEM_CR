# Cumplimiento Ley N.° 8454: Firma Digital, Documentos Electrónicos y Valor Probatorio

**Plataforma:** APEX OEM CR  
**Normativa aplicable:** Ley N.° 8454 (*Ley de Certificados, Firmas Digitales y Documentos Electrónicos* de la República de Costa Rica) y principios de equivalencia funcional e integridad documental.

---

## 1. Equivalencia Funcional e Inmutabilidad de Bitácoras

Con fundamento en los artículos 3, 4 y 6 de la Ley N.° 8454, los actos jurídicos, confirmaciones de órdenes, hitos de entrega y bitácoras generadas por APEX OEM CR conservan su validez probatoria al garantizar integridad, trazabilidad cronológica y no repudio:

1. **Bitácora Inmutable de Auditoría (`AuditLog`):** Cada evento crítico (registro, login, aprobación de taller en Hacienda CR, moderación de inventario, cargo en pasarela, confirmación de entrega, liquidación `4=1` y bajas Ley 8968) genera un asiento cronológico con `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id` y metadatos auditables.
2. **Trazabilidad Logística (`OrderTrackingEvent`):** Cada orden mantiene una secuencia append-only desde su confirmación inicial (`confirmada` / `contacto_habilitado`) hasta la entrega certificada por el comprador (`entregada` / `delivered` con marca temporal `delivered_at`).

## 2. Integridad Criptográfica SHA-256 de Comprobantes Oficiales

Todos los comprobantes de órdenes emitidos por `GET /api/v1/orders/:id/receipt` incorporan un sello verificable calculado sobre el estado canónico financiero y fiscal:

- **Algoritmo:** `SHA-256` sobre JSON canónico (`order_id`, `order_code`, `buyer_id`, `workshop_id`, `workshop_legal_id`, `acquisition_mode`, `part_price_usd`, `freight_usd`, `customs_usd`, `delivery_usd`, `total_usd`, `total_crc`, `exchange_rate_used`).
- **Trazabilidad Fiscal de Emisor:** El comprobante vincula razón social, cédula jurídica (`legal_id`) y cantón/provincia del taller colaborador en Costa Rica.

## 3. Aceptación Electrónica de Órdenes y Convenios Digitales

- **Órdenes y Cotizaciones:** La aceptación de una cotización (`PATCH /api/v1/orders/quotes/:quoteId/accept`) o la confirmación de pago (`POST /api/v1/payments/process`, `card/charge`, `paypal/capture-order`) se ejecuta bajo transacción atómica Sequelize (`sequelize.transaction()`), generando un código único de orden (`APEX-YYYYMMDD-XXXXXX`) y respaldo HTML enviado al titular mediante `gmailClient.js`.
- **Convenios con Talleres Colaboradores (`Workshop.agreement_code`, `agreement_signed_at`):** La habilitación y adhesión de cada taller al programa de lealtad `4=1` registra fecha de suscripción, porcentaje de comisión acordado, monto de reembolso por cupón en colones (`loyalty_reimbursement_crc`) y bitácora administrativa auditada (`ADMIN_WORKSHOP_AGREEMENT_UPDATED`).
