# Registros de Decisiones de Arquitectura (ADR) — APEX OEM CR

**Documento:** `GOV-ADR-03`  
**Estado:** Aprobado y vigente en producción/desarrollo (`main`).

---

## ADR-001: Uso Exclusivo de Sequelize ORM y Migraciones Versionadas (Backend + Espejo Frontend)

- **Contexto:** La plataforma gestiona 30 entidades relacionales en MySQL 8 con transacciones financieras, inventario concurrente y PII sensible de compradores y talleres en Costa Rica.
- **Decisión:**
  - En el **backend**, toda interacción con MySQL 8 se ejecuta exclusivamente a través de modelos, scopes, transacciones (`sequelize.transaction()`), bloqueos (`LOCK.UPDATE`) y `bulkCreate` por lotes en Sequelize ORM, evitando SQL nativo concatenado o crudo. Los cambios estructurales se versionan cronológicamente en `backend/src/migrations/` ejecutados por `runMigrations.js`.
  - En el **frontend**, se replica una arquitectura espejo en 6 capas (`routes`, `controllers`, `middlewares`, `services`, `models`, `migrations`), ejecutando migraciones versionadas de almacenamiento cliente (`v1_initialStorageSchema.js`, `v2_offlineMotorHoursQueue.js`, `v3_cartAndDeliverySchema.js`) al inicio de `main.jsx`.
- **Consecuencias:** Eliminación estructural de riesgo de inyección SQL, portabilidad total de esquemas en desarrollo/producción y trazabilidad idempotente entre el estado persistido del cliente y el servidor.

---

## ADR-002: Interfaz Apple iOS Fija (`100vh` / `h-screen overflow-hidden`) sin Scroll Global

- **Contexto:** Los compradores y talleres operan comparadores densos de repuestos OEM, visores 3D interactivos y paneles de telemetría tanto desde escritorio como en taller. El scroll global sin acotar fragmentaba la barra superior, ocultaba controles críticos y degradaba la precisión del visor 3D.
- **Decisión:** Confinar el contenedor raíz en `App.jsx` y `Layout.jsx` a `h-screen w-screen overflow-hidden`, combinando estética minimalista (`#FFFFFF`, `#F5F5F7`, acento `#6D28D9`), paginación determinista (`IosPagination`, `paginateItems`), selectores segmentados (`IosSegmentedTabs`) y modales dedicados (`IosModal`) para mantener todos los flujos operativos dentro de `100vh` sin jerga interna de desarrollo visible al usuario final.
- **Consecuencias:** Respuesta táctil/desktop uniforme, el lienzo 3D de la Yamaha YZ450F ocupa su espacio completo al seleccionar la motocicleta y los listados de 500+ piezas por moto cargan paginados sin saturar el DOM.

---

## ADR-003: Patrón *Protocol Adapter* Agnóstico para Horómetros (*Motor Hours Integration*)

- **Contexto:** Las motocicletas off-road y enduro utilizan múltiples fuentes para medir horas de motor: sensores Bluetooth Low Energy (RuuviTag/BLE), capturadores inductivos de chispa basados en ESP32 o ingreso manual cuando no se cuenta con hardware conectado.
- **Decisión:** Implementar en `backend/src/services/motorHours/` el patrón **Protocol Adapter** desacoplado (`RuuviBleAdapter.js`, `ApexEsp32Adapter.js`, `ManualEntryAdapter.js`) que normaliza cualquier trama de entrada hacia un contrato interno único (`telemetryContract.js`: `motorcycle_id`, `device_serial`, `manufacturer`, `model`, `reading_hours`, `capture_method`, `connection_type`, `idempotency_key`, `recorded_at`), acoplado en frontend a Web Bluetooth + cola de sincronización offline (`apex_motor_hours_queue`).
- **Consecuencias:** Incorporar un nuevo fabricante o protocolo de sensor en el futuro requiere únicamente agregar un adaptador nuevo sin alterar las reglas de desgaste (`evaluateMaintenancePlansWear`), el control monotónico anti-anomalías ni las transacciones de base de datos.

---

## ADR-004: Trazabilidad Logística Orientada a Eventos y Pasarelas Atómicas

- **Contexto:** Las importaciones puerta a puerta y compras locales requieren auditar cada cambio de custodia y garantizar consistencia financiera exacta frente a reintentos móviles y múltiples métodos de pago (Tarjeta Luhn, PayPal Checkout y Efectivo al Recibir para Clientes de Confianza).
- **Decisión:**
  - Modelar la logística como una secuencia inmutable de hitos en `OrderTrackingEvent` (`orden_creada` → `despacho_origen` → `transito_aereo` → `aduana_cr` → `ruta_local` → `entregada`), supervisada por el Agente #16 ante estancamientos `>=48h`.
  - Ejecutar pagos y deducción de inventario en `paymentGatewayService.js` dentro de `sequelize.transaction()` con `LOCK.UPDATE` sobre `WorkshopInventory`, `idempotency_key` único en `PaymentTransaction` y evaluación automática de elegibilidad `is_trusted_customer` en `loyaltyService.js`.
- **Consecuencias:** Cero inventario negativo bajo concurrencia, cero cobros duplicados y conciliación exacta USD/CRC con respaldo histórico del tipo de cambio.

---

## ADR-005: Estrategia Omnicanal Resiliente (BCCR, NHTSA, WhatsApp, Gmail y YouTube)

- **Contexto:** Las APIs externas gubernamentales o de terceros presentan latencias variables y límites de cuota; ninguna falla externa debe detener el catálogo, el garaje, el visor 3D ni el checkout.
- **Decisión:** Aislamiento de integraciones en `backend/src/integrations/` con timeouts acotados (`6000–8000 ms`), verificación criptográfica de webhooks (`X-Hub-Signature-256` / `x-n8n-secret`) y degradación elegante local:
  - **BCCR (`bccrIntegration.js`):** Consulta XML oficial indicadores 317/318 con reintento y respaldo en `ExchangeRateLog`.
  - **NHTSA vPIC (`nhtsaClient.js`):** Decodificación VIN y modelos por año con respaldo en `MotorcycleCatalog`.
  - **WhatsApp (`whatsappClient.js`):** Cloud API + bot webhook para disponibilidad/precios OEM + enlace directo `wa.me`.
  - **Gmail (`gmailClient.js`):** Plantillas HTML de comprobantes, vouchers de lealtad y alertas de mantenimiento en modo no bloqueante.
  - **YouTube (`youtubeClient.js`):** Búsqueda Data API v3 con catálogo técnico curado local (`CURATED_MOTO_TUTORIALS`).
- **Consecuencias:** Alta disponibilidad funcional incluso sin conectividad externa o en entornos locales sin llaves OAuth/API productivas.

---

## ADR-006: Defensa Criptográfica en Profundidad y Cumplimiento Ley N.° 8968

- **Contexto:** La plataforma procesa cédulas físicas/jurídicas, direcciones exactas de domicilio para envíos en las 7 provincias de Costa Rica, teléfonos verificados y credenciales de acceso.
- **Decisión:** Combinar `bcrypt` (12 rondas en contraseñas, >=10 en códigos OTP/recuperación), `defaultScope` restrictivo en `User`/`PhoneOtpCode`/`PasswordResetToken`, cifrado simétrico autenticado `AES-256-GCM` en `backend/src/utils/cryptoVault.js` para `national_id` y `exact_address` en reposo (ampliando columna vía migración Sequelize `202612040002-widen-users-pii-columns.js`), enmascaramiento `maskPII` para auditorías y anonimización ARCO controlada en `privacyService.js`.
- **Consecuencias:** Protección efectiva frente a exposición de base de datos o serializaciones accidentales sin penalizar la usabilidad ni las búsquedas indexadas por correo y teléfono.
