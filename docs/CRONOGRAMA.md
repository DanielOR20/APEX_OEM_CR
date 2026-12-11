# Cronograma del Proyecto y Plan de Entregas — APEX OEM CR

**Documento:** Planificación por Fases / Sprints e Hitos Verificados con Trazabilidad de Fechas  
**Metodología:** Desarrollo Iterativo Incremental + Control de Versiones Atómico en Git  
**Periodo Documentado:** 17 de noviembre de 2026 al 11 de diciembre de 2026 (Hitos clave: **3 de diciembre** y **9–11 de diciembre de 2026**)

---

## 1. Mapa Secuencial de Fases

```mermaid
flowchart LR
  F1["Fase 1 · Analisis y Arquitectura"] --> F2["Fase 2 · BD MySQL 8 y Seguridad Core"]
  F2 --> F3["Fase 3 · Integraciones CR y Flujos n8n"]
  F3 --> F4["Fase 4 · Frontend iOS, 3D, IoT y Lealtad"]
  F4 --> F5["Fase 5 · 17 Agentes IA, CRM, Graficas y Trazabilidad"]
  F5 --> F6["Fase 6 · Auditoria OWASP, Pruebas y Entregables"]
```

---

## 2. Cronograma Cronológico Detallado por Fecha

| Fecha | Día | Actividad | RF / HU | Entregable | Estado |
|---|---|---|---|---|---|
| 17-nov-2026 | Martes | Levantamiento del mercado MX/Enduro CR, definición de arquitectura de 6 capas y marco legal Ley N.° 8968 | RF-01, RF-04 | `docs/ANTEPROYECTO.md`, `docs/governance/03_DECISIONES_ARQUITECTURA_ADR.md` | Completado |
| 20-nov-2026 | Viernes | Diseño de sistema visual iOS Glass, tokens HEX/RGB/CMYK y logotipo hexagonal `ApexLogo` | RF-08, RNF-08 | `tailwind.config.js`, `index.css`, `ApexLogo.jsx` | Completado |
| 25-nov-2026 | Miércoles | Modelado inicial relacional MySQL 8 y definición de historia de usuario por roles | RF-03, RF-05..RF-16 | `docs/REQUERIMIENTOS_Y_HU.md`, esquemas base Sequelize | Completado |
| 01-dic-2026 | Martes | Migraciones core Sequelize (`202612010001`, `202612010002`), modelos de usuarios, catálogo, órdenes y medios | RF-01..RF-06, RF-12 | `backend/src/migrations/20261201*`, `backend/src/models/*` | Completado |
| 02-dic-2026 | Miércoles | Extensión de talleres ante Hacienda, BCCR (`317`/`318`), lealtad `4=1`, pasarelas y telemetría | RF-09, RF-12, RF-14, RF-17 | `202612020001..202612020002`, `bccrIntegration.js`, `haciendaIntegration.js` | Completado |
| **03-dic-2026** | **Jueves** | **Hito Núcleo Backend y Telemetría:** Control monotónico de horómetro (`HTTP 409`), adaptadores BLE/ESP32 y pruebas core | **RF-13, HU-C04, RNF-04** | `202612030001-extend-motor-hours-telemetry.js`, `motorHoursValidationService.js`, suite `motorHoursAndHardware.test.js` | **Completado** |
| 04-dic-2026 | Viernes | Ampliación cifrado `AES-256-GCM` en columnas PII (`national_id`, `exact_address`), foto garaje e ítems de órdenes | RF-04, RNF-02, HU-C05 | `202612040001..202612040004`, `cryptoVault.js`, generación inicial de fotos | Completado |
| 06-dic-2026 | Domingo | Expansión de catálogo OEM **1988–2027** (10 marcas) y **18 kits** de mantenimiento; footer fijo y fondo cinético GPU | RF-06, RF-07, RNF-08 | `202612060001`, `seedOemCatalog.js`, `MotoKineticBackground.jsx`, `Footer.jsx` | Completado |
| 07-dic-2026 | Lunes | Avatar circular de perfil, redirección inicial al catálogo, calibración 1:1 del Visor 3D `Three.js` y limpieza asistente | RF-04, RF-08, HU-C01 | `202612070001..202612070002`, `OemAssemblyViewer3D.jsx`, `studio3dController.js` | Completado |
| 08-dic-2026 | Martes | Módulo CRM y Postventa MX/Enduro vinculado a garajes, foto curada con manifest y robustecimiento de 16 agentes | RF-18, RF-19, HU-A02 | `202612080001-create-crm-leads.js`, `AdminCrmTab.jsx`, `partPhotosManifest.json` | Completado |
| **09-dic-2026** | **Miércoles** | **Hito Analítica y Experiencia Compra:** Agente #17 (12% descuento cliente frecuente `3+`), gráficas SVG reales, Trazabilidad CSV/PDF y Selector Visual de Fotos | **RF-10, RF-18, RF-20, RF-21, HU-C03, HU-U01** | `wishlistService.js`, `ApexCharts.jsx`, `PartsTraceabilityReportPanel.jsx`, `AdminModerationPage.jsx` | **Completado** |
| **10-dic-2026** | **Jueves** | **Hito Endurecimiento Seguridad & Funcionalidad:** Secretos obligatorios prod, OAuth/WhatsApp fail-closed, anti-IDOR, OTP Gmail, baja con contraseña y BCCR history | **RF-02, RF-03, RF-04, RNF-01..RNF-09** | `authMiddleware.js`, `webhookAuthMiddleware.js`, `privacyService.js`, `integrationRoutes.js`, `securityAudit.test.js` | **Completado** |
| **11-dic-2026** | **Viernes** | **Hito Cierre Final Rúbrica:** OpenRouter JSON `decision` + alertas `AuditLog`, RAG vivo (`LegalPolicy`+`.md`), webhooks n8n `02`/`03`, tabla `roles`, cookie `httpOnly` + `validate()`, DOCX, Cronograma, Libro Marca CMYK y mockups por módulo | **RF-03, RF-22..RF-24, RNF-05..RNF-12** | `202612110001`, `aiAgentsFacadeService.js`, `AiDecisionCard.jsx`, `README.md`, `Anteproyecto_APEX_OEM_CR.docx`, `mockups/**/*.svg`, ramas Gitflow | **Completado** |

---

## 3. Desglose Resumido por Sprints / Fases

| Fase / Sprint | Periodo | Objetivos Técnicos Clave | Entregables Verificados en Repositorio |
|---|---|---|---|
| **Fase 1 · Análisis, Requerimientos y Marca** | Noviembre 2026 (Semanas 1–2) | Levantamiento del mercado MX/Enduro CR, arquitectura de 6 capas, sistema Apple iOS Glass y marco Ley N.° 8968. | `docs/ANTEPROYECTO.md`, `docs/REQUERIMIENTOS_Y_HU.md`, `docs/LIBRO_DE_MARCA_Y_MOCKUPS.md`, `docs/governance/03_DECISIONES_ARQUITECTURA_ADR.md` |
| **Fase 2 · Base de Datos Relacional y Seguridad** | 01–04 dic 2026 | 34 modelos Sequelize ORM, migraciones idempotentes, tabla normalizada `roles`, JWT revocable + `httpOnly`, `bcrypt` 12 rondas y `AES-256-GCM`. | `backend/src/models/*`, `backend/src/migrations/20261201..20261211`, `cryptoVault.js`, `authMiddleware.js`, `docs/DIAGRAMA_ER.md`, `docs/DICCIONARIO_DATOS.md` |
| **Fase 3 · Integraciones CR y Webhooks n8n** | 02–11 dic 2026 | BCCR XML, Ministerio de Hacienda (`/fe/ae`), NHTSA vPIC, Gmail SMTP/OAuth2, WhatsApp Cloud API y workflows n8n `01`, `02`, `03` y bot. | `backend/src/integrations/*` (`bccrIntegration.js`, `haciendaIntegration.js`, `nhtsaClient.js`, `gmailClient.js`, `whatsappClient.js`, `n8nClient.js`), `n8n-workflows/*` |
| **Fase 4 · Frontend 3D, Catálogo OEM, IoT y Lealtad** | 03–08 dic 2026 | Visor 3D calibrado (`Three.js`), fondo cinético GPU, 10 marcas 1988–2027, 18 kits OEM, adaptadores BLE/ESP32/Manual y lealtad `4=1`. | `OemAssemblyViewer3D.jsx`, `MotoKineticBackground.jsx`, `BuyerGaragePage.jsx`, `seedOemCatalog.js`, `partImageMapper.js`, `loyaltyService.js` |
| **Fase 5 · 17 Agentes IA, CRM y Analíticas** | 08–11 dic 2026 | 17 agentes con decisión JSON (`razonamiento_llm_con_datos`), alertas `AuditLog`, RAG vivo, CRM Postventa, gráficas SVG y Trazabilidad CSV/PDF. | `agentOrchestrator.js`, `llmClient.js`, `ragKnowledgeBase.js`, `aiAgentsFacadeService.js`, `AiDecisionCard.jsx`, `ApexCharts.jsx`, `PartsTraceabilityReportPanel.jsx` |
| **Fase 6 · Endurecimiento OWASP, Entregables y Gitflow** | 10–11 dic 2026 | Secretos sin fallback en `env.js`, validación Zod `validate()`, limpieza huérfanos, Anteproyecto `.docx`, mockups SVG completos y ramas Gitflow. | `backend/src/tests/*.test.js`, `package.json`, `README.md`, `docs/entregables/Anteproyecto_APEX_OEM_CR.docx`, `docs/entregables/mockups/**/*.svg` |

---

## 4. Criterios de Aceptación del Hito Final (Despliegue y Rúbrica)

| Área Evaluada | Criterio de Cumplimiento | Evidencia Verificable |
|---|---|---|
| **Base de Datos y ORM** | Cero SQL nativo crudo; 34 tablas en Sequelize con migraciones idempotentes aptas para MySQL 8 / Aiven SSL. | `backend/src/migrations/*` y `models.test.js` |
| **Seguridad e Integridad** | Validación fail-closed sin secretos fallback, cookies `httpOnly` cross-site Vercel/Render, `validate()` Zod, HMAC WhatsApp, JWT validado en BD y `LOCK.UPDATE`. | `backend/src/tests/` (`securityAudit.test.js`) y `SECURITY.md` |
| **IA, RAG y Automatización** | `AI_PROVIDER=openrouter` con decisión JSON y alertas reales en `AuditLog`, citas RAG `[{ source, title, version }]` y disparo n8n `02`/`03` con `x-n8n-secret`. | `agentsAndN8n.test.js`, `AiDecisionCard.jsx` y `AGENTS.md` |
| **Documentación y Gitflow** | `README.md` auditado (`npm test` en raíz), anteproyecto `.docx`, requerimientos/HU, libro de marca CMYK, cronograma fechado, mockups SVG de todos los módulos y ramas Gitflow. | `docs/` y repositorio remoto `origin` |
