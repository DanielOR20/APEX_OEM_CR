# Carta de Gobernanza de Agentes de Automatización e IA (`AGENTS.md`)

**Plataforma:** APEX OEM CR  
**Alcance:** Orquestador backend ([agentOrchestrator.js](backend/src/services/agents/agentOrchestrator.js)), registro oficial de **17 motores** ([agentRegistry.js](backend/src/services/agents/agentRegistry.js)), cliente LLM OpenRouter/DeepSeek/OpenAI con análisis fundamentado en `structuredSystemData` ([llmClient.js](backend/src/services/agents/llmClient.js)) y base RAG dinámica conectada a `LegalPolicy` + `docs/legal/` ([ragKnowledgeBase.js](backend/src/services/agents/ragKnowledgeBase.js)).

---

## 1. Principio Arquitectónico Rector

APEX OEM CR opera bajo un modelo **determinista primero con síntesis LLM acotada (`determinista_con_llm`)**:

1. **Toda operación matemática, cambiaria (BCCR), contable, de stock, de lealtad (4 mantenimientos = 1 gratis) o telemetría de motor se calcula en código determinista del servidor.** El modelo de lenguaje nunca inventa precios, existencias, códigos OEM ni citas legales.
2. **Trazabilidad obligatoria:** Cada invocación a `/api/v1/ai/agents/:agentNumber/execute` o `/api/v1/ai/background/run-cycle` persiste un registro inmutable en `AiExecutionLog` con latencia, estado (`exitoso`, `bloqueado_politica`, `error`), rol solicitante y entradas redactadas.
3. **Aislamiento RBAC estricto:** Antes de ejecutar lógica de dominio, `agentOrchestrator.executeAgent` valida `agent.allowed_roles.includes(actorUser?.role)`. Todo intento no autorizado responde HTTP `403 FORBIDDEN` y se registra en `AiExecutionLog`.

---

## 2. Catálogo Oficial de los 17 Motores Internos

| # | Nombre Oficial del Motor | Visibilidad | Roles Autorizados | Propósito Funcional y Fuentes de Datos |
|---:|---|---|---|---|
| **1** | **Buscador Inteligente OEM** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Busca piezas OEM en `OemPart` por código, texto libre o síntoma técnico y cadenas `superseded_by_code`; consulta tipo de cambio BCCR vigente. |
| **2** | **Validador de Compatibilidad por Moto/Año** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Cruza el vehículo seleccionado o el garaje personal (`UserGarage`) contra `OemPart` (sin IDOR: fuerza `actorUser.id` para roles no privilegiados) y emite 4 dictámenes (`compatible_exacto`, `compatible_por_reemplazo_oem`, `no_compatible`, `evidencia_insuficiente`). |
| **3** | **Asistente Contextual dentro del Visor 3D** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Explica función técnica, montaje y piezas adyacentes del nodo 3D (`mesh_node_id`, `Model3DAsset`, `OemPart`) enriquecido por `ragKnowledgeBase`. |
| **4** | **Comparador Inteligente Local vs. Importación** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Resume ofertas reales en estado `aprobado_produccion` delegando cálculos totales USD/CRC y flete a `pricingService`. |
| **5** | **Asistente de Solicitudes de Piezas No Publicadas** | `visible` | `comprador`, `admin` | Estructura requerimientos técnicos cuando el repuesto no existe en catálogo local y sugiere códigos OEM candidatos de `OemPart`. |
| **6** | **Cotizador y Armador Inteligente de Kits de Mantenimiento** | `visible` | `comprador`, `colaborador`, `admin` | Agrupa repuestos por `motorcycle_id` con precio de referencia válido y calcula cotización comparativa vía `pricingService`. |
| **7** | **Copiloto del Taller Colaborador** | `visible` | `colaborador`, `admin` | Verifica formato OEM (`^[A-Za-z0-9.-]{5,30}$`), presencia de `evidence_url` y coherencia antes de enviar publicaciones a cola de moderación. |
| **8** | **Asistente Conversacional con RAG Técnico y de Políticas** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Responde consultas de normativa Ley N.° 8968, garantía o técnica indexando dinámicamente `docs/legal/` y `LegalPolicy` vía `ragKnowledgeBase`; si no hay evidencia (`minScore = 0.2`), declara ausencia de respaldo. |
| **9** | **Analista de Reclamos y Garantías** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Evalúa evidencia de `WarrantyClaim` conforme a la Política de Garantía OEM v1.4 y sugiere acción sin cerrar el reclamo (`auto_closed: false`). |
| **10** | **Analista de Reportes Ejecutivos** | `visible` | `admin`, `auditor` | Consolida KPIs de vehículos, piezas OEM, cobertura de catálogo, tasa de aprobación de talleres y cuellos de botella operativos. |
| **11** | **Asistente Contable y de Conciliación** | `visible` | `admin`, `auditor` | Concilia montos de repuesto, flete aéreo, aduanas CR, envío local, margen plataforma y liquidación de talleres frente al tipo de cambio BCCR (`exchangeRateService`). |
| **12** | **Auditor de Cumplimiento Ley N.° 8968** | `segundo_plano` | `admin`, `auditor` | Audita políticas legales activas, consentimientos (`UserConsent`), anonimizaciones y solicitudes ARCO pendientes o retenidas (`DataDeletionRequest`) calculando `compliance_score`. |
| **13** | **Moderador Automático de Originalidad y Publicaciones** | `segundo_plano` | `admin` | Evalúa ítems en `pendiente_aprobacion` validando formato OEM, vigencia `superseded_by_code`, `evidence_url` y coherencia logística (`availability_type` vs `delivery_days`). |
| **14** | **Detector Estadístico de Precios y Dumping** | `segundo_plano` | `admin`, `auditor` | Calcula mediana de precios por `oem_part_id` entre talleres y desviación vs `reference_usd` detectando sobreprecios (`>40%`) y dumping (`<-40%`). |
| **15** | **Orquestador de Alertas de Stock, Horómetro y CRM** | `segundo_plano` | `admin`, `colaborador` | Detecta publicaciones aprobadas en CR y cruza motos en `UserGarage` con horómetro alto para alimentar alertas CRM de postventa. |
| **16** | **Monitor Predictivo de Trazabilidad Logística** | `segundo_plano` | `admin`, `auditor` | Aplica SLA diferenciado (`24h` local CR vs `72h` importación) sobre órdenes `en_transito` clasificando `riesgo_moderado` y `critico_estancado`. |
| **17** | **Recomendador de Deseos y Compra Complementaria** | `visible` | `comprador`, `colaborador`, `admin`, `auditor` | Analiza historial de `Order`, `OrderItem`, `WishlistAlert` y `UserGarage` en MySQL para recomendar repuestos complementarios aplicando descuento automático del 12% por cliente frecuente (3+ pedidos válidos). |

---

## 3. Reglas de Sanitización PII y Defensa Anti-Inyección

1. **Redacción PII en Auditoría (`agentOrchestrator.js`):**
   - `redactPiiString` sustituye encabezados `Bearer <JWT>` por `Bearer [TOKEN_REDACTED]`, correos electrónicos por `[EMAIL_REDACTED]` y teléfonos de Costa Rica por `[PHONE_REDACTED]` antes de grabar `sanitized_input` en `AiExecutionLog`.
   - `sanitizeForAudit` redacta explícitamente las llaves `password`, `password_hash`, `token` y `secret` con `[REDACTED]` hasta una profundidad máxima de 4 niveles y trunca textos a 1,000 caracteres.
2. **Redacción PII hacia Proveedores Externos (`llmClient.js`):**
   - `sanitizePromptText` y `sanitizeStructuredData` eliminan correos, teléfonos, cédulas (`national_id`), direcciones exactas (`exact_address`) y credenciales antes de enviar el contexto real (`structuredSystemData`) mediante `generateGroundedAgentAnalysis` a OpenRouter (`openai/gpt-4o-mini`, proveedor por defecto `AI_PROVIDER=openrouter`), DeepSeek (`deepseek-chat`) u OpenAI (`gpt-4o-mini`).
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
| **Proveedores LLM (OpenRouter / DeepSeek / OpenAI)** | `backend/src/services/agents/llmClient.js` | Con `AI_PROVIDER=openrouter` (por defecto), envía `structuredSystemData` sanitizado + resumen determinista cuando hay API key y `NODE_ENV !== 'test'`. En ausencia de API key, en `NODE_ENV=test`, timeout (`8000 ms`) o modo `hybrid_local`, retorna `usedFallback: true` con el resumen determinista verificado (`deterministic_local`). |
| **Banco Central de Costa Rica (BCCR)** | `backend/src/integrations/bccrIntegration.js`, `exchangeRateService.js` | Timeout de `6000 ms` con reintento automático (`MAX_ATTEMPTS = 2`); ante indisponibilidad utiliza el último tipo de cambio persistido en `ExchangeRateLog`. |
| **NHTSA vPIC API** | `backend/src/integrations/nhtsaClient.js`, `catalogService.js` | Timeout por `AbortController` (`6000 ms`); si la API gubernamental falla, la UI y el garaje operan con el catálogo local en `MotorcycleCatalog`. |
| **WhatsApp Cloud API** | `backend/src/integrations/whatsappClient.js` | Si no hay `WHATSAPP_ACCESS_TOKEN`, responde en modo simulado estructurado (`simulated: true`) y provee enlace directo oficial `https://wa.me/...`. |
| **Gmail SMTP / OAuth2** | `backend/src/integrations/gmailClient.js` | Las confirmaciones transaccionales y alertas de horómetro no bloquean el checkout ni el registro de horas (`try/catch` no bloqueante) cuando no hay credenciales SMTP configuradas. |
| **YouTube Data API v3** | `backend/src/integrations/youtubeClient.js` | Ante ausencia de `YOUTUBE_API_KEY` o límite de cuota, sirve tutoriales técnicos curados (`CURATED_MOTO_TUTORIALS`) filtrados por motocicleta y sistema OEM. |
