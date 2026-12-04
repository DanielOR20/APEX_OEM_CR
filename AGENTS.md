# Carta de Gobernanza de Agentes de Automatización e IA (`AGENTS.md`)

**Plataforma:** APEX OEM CR  
**Alcance:** Orquestador backend ([agentOrchestrator.js](backend/src/agents/agentOrchestrator.js)), registro oficial de 16 motores ([agentRegistry.js](backend/src/agents/agentRegistry.js)), cliente LLM con respaldo determinista ([llmClient.js](backend/src/agents/llmClient.js)) y base RAG ([ragKnowledgeBase.js](backend/src/agents/ragKnowledgeBase.js)).

---

## 1. Principio Arquitectónico Rector

APEX OEM CR opera bajo un modelo **determinista primero con síntesis LLM acotada (`determinista_con_llm`)**:

1. **Toda operación matemática, cambiaria (BCCR), contable, de stock, de lealtad (4 mantenimientos = 1 gratis) o telemetría de motor se calcula en código determinista del servidor.** El modelo de lenguaje nunca inventa precios, existencias, códigos OEM ni citas legales.
2. **Trazabilidad obligatoria:** Cada invocación a `/api/v1/ai/agents/:agentNumber/execute` o `/api/v1/ai/background/run-cycle` persiste un registro inmutable en `AiExecutionLog` con latencia, estado (`exitoso`, `bloqueado_politica`, `error`), rol solicitante y entradas redactadas.
3. **Aislamiento RBAC estricto:** Antes de ejecutar lógica de dominio, `agentOrchestrator.executeAgent` valida `agent.allowed_roles.includes(actorUser?.role)`. Todo intento no autorizado responde HTTP `403 FORBIDDEN` y se registra en `AiExecutionLog`.

---

## 2. Catálogo Oficial de los 16 Motores Internos

| # | Nombre Oficial del Motor | Visibilidad | Roles Autorizados | Propósito Funcional y Fuentes de Datos |
|---:|---|---|---|---|
| **1** | **Buscador Inteligente OEM** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Busca piezas OEM en `OemPart` por código, texto libre o síntoma técnico; consulta tipo de cambio BCCR vigente. |
| **2** | **Validador de Compatibilidad por Moto/Año** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Cruza el vehículo seleccionado o el garaje personal (`UserGarage`) contra `OemPart` y emite veredicto (`compatible`, `no_compatible`, `evidencia_insuficiente`). |
| **3** | **Asistente Contextual dentro del Visor 3D** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Explica función técnica, montaje y piezas adyacentes del nodo 3D (`mesh_node_id`, `Model3DAsset`, `OemPart`) enriquecido por `ragKnowledgeBase`. |
| **4** | **Comparador Inteligente Local vs. Importación** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Resume ofertas reales en estado `aprobado_produccion` delegando cálculos totales USD/CRC y flete a `pricingService`. |
| **5** | **Asistente de Solicitudes de Piezas No Publicadas** | `visible` | `comprador`, `admin` | Estructura requerimientos técnicos cuando el repuesto no existe en catálogo local y sugiere códigos OEM candidatos de `OemPart`. |
| **6** | **Cotizador y Armador Inteligente de Kits de Mantenimiento** | `visible` | `comprador`, `colaborador`, `admin` | Agrupa repuestos por `motorcycle_id` con precio de referencia válido y calcula cotización comparativa vía `pricingService`. |
| **7** | **Copiloto del Taller Colaborador** | `visible` | `colaborador`, `admin` | Verifica formato OEM (`^[A-Za-z0-9-]{5,30}$`), presencia de `evidence_url` y coherencia antes de enviar publicaciones a cola de moderación. |
| **8** | **Asistente Conversacional con RAG Técnico y de Políticas** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Responde consultas de normativa Ley N.° 8968, garantía o técnica citando únicamente fragmentos recuperados de `ragKnowledgeBase`; si no hay evidencia (`minScore = 0.2`), declara ausencia de respaldo. |
| **9** | **Analista de Reclamos y Garantías** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Evalúa evidencia de `WarrantyClaim` conforme a la Política de Garantía OEM v1.4 y sugiere acción sin cerrar el reclamo (`auto_closed: false`). |
| **10** | **Analista de Reportes Ejecutivos** | `visible` | `admin`, `auditor` | Consolida KPIs de vehículos, piezas OEM, talleres aprobados/pendientes, órdenes, moderación y reclamos abiertos. |
| **11** | **Asistente Contable y de Conciliación** | `visible` | `admin`, `auditor` | Concilia montos de repuesto, flete aéreo, aduanas CR, envío local y totales USD/CRC frente al tipo de cambio BCCR (`exchangeRateService`). |
| **12** | **Auditor de Cumplimiento Ley N.° 8968** | `segundo_plano` | `admin`, `auditor` | Audita políticas legales activas, consentimientos (`UserConsent`), anonimizaciones y solicitudes ARCO pendientes o retenidas (`DataDeletionRequest`). |
| **13** | **Moderador Automático de Originalidad y Publicaciones** | `segundo_plano` | `admin` | Evalúa ítems en `pendiente_aprobacion` validando formato OEM, evidencia adjunta y desviación de precio `>40%` respecto a `reference_usd`. |
| **14** | **Detector de Anomalías de Precios y Fraude** | `segundo_plano` | `admin`, `auditor` | Escanea `WorkshopInventory` vs `OemPart.reference_usd` e identifica posibles casos de sobreprecio o subvaloración sospechosa (`>40%`). |
| **15** | **Orquestador de Alertas de Precio y Disponibilidad** | `segundo_plano` | `admin`, `colaborador` | Detecta publicaciones aprobadas con inventario positivo en entrega inmediata CR o precio competitivo para activar alertas (`WishlistAlert`). |
| **16** | **Monitor Predictivo de Trazabilidad Logística** | `segundo_plano` | `admin`, `auditor` | Inspecciona órdenes en tránsito (`Order`, `OrderTrackingEvent`) con más de `48 h` (configurable) sin nuevo hito logístico. |

---

## 3. Reglas de Sanitización PII y Defensa Anti-Inyección

1. **Redacción PII en Auditoría (`agentOrchestrator.js`):**
   - `redactPiiString` sustituye encabezados `Bearer <JWT>` por `Bearer [TOKEN_REDACTED]`, correos electrónicos por `[EMAIL_REDACTED]` y teléfonos de Costa Rica por `[PHONE_REDACTED]` antes de grabar `sanitized_input` en `AiExecutionLog`.
   - `sanitizeForAudit` redacta explícitamente las llaves `password`, `password_hash`, `token` y `secret` con `[REDACTED]` hasta una profundidad máxima de 4 niveles y trunca textos a 1,000 caracteres.
2. **Redacción PII hacia Proveedores Externos (`llmClient.js`):**
   - `sanitizePromptText` elimina correos y teléfonos antes de enviar el resumen determinista a OpenRouter (`openai/gpt-4o-mini`) o DeepSeek (`deepseek-chat`).
   - Al modelo externo **nunca** se le envían registros crudos de cédulas (`national_id`), direcciones exactas (`exact_address`) ni credenciales.
3. **Almacenamiento Cifrado y Exclusión de Secretos (`User.js`, `cryptoVault.js`):**
   - `User` define `defaultScope` excluyendo `password_hash` en toda consulta general, cifrando `national_id` y `exact_address` con `AES-256-GCM` en reposo.
4. **Bloqueo de Prompt Injection:**
   - `PROMPT_INJECTION_PATTERNS` bloquea directivas maliciosas (`ignore previous instructions`, `reveal system prompt`, `bypass rbac/security/policy`, `jailbreak`, `<script`), detiene la ejecución con HTTP `400 PROMPT_POLICY_BLOCKED` y registra el incidente con estado `bloqueado_politica`.

---

## 4. Límites de Autonomía (*Human-in-the-Loop*)

Ningún agente ni automatización puede ejecutar por cuenta propia acciones de alto impacto legal, financiero o físico:

1. **Aprobación de Talleres y Publicaciones OEM:** El Agente #13 únicamente asigna `risk_level` (`bajo`, `medio`, `alto`) y recomendación (`recomendar_aprobar`, `requiere_revision_humana`, `observar_anomalia`). La transición real hacia `aprobado_produccion` o rechazo recae exclusivamente en un usuario con rol `admin` vía `adminModerationService.js`.
2. **Cierre de Reclamos y Reembolsos:** El Agente #9 retorna invariablemente `auto_closed: false`. La resolución final sobre `WarrantyClaim` requiere intervención administrativa humana.
3. **Anomalías e Intervalos de Horómetro (`motorHoursValidationService.js`):** Cuando una lectura BLE, ESP32 o manual es inferior al acumulado verificado (`proposedEffective < prevTotalHours`), el backend rechaza la sobrescritura automática devolviendo HTTP `409` (`anomaly_detected: true`), marca la lectura como `flagged_anomaly` y exige confirmación humana explícita (`meter_replacement` para aplicar *offset* acumulativo o `audited_correction` con justificación escrita mínima de 5 caracteres).
4. **Cumplimiento y Bajas ARCO (Ley N.° 8968):** El Agente #12 audita y reporta; las solicitudes de supresión (`DataDeletionRequest`) aplican bloqueo determinista (`retenido_legal`) cuando existen órdenes en tránsito o reclamos abiertos en `privacyService.js`.

---

## 5. Políticas de Respaldo ante Fallos Externos (*Graceful Degradation*)

| Dependencia Externa | Archivo Responsable | Comportamiento ante Timeout, Falta de Credenciales o Error HTTP |
|---|---|---|
| **Proveedores LLM (OpenRouter / DeepSeek)** | `backend/src/agents/llmClient.js` | En modo `hybrid_local`, ausencia de API key, timeout (`8000 ms`) o respuesta vacía, retorna `usedFallback: true` con el texto determinista verificado local (`deterministic_local`). |
| **Banco Central de Costa Rica (BCCR)** | `backend/src/integrations/bccrIntegration.js`, `exchangeRateService.js` | Timeout de `6000 ms` con reintento automático (`MAX_ATTEMPTS = 2`); ante indisponibilidad utiliza el último tipo de cambio persistido en `ExchangeRateLog`. |
| **NHTSA vPIC API** | `backend/src/integrations/nhtsaClient.js`, `catalogService.js` | Timeout por `AbortController` (`6000 ms`); si la API gubernamental falla, la UI y el garaje operan con el catálogo local en `MotorcycleCatalog`. |
| **WhatsApp Cloud API** | `backend/src/integrations/whatsappClient.js` | Si no hay `WHATSAPP_ACCESS_TOKEN`, responde en modo simulado estructurado (`simulated: true`) y provee enlace directo oficial `https://wa.me/...`. |
| **Gmail SMTP / OAuth2** | `backend/src/integrations/gmailClient.js` | Las confirmaciones transaccionales y alertas de horómetro no bloquean el checkout ni el registro de horas (`try/catch` no bloqueante) cuando no hay credenciales SMTP configuradas. |
| **YouTube Data API v3** | `backend/src/integrations/youtubeClient.js` | Ante ausencia de `YOUTUBE_API_KEY` o límite de cuota, sirve tutoriales técnicos curados (`CURATED_MOTO_TUTORIALS`) filtrados por motocicleta y sistema OEM. |
