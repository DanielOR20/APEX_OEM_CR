# Anteproyecto de Ingeniería de Software — APEX OEM CR

**Proyecto:** APEX OEM CR — Plataforma de Trazabilidad 3D, Cotización Comparativa y Logística de Repuestos Originales OEM para Motocicletas en Costa Rica  
**Modalidad:** Aplicación Web Full Stack (B2C / B2B) con Integración IoT, Analítica Financiera BCCR, Automatización n8n e IA Determinista  
**Marco Normativo Aplicable:** Ley N.° 8968 (PRODHAB), Ley N.° 8454 (Documentos Electrónicos), Ley N.° 7472 (Defensa del Consumidor)  
**Versión:** 1.0 · vigente sobre rama `main`

---

## 1. Planteamiento del Problema en Costa Rica

El mercado de motocicletas de competición, Motocross, Enduro y Off-Road en Costa Rica (Yamaha, Honda, KTM, Husqvarna, GasGas, Kawasaki, Suzuki, Beta, Sherco y Kayo, en modelos históricos y actuales **1988–2027**) enfrenta cinco fricciones críticas que afectan tanto a pilotos particulares como a talleres especializados:

1. **Incertidumbre de compatibilidad técnica por código OEM y año:** los compradores suelen adquirir repuestos mediante mensajería informal sin validar el código de fabricante (`oem_code`), cadenas de reemplazo oficial (`superseded_by_code`) ni la ubicación anatómica de montaje en el ensamble de la motocicleta.
2. **Opacidad de precios y brecha cambiaria (USD vs. CRC):** el costo real de importar una pieza versus comprarla en inventario local en Costa Rica rara vez desglosa flete internacional, aranceles, IVA (13 %) ni el tipo de cambio oficial del **Banco Central de Costa Rica (BCCR)**.
3. **Ausencia de trazabilidad logística y documental:** al realizar pedidos bajo importación o despacho local no existe una bitácora auditable por hitos desde origen hasta entrega, ni evidencia documental vinculada a garantías.
4. **Falta de mantenimiento preventivo basado en horas reales de motor:** las motos Off-Road miden desgaste por **horas de motor** (no por odómetro vial), lo que genera fallas prematuras cuando no se correlacionan las lecturas del horómetro con kits OEM y alertas preventivas.
5. **Riesgo de incumplimiento en privacidad de datos personales:** la gestión manual de cédulas, direcciones exactas y comprobantes de pago sin cifrado en reposo ni mecanismos formales ARCO expone a los usuarios frente a lo dispuesto por la **Ley N.° 8968**.

---

## 2. Justificación

### 2.1 Justificación Técnica y Operativa
Consolidar en una única plataforma web un **visor 3D interactivo (`Three.js`)** mapeado 1:1 a un catálogo OEM estructurado en **MySQL 8 (Sequelize ORM)** reduce drásticamente errores de compra y devoluciones por incompatibilidad. Asimismo, el registro estructurado de horas de motor mediante adaptadores BLE/ESP32/manual permite convertir el mantenimiento reactivo en mantenimiento preventivo auditable.

### 2.2 Justificación Económica y Comercial (Costa Rica)
La comparación transparente entre **inventario local inmediato en talleres costarricenses** e **importación directa** (convertida dinámicamente con los indicadores `317`/`318` del BCCR) optimiza el presupuesto del comprador, formaliza la oferta de talleres inscritos ante el **Ministerio de Hacienda** y dinamiza la retención mediante programas de lealtad (`4 mantenimientos = 1 gratis`), descuentos automáticos por cliente frecuente (`3+ pedidos` = 12 % en repuestos complementarios) y seguimiento CRM postventa.

### 2.3 Justificación Regulatoria y de Seguridad
La arquitectura aplica defensa en profundidad (OWASP Top 10 / API Security Top 10): uso estricto de ORM sin SQL nativo crudo, contraseñas con `bcrypt` (12 rondas), cifrado `AES-256-GCM` en reposo para cédula y dirección exacta, bloqueo de acciones destructivas ARCO cuando existen órdenes o garantías activas (`retenido_legal`), y redacción automática de PII antes de consultar modelos LLM externos.

---

## 3. Objetivos

### 3.1 Objetivo General
Desarrollar e implementar una plataforma Full Stack B2C/B2B escalable y auditable para la identificación 3D, comparación de precios en USD/CRC, compra transaccional, seguimiento logístico y gestión de mantenimiento OEM de motocicletas en Costa Rica, garantizando trazabilidad integral y cumplimiento de la Ley N.° 8968.

### 3.2 Objetivos Específicos
1. **Modelar e implementar una base de datos relacional normalizada en MySQL 8 (34 tablas vía Sequelize ORM)** que cubra usuarios y roles (`roles` + `users.role_id`), catálogo vehicular (1988–2027), repuestos OEM, inventario moderado de talleres, órdenes con hitos logísticos, garantías, CRM, telemetría y bitácoras de auditoría.
2. **Construir un módulo de inspección 3D interactivo (`Three.js` / React Three Fiber)** con mapeo anatómico calibrado entre nodos de malla y códigos OEM, enlazado directamente al comparador local/importación y a kits de mantenimiento.
3. **Integrar APIs oficiales y servicios externos con degradación elegante (*graceful degradation*):** BCCR (tipo de cambio), Ministerio de Hacienda (situación tributaria de talleres), NHTSA vPIC (soporte VIN/modelos), WhatsApp Cloud API, Gmail SMTP/OAuth2, YouTube Data API v3 y flujos n8n (`01`, `02`, `03` y bot).
4. **Implementar un sistema de telemetría de horómetro y lealtad verificado en servidor**, con control monotónico anti-anomalías (`HTTP 409` ante retrocesos de horas), soporte Bluetooth/ESP32/offline y cupón `4=1`.
5. **Orquestar 17 agentes especializados (`determinista_con_llm`) bajo OpenRouter** apoyados en RAG dinámico (`LegalPolicy` + `docs/legal/`), asegurando cero cálculos inventados por LLM, sanitización PII y supervisión humana obligatoria.
6. **Garantizar seguridad OWASP y cumplimiento Ley N.° 8968**, validado mediante pruebas automatizadas (`Jest + Supertest`) y compilación productiva (`Vite`).

---

## 4. Alcance Funcional y Delimitaciones

### 4.1 Dentro del Alcance
- **Portal Comprador:** Garaje personal con telemetría de horómetro, Explorador OEM paginado (`3×3`), Visor 3D calibrado, Comparador BCCR, Lista de Deseos con recomendaciones complementarias y descuento cliente frecuente (`3+ pedidos`), Solicitudes de repuestos, Checkout atómico (Tarjeta, PayPal y Efectivo para Clientes de Confianza), Tracking de 6 hitos, Garantías, Perfil/Foto y Derechos ARCO.
- **Portal Taller Colaborador:** Alta con cédula verificada en Hacienda, Inventario OEM con evidencia documental, Copiloto IA de prevalidación, Cotizaciones a solicitudes, Gestión de envíos y Validación de cupones `4=1`.
- **Portal Administrador:** Tablero ejecutivo con gráficas SVG interactivas, Cola de moderación con Selector Visual de Fotos Curadas, Gestión de Modelos 3D, Gobernanza de usuarios y roles, Operaciones/Reclamos, CRM Postventa con sincronización desde garaje, Reporte automatizado de Trazabilidad OEM (CSV/impresión) y Centro de 17 Agentes.
- **Portal Auditor:** Bitácora inmutable `AuditLog`, auditoría de ejecuciones `AiExecutionLog`, cumplimiento Ley N.° 8968 (Agente #12), Trazabilidad de repuestos y analíticas ejecutivas.

### 4.2 Fuera del Alcance
- Emisión directa de Factura Electrónica XML v4.3 ante el Ministerio de Hacienda (la integración actual verifica situación tributaria del taller).
- Toma de decisiones legales o financieras autónomas por IA sin aprobación humana (`auto_closed: false` en garantías, moderación humana obligatoria).

---

## 5. Arquitectura del Sistema

```mermaid
flowchart LR
  U["Cliente Web (React 18, Tailwind, Three.js)"] -->|HTTPS JSON / JWT| API["Backend API (Express 5 + Middlewares OWASP)"]
  API --> SVC["Servicios de Dominio y Pricing BCCR"]
  SVC --> ORM["Repositorios Sequelize ORM"]
  ORM --> DB[("MySQL 8 (34 Tablas Normalizadas)")]
  SVC --> EXT["Integraciones: BCCR, Hacienda, NHTSA, Gmail, WhatsApp, YouTube"]
  SVC --> N8N["Automatizacion n8n (Webhooks 01, 02, 03, Bot)"]
  API --> ORCH["Orquestador 17 Agentes + RAG (LegalPolicy + docs/legal)"]
  ORCH -->|Structured Data sin PII| LLM["OpenRouter / DeepSeek / OpenAI"]
```

---

## 6. Riesgos Identificados y Estrategia de Mitigación

| Riesgo | Impacto | Mitigación Implementada |
|---|---|---|
| Indisponibilidad o latencia de API BCCR / NHTSA / OpenRouter | Degradación en cotización o chat IA | Timeouts acotados (`6000–8000 ms`), caché persistida en `ExchangeRateLog`, catálogo local `MotorcycleCatalog` y respaldo determinista local (`llmClient.js`). |
| Manipulación de precios, stock o doble cobro en checkout | Pérdida financiera y sobreventa | Recálculo exclusivo en servidor (`pricingService.js`), `sequelize.transaction()` con `LOCK.UPDATE` e `idempotency_key` único en `PaymentTransaction`. |
| Adulteración de lecturas del horómetro para evadir alertas o ganar cupones | Fraude en mantenimiento / lealtad | Control monotónico en `motorHoursValidationService.js` (`HTTP 409` y auditoría de anomalías) y umbral `4=1` validado en servidor. |
| Exposición de PII o incumplimiento Ley N.° 8968 | Sanción regulatoria PRODHAB | Cifrado `AES-256-GCM` (`cryptoVault.js`), `bcrypt` (12 rondas), redacción PII hacia logs/LLM y flujo ARCO con retención legal (`retenido_legal`). |
| Despliegue productivo sin secretos seguros o endpoints abiertos | Compromiso de sesiones y webhooks | `validateProductionSecrets()` detiene el arranque si falta `JWT_SECRET` o `DATA_ENCRYPTION_KEY` (`>=32` chars); webhooks fail-closed con HMAC / `x-n8n-secret`. |

*(Detalle completo OWASP en [02_MATRIZ_RIESGOS_OWASP_Y_OPERACION.md](./governance/02_MATRIZ_RIESGOS_OWASP_Y_OPERACION.md) y decisiones arquitectónicas en [03_DECISIONES_ARQUITECTURA_ADR.md](./governance/03_DECISIONES_ARQUITECTURA_ADR.md).)*
