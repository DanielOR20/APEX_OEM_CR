# Cronograma del Proyecto y Plan de Entregas — APEX OEM CR

**Documento:** Planificación por Fases / Sprints e Hitos Verificados  
**Metodología:** Desarrollo Iterativo Incremental + Control de Versiones Atómico en Git

---

## 1. Mapa Secuencial de Fases

```mermaid
flowchart LR
  F1["Fase 1 · Analisis y Arquitectura"] --> F2["Fase 2 · BD MySQL 8 y Seguridad Core"]
  F2 --> F3["Fase 3 · Integraciones CR y Flujos n8n"]
  F3 --> F4["Fase 4 · Frontend iOS, 3D, IoT y Lealtad"]
  F4 --> F5["Fase 5 · 17 Agentes IA, CRM, Graficas y Trazabilidad"]
  F5 --> F6["Fase 6 · Auditoria OWASP, Pruebas y Deploy"]
```

---

## 2. Desglose de Sprints / Fases, Hitos y Entregables

| Fase / Sprint | Periodo Estimado | Objetivos Técnicos Clave | Entregables Verificados en Repositorio |
|---|---|---|---|
| **Fase 1 · Análisis, Requerimientos y Marca** | Semanas 1–2 | Levantamiento del mercado MX/Enduro CR, definición de arquitectura de 6 capas, sistema de diseño Apple iOS Glass y marco legal Ley N.° 8968. | `docs/ANTEPROYECTO.md`, `docs/REQUERIMIENTOS_Y_HU.md`, `docs/LIBRO_DE_MARCA_Y_MOCKUPS.md`, `docs/governance/03_DECISIONES_ARQUITECTURA_ADR.md`, `tailwind.config.js` |
| **Fase 2 · Base de Datos Relacional y Seguridad Base** | Semanas 3–4 | Diseño e implementación de 34 tablas en MySQL 8 vía migraciones idempotentes Sequelize, modelo normalizado `Role`, autenticación JWT + `bcrypt`, cifrado `AES-256-GCM` y flujos ARCO. | `backend/src/models/*` (34 modelos), `backend/src/migrations/202612010001..202612110001`, `cryptoVault.js`, `authMiddleware.js`, `privacyService.js`, `docs/DIAGRAMA_ER.md`, `docs/DICCIONARIO_DATOS.md` |
| **Fase 3 · Integraciones Oficiales y Webhooks n8n** | Semanas 5–6 | Conexión resiliente a BCCR (XML indicadores 317/318), Ministerio de Hacienda (`/fe/ae`), NHTSA vPIC, Gmail SMTP/OAuth2, WhatsApp Cloud API y automatizaciones n8n. | `backend/src/integrations/*` (`bccrIntegration.js`, `haciendaIntegration.js`, `nhtsaClient.js`, `gmailClient.js`, `whatsappClient.js`, `n8nClient.js`), `n8n-workflows/*` (`01`, `02`, `03`, `apex_whatsapp_bot`) |
| **Fase 4 · Frontend 3D, Catálogo OEM 1988–2027, IoT y Lealtad** | Semanas 7–9 | Visor 3D calibrado (`Three.js`), fondo cinético GPU, catálogo de 10 marcas y 18 kits OEM con fotos curadas, adaptadores BLE/ESP32/Manual anti-anomalías (`HTTP 409`), checkout atómico y programa `4=1`. | `OemAssemblyViewer3D.jsx`, `MotoKineticBackground.jsx`, `BuyerGaragePage.jsx`, `seedOemCatalog.js`, `partImageMapper.js`, `motorHoursValidationService.js`, `loyaltyService.js`, `paymentGatewayService.js` |
| **Fase 5 · 17 Agentes IA (OpenRouter + RAG), CRM y Analíticas** | Semanas 10–11 | Orquestador de 17 motores con `structuredSystemData` sanitizado, RAG vivo (`LegalPolicy` + `docs/legal/`), CRM Postventa con alertas de horómetro, gráficas SVG en todos los tableros, Selector Visual de Fotos y Trazabilidad CSV/PDF. | `agentOrchestrator.js`, `llmClient.js`, `ragKnowledgeBase.js`, `AGENTS.md`, `AdminCrmTab.jsx`, `ApexCharts.jsx`, `PartsTraceabilityReportPanel.jsx`, `AdminModerationPage.jsx`, `BuyerWishlistPage.jsx` |
| **Fase 6 · Endurecimiento OWASP, QA y Despliegue Cloud** | Semana 12 | Corrección de brechas críticas (secretos obligatorios en producción, Google OAuth fail-closed, HMAC WhatsApp, anti-IDOR, protección `/uploads`), suite Jest/Supertest, compilación Vite y estructura Gitflow (`main`, `develop`, `feature/*`, `fix/*`). | `backend/src/tests/*.test.js`, `SECURITY.md`, `README.md`, `docs/governance/01..02`, `docs/legal/*`, ramas Gitflow en GitHub |

---

## 3. Criterios de Aceptación del Hito Final (Despliegue y Rúbrica)

| Área Evaluada | Criterio de Cumplimiento | Evidencia Verificable |
|---|---|---|
| **Base de Datos y ORM** | Cero SQL nativo crudo; migraciones idempotentes ejecutables sobre MySQL limpio y nube (Aiven SSL). | `backend/src/migrations/*` y `models.test.js` |
| **Seguridad e Integridad** | Validación fail-closed en producción (`validateProductionSecrets`), HMAC WhatsApp, JWT validado en BD, `AES-256-GCM` y transacciones con `LOCK.UPDATE`. | `backend/src/tests/` y `SECURITY.md` |
| **IA, RAG y Automatización** | `AI_PROVIDER=openrouter` con contexto real sanitizado, RAG conectado a `LegalPolicy` + `docs/legal/`, y disparo n8n `02`/`03` con `x-n8n-secret`. | `agentsAndN8n.test.js` y `AGENTS.md` |
| **Documentación y Gitflow** | `README.md` completo, anteproyecto, requerimientos/HU, libro de marca, cronograma, diagrama ER, diccionario de datos y ramas Gitflow sincronizadas en GitHub. | `docs/` y repositorio remoto `origin` |
