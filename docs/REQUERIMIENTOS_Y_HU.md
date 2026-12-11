# Matriz de Requerimientos e Historias de Usuario — APEX OEM CR

**Documento:** Especificación Funcional, No Funcional y Backlog Ágil (`RF-01..RF-24`, `RNF-01..RNF-12`, `HU`)  
**Roles Cubiertos:** `comprador`, `colaborador` (Taller), `admin`, `auditor`

---

## 1. Requerimientos Funcionales (`RF-01` a `RF-24`)

| Código | Módulo | Descripción Funcional Verificada |
|---|---|---|
| **RF-01** | Autenticación y Registro | Registro de compradores y talleres con consentimiento explícito Ley N.° 8968 (`UserConsent`), login por credenciales JWT, Google Sign-In verificado y validación de contraseña actual al gestionar bajas. |
| **RF-02** | Recuperación y 2FA OTP | Recuperación de contraseña con código OTP de 6 dígitos enviado por `gmailClient` (`resetCodeNotifier`) y verificación telefónica OTP con bloqueo tras 3 intentos fallidos. |
| **RF-03** | Roles Normalizados y RBAC | Gestión de permisos sobre tabla `roles` vinculada a `users.role_id` (`comprador`, `colaborador`, `admin`, `auditor`), verificación de estado `activo` en BD y revocación inmediata vía `RevokedToken`. |
| **RF-04** | Privacidad y Derechos ARCO | Consulta de políticas vigentes, actualización de perfil/avatar (`/uploads/avatars`), exportación de datos y solicitud de baja/anonimización ARCO con bloqueo determinista `retenido_legal` ante órdenes/reclamos activos. |
| **RF-05** | Garaje Personal y NHTSA | Administración de motocicletas del comprador (`UserGarage`) vinculadas a `MotorcycleCatalog` (1988–2027) con asistencia de decodificación VIN / modelos vía NHTSA vPIC API y foto personalizada. |
| **RF-06** | Explorador Catálogo OEM | Búsqueda y filtrado de repuestos originales (`OemPart`) por marca, modelo, año, sistema y código OEM, con paginación determinista (`3×3`) e imágenes curadas desde `partPhotosManifest.json`. |
| **RF-07** | Kits de Mantenimiento OEM | Visualización y cotización comparativa de al menos 18 kits OEM completos (2T/4T, motor, suspensión, frenos, arrastre, refrigeración, carburación/EFI) desglosados por componente. |
| **RF-08** | Visor 3D Interactivo OEM | Renderizado interactivo `Three.js` de ensambles de motocicleta con selección por nodo (`mesh_node_id`), calibración anatómica persistente, vista explosionada y enlace directo al detalle/ofertas del repuesto. |
| **RF-09** | Comparador USD/CRC con BCCR | Comparación automática entre ofertas locales en CR e importación desglosando precio de pieza, IVA 13 %, flete/aduanas, días de entrega y equivalente en colones con tasa BCCR (`317`/`318`). |
| **RF-10** | Lista de Deseos y Descuento 3+ | Seguimiento de precios objetivo y alertas de stock local en CR (`WishlistAlert`), además de recomendaciones complementarias reales desde MySQL con **12 % de descuento automático** al superar `3+` pedidos válidos. |
| **RF-11** | Solicitudes y Cotizaciones | Creación de solicitudes abiertas (`PartRequest`) por compradores cuando no existe oferta y envío de cotizaciones competitivas (`WorkshopQuote`) por talleres colaboradores aprobados. |
| **RF-12** | Checkout Atómico y Pagos | Procesamiento transaccional de carrito y compras con Tarjeta, PayPal o Efectivo contra entrega (restringido a `COD_MAX_LIMIT_USD` y `is_trusted_customer`), `idempotency_key` y deducción concurrente segura de stock. |
| **RF-13** | Telemetría de Horómetro | Captura de horas de motor por adaptadores Bluetooth BLE (`RuuviBleAdapter`), ESP32 (`ApexEsp32Adapter`) o manual (`ManualEntryAdapter`) con cola offline, alertas de desgaste y control monotónico anti-anomalías (`HTTP 409`). |
| **RF-14** | Programa de Lealtad `4=1` | Contabilización de mantenimientos verificados y emisión/redención atómica de cupones gratuitos (`LoyaltyAccount`, `LoyaltyServiceLog`) al alcanzar el umbral `LOYALTY_VOUCHER_THRESHOLD = 4`. |
| **RF-15** | Logística de 6 Hitos | Registro cronológico de estados en `OrderTrackingEvent` (`orden_creada` → `despacho_origen` → `transito_aereo` → `aduana_cr` → `ruta_local` → `entregada`) con visualización en comprador y taller. |
| **RF-16** | Reclamos de Garantía | Apertura de reclamos postventa (`WarrantyClaim`) con evidencia adjunta, evaluación sugerida por Agente #9 (`auto_closed: false`) y resolución administrativa documentada. |
| **RF-17** | Alta Tributaria y Catálogo Taller | Registro de talleres validado contra API del Ministerio de Hacienda CR, gestión de inventario (`WorkshopInventory`) con evidencia documental y carga masiva controlada. |
| **RF-18** | Moderación y Selector de Fotos | Cola de aprobación administrativa para talleres y publicaciones en estado `pendiente_aprobacion`, más Selector Visual de Fotos Curadas (`PATCH /admin/catalog/parts/:id/image`) en producción. |
| **RF-19** | CRM y Postventa MX/Enduro | Embudo de seguimiento (`CrmLead`) por etapas (`nuevo`, `cotizado`, `seguimiento_whatsapp`, `cerrado_ganado`, `postventa_horometro`), sincronización desde garajes/órdenes y contacto prellenado vía WhatsApp. |
| **RF-20** | Reporte de Trazabilidad OEM | Reconstrucción automática por pieza desde MySQL (Origen OEM/reemplazos → Taller/evidencia → Órdenes/hitos → Garantías/auditoría), cálculo de `traceability_score_pct`, descarga CSV con BOM UTF-8 e impresión/PDF. |
| **RF-21** | Analíticas Interactivas SVG | Gráficas dinámicas alimentadas al 100 % por Sequelize (`ApexCharts.jsx`) en todos los tableros (Admin, CRM, Operaciones, Taller, Auditor y Comprador) con cero métricas simuladas. |
| **RF-22** | Orquestador de 17 Agentes | Ejecución bajo RBAC de 17 agentes distribuidos en 4 capas (visibles y segundo plano), respaldados por OpenRouter sobre `structuredSystemData` sanitizado y centro interactivo con consultas reales en 1 clic. |
| **RF-23** | Base de Conocimiento RAG Viva | Indexación dinámica de `LegalPolicy` en MySQL y archivos Markdown en `docs/legal/` para responder consultas legales y técnicas con citas verificables. |
| **RF-24** | Automatización n8n y API Docs | Disparo autenticado (`x-n8n-secret`) de workflows `02` (aprobaciones e hitos logísticos) y `03` (baja ARCO Ley 8968), más workflow `01` (BCCR), bot WhatsApp y documentación interactiva Swagger (`/api/v1/docs`). |

---

## 2. Requerimientos No Funcionales (`RNF-01` a `RNF-12`)

| Código | Categoría | Criterio Verificable |
|---|---|---|
| **RNF-01** | Seguridad · Inyección y XSS | Uso exclusivo de Sequelize ORM parametrizado (cero SQL nativo crudo); `requestSanitizer`, `helmet`, `hpp` y validación `zod` en cada entrada HTTP. |
| **RNF-02** | Seguridad · Cifrado en Reposo | Contraseñas con `bcrypt` (12 rondas), códigos OTP con `bcrypt` (`>=10` rondas) y PII sensible (`national_id`, `exact_address`) cifrada con `AES-256-GCM` en `cryptoVault.js`. |
| **RNF-03** | Seguridad · Fail-Closed en Producción | Detención automática (`process.exit(1)`) si falta `JWT_SECRET` o `DATA_ENCRYPTION_KEY` (`>=32` chars) en `production`; verificación HMAC-SHA256 fail-closed en webhook WhatsApp y `x-n8n-secret` en n8n. |
| **RNF-04** | Integridad Transaccional | Operaciones de checkout, reserva de inventario y redención de cupones ejecutadas dentro de `sequelize.transaction()` con `LOCK.UPDATE` e `idempotency_key` único. |
| **RNF-05** | Privacidad Ley N.° 8968 | Redacción previa de PII (`sanitizeForAudit`, `sanitizeStructuredData`) antes de grabar `AiExecutionLog` o enviar contexto a OpenRouter/DeepSeek/OpenAI. |
| **RNF-06** | Validez Documental y Consumo | Evidencias y trazabilidad conforme a Ley N.° 8454 (documentos electrónicos e integridad) y Ley N.° 7472 (desglose de impuestos, garantías y tipo de cambio BCCR). |
| **RNF-07** | Disponibilidad y Degradación | Timeouts de `5000–8000 ms` en integraciones externas; fallbacks deterministas ante caída de BCCR, NHTSA, YouTube, n8n o proveedores LLM. |
| **RNF-08** | Usabilidad y Rendimiento UI | Contenedor fijo de ventana (`h-full / overflow-hidden`) con `.apple-scroll`, paginación `3×3` en catálogo y renderizado fluido GPU para fondo cinético y canvas Three.js. |
| **RNF-09** | Validación de Archivos y SSRF | Verificación de magic bytes en `uploadMiddleware.js` (avatares máx. 4 MB, evidencias/GLB controlados), protección de rutas privadas `/uploads/{evidences,warranties,identifications}` con JWT y bloqueo anti-SSRF (`ssrfGuard.js`). |
| **RNF-10** | Trazabilidad y Auditoría | Persistencia inmutable de eventos críticos en `AuditLog` e invocaciones IA en `AiExecutionLog` accesible para roles `admin` y `auditor`. |
| **RNF-11** | Mantenibilidad y Arquitectura | Separación estricta en 6 capas tanto en backend como en frontend (`routes` → `controllers` → `middlewares` → `services` → `repositories/models` → `migrations`). |
| **RNF-12** | Calidad Verificada (CI/Local) | Suite automatizada con `Jest + Supertest` y verificación de empaquetado productivo sin errores con `Vite build`. |

---

## 3. Historias de Usuario (`HU`) con Criterios de Aceptación

### 3.1 Comprador (`comprador`)

- **HU-C01 — Identificación de pieza en Visor 3D (`RF-08`):**  
  *Como* piloto comprador, *quiero* hacer clic sobre un subensamble de la motocicleta en el Visor 3D *para* conocer el código OEM exacto, las piezas relacionadas y acceder directamente a su comparador de precios.  
  *Criterio de Aceptación:* Dado el modelo 3D cargado en `/comprador/visor-3d`, cuando el usuario selecciona una malla calibrada (ej. horquilla o cilindro), entonces el panel lateral muestra el `oem_code`, descripción técnica y el enlace funcional hacia `/comprador/piezas/:id`.

- **HU-C02 — Comparación de ofertas USD/CRC en tiempo real (`RF-09`):**  
  *Como* comprador en Costa Rica, *quiero* comparar stock local inmediato contra ofertas de importación viendo el total en dólares y colones según BCCR *para* elegir entre menor tiempo de entrega o menor costo.  
  *Criterio de Aceptación:* Dado un repuesto con ofertas `aprobado_produccion`, cuando abro su comparador, entonces veo desglosado precio base, IVA/flete y conversión CRC calculada con `ExchangeRateLog` / BCCR vigente.

- **HU-C03 — Lista de Deseos y Descuento por Cliente Frecuente (`RF-10`):**  
  *Como* comprador recurrente, *quiero* recibir recomendaciones complementarias compatibles con mi garaje y un 12 % de descuento al completar 3 o más pedidos *para* ahorrar en mis mantenimientos.  
  *Criterio de Aceptación:* Cuando `GET /api/v1/wishlist/recommendations` consulta mis órdenes en MySQL y detecta `totalOrders >= 3`, entonces activa `discountEligible: true`, `discountPercent: 12` y muestra precio original tachado vs. precio descontado en USD y CRC; si tengo `< 3`, muestra barra de progreso `X / 3 pedidos`.

- **HU-C04 — Registro de Horómetro y Prevención de Anomalías (`RF-13`, `RF-14`):**  
  *Como* dueño de moto Enduro, *quiero* sincronizar las horas de motor por Bluetooth o manualmente *para* saber qué repuestos OEM debo cambiar y acumular mantenimientos hacia mi servicio gratis (`4=1`).  
  *Criterio de Aceptación:* Cuando envío una lectura mayor o igual al acumulado anterior, se actualiza `total_engine_hours` y evalúa desgaste; si la lectura es inferior sin justificación de reemplazo de medidor, el backend responde `HTTP 409` (`anomaly_detected: true`) y registra el evento en `AuditLog`.

- **HU-C05 — Baja ARCO con Verificación de Identidad (`RF-04`):**  
  *Como* titular de datos bajo la Ley N.° 8968, *quiero* solicitar la eliminación/anonimización de mi cuenta confirmando mi contraseña actual *para* ejercer mis derechos ARCO con seguridad.  
  *Criterio de Aceptación:* Al enviar `POST /api/v1/privacy/deletion-request` con contraseña inválida, el servidor responde `401 INVALID_PASSWORD`; con contraseña válida, procesa anonimización o estado `retenido_legal` si existen órdenes activas, notifica por correo y dispara el workflow n8n `03`.

### 3.2 Taller Colaborador (`colaborador`)

- **HU-T01 — Registro Validado ante Hacienda (`RF-17`):**  
  *Como* representante de taller en Costa Rica, *quiero* registrar mi negocio validando mi cédula jurídica/física ante Hacienda *para* ofrecer inventario OEM con respaldo formal.  
  *Criterio de Aceptación:* Al registrar en `/registro-taller`, el taller queda en estado `pendiente` hasta aprobación administrativa y consulta situación tributaria en Hacienda.

- **HU-T02 — Publicación de Inventario con Copiloto y Evidencia (`RF-17`, `RF-22`):**  
  *Como* taller colaborador, *quiero* cargar publicaciones con factura o fotografía de respaldo y prevalidarlas antes de moderación *para* evitar rechazos por códigos OEM inválidos o sobreprecios.  
  *Criterio de Aceptación:* Toda nueva oferta ingresa con estado `pendiente_aprobacion` y no es visible en checkout hasta ser aprobada por un administrador.

- **HU-T03 — Respuesta a Solicitudes y Validación de Cupones `4=1` (`RF-11`, `RF-14`):**  
  *Como* taller afiliado, *quiero* cotizar solicitudes abiertas de compradores y validar códigos de cupón `4=1` *para* concretar ventas y atenciones verificadas en taller.  
  *Criterio de Aceptación:* Solo talleres aprobados pueden enviar `WorkshopQuote` o redimir un cupón válido dentro de una transacción atómica.

### 3.3 Administrador (`admin`)

- **HU-A01 — Moderación y Curación Fotográfica del Catálogo (`RF-18`):**  
  *Como* administrador, *quiero* aprobar/rechazar talleres e inventario asistido por alertas de autenticidad y precios anómalos, y asignar fotografías curadas al catálogo OEM *para* mantener la calidad del marketplace.  
  *Criterio de Aceptación:* Al aprobar un taller u oferta desde `/admin/moderacion`, se dispara en segundo plano el workflow n8n `02`; al seleccionar una foto desde el modal visual (`PATCH /admin/catalog/parts/:id/image`), `OemPart.image_url` se actualiza en MySQL y se registra en `AuditLog`.

- **HU-A02 — Gestión CRM Postventa y Alertas por Horómetro (`RF-19`):**  
  *Como* administrador comercial, *quiero* sincronizar alertas de clientes con horómetro alto o cotizaciones activas en el embudo CRM *para* dar seguimiento oportuno vía WhatsApp.  
  *Criterio de Aceptación:* Al pulsar *"Sincronizar Alertas de Garaje y Órdenes"* en `/admin`, `POST /api/v1/admin/crm/sync-from-garage` genera leads no duplicados y habilita botones directos `wa.me` con resumen técnico de la moto.

- **HU-A03 — Gestión de Roles, Operaciones y Reclamos (`RF-03`, `RF-16`, `RF-21`):**  
  *Como* administrador operativo, *quiero* visualizar métricas reales de órdenes/reclamos en gráficas SVG, gestionar hitos logísticos y resolver garantías sin cierres automáticos de IA *para* asegurar trazabilidad legal.  
  *Criterio de Aceptación:* Toda resolución de `WarrantyClaim` exige acción explícita del administrador y queda auditada.

### 3.4 Auditor (`auditor`)

- **HU-U01 — Trazabilidad Integral de Repuestos OEM (`RF-20`):**  
  *Como* auditor técnico-legal, *quiero* buscar cualquier código OEM y obtener su cadena completa (origen, reemplazos, taller, evidencia, órdenes, hitos, garantías y `AuditLog`) exportable a CSV/PDF *para* respaldar inspecciones regulatorias.  
  *Criterio de Aceptación:* `GET /api/v1/audit/parts-traceability` calcula `traceability_score_pct` (0–100) en tiempo real desde Sequelize y `GET /api/v1/audit/parts-traceability/export/csv` descarga un CSV UTF-8 con BOM válido.

- **HU-U02 — Auditoría Ley N.° 8968 y Centro de Agentes (`RF-22`, `RF-23`):**  
  *Como* auditor de cumplimiento, *quiero* ejecutar el Agente #12 y revisar gráficos reales de `AuditLog` y `AiExecutionLog` *para* verificar el `compliance_score`, retenciones legales y ausencia de fugas PII hacia OpenRouter.  
  *Criterio de Aceptación:* El acceso a `/auditor` e `/ia` está restringido a roles `auditor` y `admin` (HTTP `403` para comprador/taller) y muestra conteos reales agrupados desde MySQL.
