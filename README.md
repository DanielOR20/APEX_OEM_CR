# APEX OEM CR

> **Plataforma B2C/B2B de trazabilidad técnica, cotización comparativa y logística integral de repuestos originales OEM para motocicletas en Costa Rica**, con visor 3D interactivo, telemetría de horómetro, cumplimiento Ley N.° 8968 y tipo de cambio oficial BCCR.

---

## Tabla de Contenidos

1. [Descripción Ejecutiva](#1-descripción-ejecutiva)
2. [Stack Tecnológico](#2-stack-tecnológico)
3. [Arquitectura por Capas, Roles y Motores IA](#3-arquitectura-por-capas-roles-y-motores-ia)
4. [Instalación Local en Windows PowerShell](#4-instalación-local-en-windows-powershell)
5. [Pruebas Automatizadas y Compilación](#5-pruebas-automatizadas-y-compilación)
6. [Variables de Entorno (`backend/.env` y `frontend/.env`)](#6-variables-de-entorno-backendenv-y-frontendenv)
7. [Documentación Técnica y Académica (`docs/`)](#7-documentación-técnica-y-académica-docs)

---

## 1. Descripción Ejecutiva

**APEX OEM CR** resuelve la fragmentación, desinformación de compatibilidad y falta de trazabilidad en la compra de repuestos originales OEM para motocicletas **Motocross, Enduro y Off-Road** en Costa Rica (catálogo histórico **1988–2027** de marcas como Yamaha, Honda, KTM, Husqvarna, GasGas, Kawasaki, Suzuki, Beta, Sherco y Kayo):

- **Identificación 3D interactiva (`Three.js`):** inspección de ensambles y selección por nodo de malla con calibración 1:1 hacia códigos OEM reales y kits de mantenimiento completos.
- **Comparador Local CR vs. Importación en tiempo real:** integración oficial con el **Banco Central de Costa Rica (BCCR)** (indicadores `317`/`318`) para cálculo transparente en USD y CRC, IVA 13 %, flete e importación.
- **Garaje Personal y Telemetría de Horómetro:** registro de motocicletas (asistido por **NHTSA vPIC**), planes de mantenimiento preventivo, lectura BLE/ESP32/manual con validación monotónica anti-anomalías y programa de lealtad **`4 mantenimientos = 1 gratis`**.
- **Marketplace Regulado y Logística de 6 Hitos:** verificación tributaria de talleres con **Ministerio de Hacienda**, cola de moderación administrativa, pasarelas atómicas (Tarjeta, PayPal y Efectivo para Clientes de Confianza) y seguimiento puerta a puerta con reclamos de garantía.
- **Cumplimiento Normativo Costarricense:** privacidad y derechos ARCO bajo **Ley N.° 8968** (cifrado `AES-256-GCM` en reposo de cédula y dirección exacta, redacción PII y retención legal), validez documental (**Ley N.° 8454**) y transparencia al consumidor (**Ley N.° 7472**).

---

## 2. Stack Tecnológico

| Capa | Tecnologías y Versiones Verificadas |
|---|---|
| **Frontend Web & 3D** | React `18.3.1`, Vite `5.4.11`, React Router DOM `6.28.0`, Tailwind CSS `3.4.15`, Three.js `0.170.0`, `@react-three/fiber` `8.17.10`, `@react-three/drei` `9.117.3`, Lucide React `0.468.0`, Axios `1.7.9` |
| **Backend API** | Node.js (ESM), Express `5.3.0`, Sequelize ORM `6.37.8`, Zod `4.6.7`, JWT (`jsonwebtoken` `9.0.3`), `bcryptjs` `3.0.3`, Helmet `8.3.0`, Express Rate Limit `8.7.5`, HPP `0.2.3`, Multer `2.5.0`, Swagger UI Express `5.0.1` |
| **Base de Datos** | MySQL 8 (`mysql2` `3.26.0`) con 34 modelos Sequelize, migraciones idempotentes (`backend/src/migrations/`) y seeders transaccionales |
| **IA & Automatización** | Orquestador de **17 agentes** (`determinista_con_llm`) vía **OpenRouter** (proveedor por defecto), DeepSeek y OpenAI; RAG dinámico sobre `LegalPolicy` + `docs/legal/`; **4 flujos n8n** (`01` BCCR, `02` aprobación/logística, `03` baja ARCO, bot WhatsApp) |
| **Integraciones Externas** | BCCR XML API, Ministerio de Hacienda (`/fe/ae`), NHTSA vPIC API, WhatsApp Cloud API (HMAC `X-Hub-Signature-256`), Gmail SMTP/OAuth2, YouTube Data API v3, Google Sign-In |
| **Pruebas & QA** | Jest `30.5.2` (con soporte ESM `--experimental-vm-modules`), Supertest `7.3.2` y Vite Build |

---

## 3. Arquitectura por Capas, Roles y Motores IA

```text
APEX-OEM-CR/
├── backend/
│   └── src/
│       ├── agents/         # Re-exports de compatibilidad; la lógica de los 17 agentes vive en services/agents/
│       ├── config/         # env.js, database.js, swagger.js, constants.js, partPhotosManifest.json
│       ├── controllers/    # Controladores HTTP delgados
│       ├── integrations/   # BCCR, Hacienda, NHTSA, WhatsApp, Gmail, YouTube, n8nClient
│       ├── middlewares/    # JWT + validación en BD, RBAC, sanitización, magic bytes upload, rate limit
│       ├── migrations/     # Migraciones idempotentes MySQL 8 (Sequelize)
│       ├── models/         # 34 modelos Sequelize ORM (incluye Role y User.role_id)
│       ├── repositories/   # Acceso a datos y consultas Sequelize parametrizadas
│       ├── seeders/        # Catálogo 1988–2027, kits, telemetría, lealtad, CRM y fotos curadas
│       ├── services/       # Lógica de negocio, checkout atómico, CRM, trazabilidad y ARCO
│       ├── tests/          # Suites unitarias y de integración (Jest + Supertest)
│       └── utils/          # cryptoVault.js (AES-256-GCM), ssrfGuard.js, partImageMapper.js
├── frontend/
│   └── src/
│       ├── api/            # httpClient (Axios con baseURL dinámica sin URLs quemadas en prod)
│       ├── components/     # Navbar, Footer, MotoKineticBackground, OemAssemblyViewer3D, ApexCharts
│       ├── context/        # AuthContext y gestión de sesión
│       ├── controllers/    # Lógica UI por dominio (incluye studio3dController.js)
│       ├── middlewares/    # AuthMiddleware, RoleMiddleware, DeliveryProfileMiddleware
│       ├── migrations/     # Esquema localStorage versionado (v1, v2 cola BLE, v3 carrito)
│       ├── models/         # Modelos de vista y normalización en cliente
│       ├── pages/          # Vistas por rol (buyer, workshop, admin, auditor, ai, legal)
│       ├── routes/         # AppRoutes, routePaths, publicRoutes, buyerRoutes, workshopRoutes, adminRoutes
│       └── services/       # Clientes de API y almacenamiento offline
├── n8n-workflows/          # Workflows exportados 01, 02, 03 y apex_whatsapp_bot
├── docs/                   # Documentación técnica, ER, diccionario, gobernanza, legal y académica
├── AGENTS.md               # Carta de gobernanza oficial de los 17 agentes
└── SECURITY.md             # Política de seguridad y divulgación responsable
```

### Roles del Sistema (`roles` + RBAC)

| Rol | Código en BD | Capacidades Principales |
|---|---|---|
| **Comprador** | `comprador` | Garaje con horómetro, Explorador OEM y Visor 3D, Lista de Deseos (con recomendaciones complementarias y 12 % OFF a partir de 3 pedidos), Solicitudes de Piezas, Checkout, Tracking de Órdenes, Garantías, Lealtad `4=1` y Derechos ARCO. |
| **Taller Colaborador** | `colaborador` | Registro con validación Hacienda, Gestión de Inventario OEM y evidencias documentales, Respuesta a Solicitudes de Compradores, Despacho de Órdenes, Validación de Cupones de Lealtad y Copiloto IA. |
| **Administrador** | `admin` | Dashboard Ejecutivo con analíticas, Moderación de Talleres/Inventario y Selector Visual de Fotos Curadas, Administración de Modelos 3D, Gestión de Usuarios/Roles, Operaciones y Reclamos, CRM Postventa, Reporte de Trazabilidad y Centro de 17 Agentes. |
| **Auditor** | `auditor` | Supervisión de solo lectura/auditoría sobre `AuditLog`, `AiExecutionLog`, Cumplimiento Ley N.° 8968 (Agente #12), Trazabilidad de Repuestos OEM (exportación CSV/PDF) y Analítica Operativa. |

### Resumen de los 17 Agentes Especializados ([AGENTS.md](./AGENTS.md))

- **Capa 1 · Descubrimiento, Compatibilidad y Visor 3D:** `#1` Buscador OEM, `#2` Validador de Compatibilidad Garaje/Moto, `#3` Asistente Contextual Visor 3D, `#5` Estructurador de Piezas No Publicadas, `#17` Recomendador de Deseos y Compra Complementaria (12 % OFF cliente frecuente 3+ pedidos).
- **Capa 2 · Cotización BCCR, Talleres y Garantías:** `#4` Comparador Local vs. Importación, `#6` Armador de Kits de Mantenimiento, `#7` Copiloto del Taller Colaborador, `#8` Asistente Conversacional RAG (`LegalPolicy` + `docs/legal/`), `#9` Analista de Reclamos y Garantías (`auto_closed: false`).
- **Capa 3 · Dirección, Finanzas BCCR y Ley 8968:** `#10` Analista de Reportes Ejecutivos, `#11` Asistente Contable y Conciliación BCCR, `#12` Auditor Autónomo de Cumplimiento Ley N.° 8968 (`segundo_plano`).
- **Capa 4 · Motores Autónomos de Riesgo, CRM y Logística (`segundo_plano`):** `#13` Moderador Automático de Originalidad OEM, `#14` Detector Estadístico de Sobreprecios y Dumping, `#15` Orquestador de Stock Local, Rebajas y Horómetro CRM, `#16` Monitor Predictivo Logístico con SLA diferenciado (24h CR vs. 72h importación).

---

## 4. Instalación Local en Windows PowerShell

> **Prerrequisitos:** Node.js `20 LTS` (o superior), MySQL `8.0+` y Git en Windows 11 con PowerShell.

```powershell
# 1. Clonar el repositorio e ingresar al proyecto
git clone https://github.com/DanielOR20/APEX_OEM_CR.git
Set-Location ".\APEX-OEM-CR"

# 2. Instalar dependencias de backend y frontend
npm --prefix ".\backend" install
npm --prefix ".\frontend" install

# 3. Crear archivos de variables de entorno desde las plantillas
Copy-Item ".\backend\.env.example" ".\backend\.env"
Copy-Item ".\frontend\.env.example" ".\frontend\.env"
# Edite backend\.env con sus credenciales locales de MySQL (DB_HOST, DB_NAME, DB_USER, DB_PASSWORD)

# 4. Ejecutar migraciones Sequelize (crea las 34 tablas de forma idempotente)
npm --prefix ".\backend" run migrate

# 5. Sembrar datos base, catálogo OEM, kits, telemetría y políticas Ley N.° 8968
npm --prefix ".\backend" run seed
npm --prefix ".\backend" run seed:oem
npm --prefix ".\backend" run seed:telemetry
npm --prefix ".\backend" run seed:loyalty

# 6. Iniciar Backend (puerto 4000) y Frontend (puerto 5173) en consolas separadas
npm --prefix ".\backend" run dev
npm --prefix ".\frontend" run dev
```

- **Frontend local:** `http://localhost:5173`
- **API & Healthcheck:** `http://localhost:4000/api/v1/health`
- **Documentación Swagger OpenAPI:** `http://localhost:4000/api/v1/docs`

---

## 5. Pruebas Automatizadas y Compilación

Ejecute en **Windows PowerShell** desde la raíz de `APEX-OEM-CR`:

```powershell
# Pruebas unitarias y de integración del Backend directamente desde la raíz
npm test

# Equivalentes explícitos para backend y compilación productiva del frontend
npm --prefix backend test
npm run build:frontend

# Ejecutar una suite específica (ej. IA OpenRouter, RAG dinámico y webhooks n8n)
npm --prefix backend test -- src/tests/agentsAndN8n.test.js

# Compilación de producción directa del Frontend (Vite + React + Tailwind + Three.js)
npm --prefix frontend run build
```

> **Nota sobre pruebas de integración con MySQL:** Las suites unitarias y HTTP simuladas corren sin MySQL activo; las suites de integración completa contra base de datos requieren el servicio local MySQL en ejecución y las credenciales configuradas en `backend/.env`.

---

## 6. Variables de Entorno (`backend/.env` y `frontend/.env`)

### Backend (`backend/.env`)

| Variable | Obligatoria en Producción | Valor por Defecto / Ejemplo | Descripción |
|---|---|---|---|
| `NODE_ENV` | **Sí** | `production` | Entorno (`development`, `test`, `production`). Activa validaciones estrictas de secretos en producción. |
| `PORT` | **Sí** (Render la inyecta) | `4000` | Puerto de escucha del servidor Express. |
| `DB_HOST` | **Sí** | `localhost` / host Aiven | Servidor MySQL 8. |
| `DB_PORT` | **Sí** | `3306` / puerto Aiven | Puerto TCP de MySQL. |
| `DB_NAME` | **Sí** | `apex_oem_cr` | Nombre de la base de datos. |
| `DB_USER` | **Sí** | `root` | Usuario MySQL con permisos DML/DDL. |
| `DB_PASSWORD` | **Sí** | *(secreto)* | Contraseña de conexión MySQL. |
| `DB_SSL` | Recomendada en nube (`true`) | `false` | Habilita TLS/SSL hacia MySQL (Aiven / RDS). |
| `DB_SSL_REJECT_UNAUTHORIZED` | Opcional | `false` | Verifica estrictamente CA del certificado MySQL SSL. |
| `DB_SYNC` | No (`false` en prod) | `true` (dev) | Sincronización automática de esquemas Sequelize. |
| `DB_LOGGING` | No | `false` | Imprime trazas SQL de Sequelize en consola. |
| `JWT_SECRET` | **Sí** (prod y dev) | *(obligatoria en prod y dev; efímera en `test`)* | Secreto HS256 para JWT. Detiene arranque en `production` (`< 32` chars) y `development` si falta; en `test` usa valor aleatorio efímero. |
| `JWT_EXPIRES_IN` | No | `8h` | Tiempo de vida de tokens de acceso JWT. |
| `DATA_ENCRYPTION_KEY` | **Sí (`>= 32` chars / 64 hex)** | *(obligatoria en prod; efímera en `test`)* | Llave maestra `AES-256-GCM` para cifrar `national_id` y `exact_address` en reposo. Detiene arranque si falta en producción. |
| `ENFORCE_JWT_DB_CHECK` | No | *(auto excepto en unit tests)* | Fuerza validación en BD de estado `activo` y rol real en cada petición JWT. |
| `CORS_ORIGIN` / `CORS_ORIGINS` | **Sí** | `https://apex-oem-cr.vercel.app` | Lista separada por comas (soporta `*` en subdominios) de orígenes CORS autorizados. |
| `AI_PROVIDER` | No | `openrouter` *(por defecto para la demo)* | Proveedor LLM por defecto para análisis y clasificación JSON sobre `structuredSystemData` (`openrouter`, `deepseek`, `openai`, `hybrid_local`). |
| `OPENROUTER_API_KEY` | Recomendada (para IA viva) | `""` | API Key de OpenRouter para análisis con `structuredSystemData`. Si falta, aplica respaldo determinista. |
| `DEEPSEEK_API_KEY` | Opcional | `""` | API Key alternativa cuando `AI_PROVIDER=deepseek`. |
| `OPENAI_API_KEY` | Opcional | `""` | API Key alternativa cuando `AI_PROVIDER=openai`. |
| `N8N_WEBHOOK_SECRET` | **Sí** (si usa n8n) | *(secreto compartido)* | Secreto enviado y validado en cabecera `x-n8n-secret` entre Express y n8n. |
| `N8N_WEBHOOK_BASE_URL` / `N8N_BASE_URL` | Opcional | `""` | URL base del servidor n8n para derivar webhooks `/webhook/apex-logistica-aprobacion` y `/webhook/apex-baja-ley8968`. |
| `N8N_WEBHOOK_LOGISTICS_URL` | Opcional | `""` | URL directa del webhook de workflow `02` (aprobaciones e hitos). |
| `N8N_WEBHOOK_PRIVACY_DELETION_URL` | Opcional | `""` | URL directa del webhook de workflow `03` (bajas ARCO Ley N.° 8968). |
| `N8N_TIMEOUT_MS` | No | `5000` | Timeout HTTP (ms) al disparar flujos n8n desde backend. |
| `CRM_WEBHOOK_URL` | Opcional | `""` | Webhook externo opcional notificado al actualizar etapas del embudo CRM. |
| `BCCR_API_URL` | No | Endpoint XML oficial BCCR | URL del servicio SOAP/XML del Banco Central de Costa Rica. |
| `BCCR_TOKEN` | Opcional (para BCCR en vivo) | `""` | Token de suscripción de indicadores BCCR (`317`/`318`). Sin token usa último registro `ExchangeRateLog`. |
| `BCCR_EMAIL` | Opcional | `""` | Correo registrado en suscripción BCCR. |
| `BCCR_NOMBRE` | No | `APEX_OEM_CR` | Nombre de suscriptor enviado al BCCR. |
| `BCCR_TIMEOUT_MS` | No | `6000` | Timeout HTTP hacia BCCR (ms). |
| `HACIENDA_API_URL` | No | `https://api.hacienda.go.cr/fe/ae` | Endpoint de consulta de situación tributaria del Ministerio de Hacienda CR. |
| `HACIENDA_TIMEOUT_MS` | No | `6000` | Timeout HTTP hacia Hacienda (ms). |
| `WHATSAPP_APP_SECRET` | **Sí** (si usa webhook WhatsApp) | `""` | Secreto de Meta Cloud API para validar HMAC-SHA256 (`x-hub-signature-256`, modo fail-closed). |
| `WHATSAPP_VERIFY_TOKEN` | **Sí** (si usa webhook WhatsApp) | *(sin secreto fijo; efímero en `test`)* | Token de verificación de suscripción del webhook WhatsApp Cloud API. |
| `WHATSAPP_ACCESS_TOKEN` | Opcional | `""` | Bearer token de WhatsApp Cloud API. |
| `WHATSAPP_PHONE_NUMBER_ID` | Opcional | `""` | ID del número emisor en WhatsApp Business Cloud API. |
| `WHATSAPP_BUSINESS_NUMBER` | No | `50664846457` | Número comercial de soporte para enlaces directos `wa.me` (también lee `WHATSAPP_SUPPORT_PHONE`). |
| `WHATSAPP_API_VERSION` | No | `v20.0` | Versión de Graph API de Meta. |
| `WHATSAPP_TIMEOUT_MS` | No | `6000` | Timeout de envíos salientes de WhatsApp (ms). |
| `GMAIL_USER` | Opcional (para OTP/ARCO email) | `""` | Cuenta emisora Gmail/SMTP. |
| `GMAIL_APP_PASSWORD` | Opcional | `""` | Contraseña de aplicación SMTP de Google. |
| `GMAIL_CLIENT_ID` | Opcional | `""` | Client ID OAuth2 para Gmail API. |
| `GMAIL_CLIENT_SECRET` | Opcional | `""` | Client Secret OAuth2 para Gmail API. |
| `GMAIL_REFRESH_TOKEN` | Opcional | `""` | Refresh Token OAuth2 para renovación automática de acceso Gmail. |
| `GMAIL_ACCESS_TOKEN` | Opcional | `""` | Access Token directo de Gmail API (si no usa refresh token). |
| `GMAIL_FROM_NAME` | No | `APEX OEM CR` | Nombre visible del remitente en correos transaccionales. |
| `GMAIL_TIMEOUT_MS` | No | `8000` | Timeout de entrega de correo (ms). |
| `GOOGLE_CLIENT_ID` | Recomendada (para Google Login) | `""` | ID de cliente OAuth 2.0 para validar criptográficamente `id_token` de Google. |
| `GOOGLE_AUTH_TIMEOUT_MS` | No | `6000` | Timeout de verificación contra Google tokeninfo (ms). |
| `ALLOW_TEST_GOOGLE_SANDBOX` | **Nunca en prod** | `false` | Solo habilita tokens simulados cuando `NODE_ENV === 'test'`. |
| `YOUTUBE_API_KEY` | Opcional | `""` | API Key de YouTube Data API v3 (con respaldo de tutoriales curados). |
| `YOUTUBE_TIMEOUT_MS` | No | `6000` | Timeout hacia YouTube Data API (ms). |
| `PAYMENT_CARD_PROVIDER` | No | `sandbox_gateway` | Pasarela de tarjeta activa (`sandbox_gateway`, `stripe`, `tilopay`). |
| `STRIPE_SECRET_KEY` | Condicional (`stripe`) | `""` | Llave secreta de Stripe cuando se usa dicho procesador. |
| `TILOPAY_API_KEY` | Condicional (`tilopay`) | `""` | API Key de Tilopay Costa Rica. |
| `PAYPAL_CLIENT_ID` | Condicional (`PayPal`) | `""` | Client ID de la aplicación PayPal REST. |
| `PAYPAL_CLIENT_SECRET` | Condicional (`PayPal`) | `""` | Secret de la aplicación PayPal REST. |
| `PAYPAL_API_BASE` | No | `https://api-m.sandbox.paypal.com` | URL base PayPal (`sandbox` o `live`). |
| `COD_MAX_LIMIT_USD` | No | `500` | Monto máximo permitido en pagos en efectivo contra entrega. |
| `LOYALTY_VOUCHER_THRESHOLD` | No | `4` | Cantidad de mantenimientos verificados requeridos para emitir 1 cupón gratis (`4=1`). |
| `TRUSTED_MIN_ORDERS` | No | `3` | Órdenes completadas mínimas para marcar `is_trusted_customer`. |
| `TRUSTED_MIN_USD` | No | `250` | Inversión acumulada mínima (USD) para elegibilidad de Cliente de Confianza. |

### Frontend (`frontend/.env`)

| Variable | Obligatoria en Producción | Valor por Defecto / Ejemplo | Descripción |
|---|---|---|---|
| `VITE_API_URL` | **Sí** | `http://localhost:4000/api/v1` | URL base del API REST de Express (en Vercel apunta al dominio `/api/v1` en Render). |
| `VITE_GOOGLE_CLIENT_ID` | Recomendada (para Google Sign-In) | `""` | ID de cliente OAuth público de Google (debe coincidir con `GOOGLE_CLIENT_ID`). |
| `VITE_DEMO_BUYER_PASSWORD` | No (solo `DEV`) | `""` | Contraseña de prellenado demo en desarrollo (`import.meta.env.DEV === true`). |
| `VITE_DEMO_WORKSHOP_PASSWORD` | No (solo `DEV`) | `""` | Contraseña de prellenado demo taller en desarrollo. |
| `VITE_DEMO_ADMIN_PASSWORD` | No (solo `DEV`) | `""` | Contraseña de prellenado demo administrador en desarrollo. |
| `VITE_DEMO_AUDITOR_PASSWORD` | No (solo `DEV`) | `""` | Contraseña de prellenado demo auditor en desarrollo. |

---

## 7. Documentación Técnica y Académica (`docs/`)

### Documentación Académica y de Ingeniería
- [Anteproyecto Formal (Markdown)](./docs/ANTEPROYECTO.md)
- [Anteproyecto Formal Exportado (Word OOXML)](./docs/entregables/Anteproyecto_APEX_OEM_CR.docx)
- [Requerimientos Funcionales, No Funcionales e Historias de Usuario](./docs/REQUERIMIENTOS_Y_HU.md)
- [Libro de Marca, Sistema de Diseño iOS y Mockups](./docs/LIBRO_DE_MARCA_Y_MOCKUPS.md)
- [Mockups Vectoriales Desktop (`7/7`) y Móvil (`7/7`)](./docs/entregables/mockups/) ([Índice completo en Libro de Marca](./docs/LIBRO_DE_MARCA_Y_MOCKUPS.md#5-%C3%ADndice-completo-de-mockups-vectoriales-docsentregablesmockups))
- [Matriz de Decisión y Efecto Real de los 17 Agentes IA](./docs/AGENTES_IA_DECISION_MATRIZ.md)
- [Cronograma de Sprints, Hitos y Entregables](./docs/CRONOGRAMA.md)
- [Directorio de Entregables Adjuntos](./docs/entregables/.gitkeep)

### Arquitectura, Datos, Gobernanza y Marco Legal
- [Diagrama Entidad-Relación (34 Tablas)](./docs/DIAGRAMA_ER.md)
- [Diccionario de Datos Completo](./docs/DICCIONARIO_DATOS.md)
- [Carta de Gobernanza de los 17 Agentes (`AGENTS.md`)](./AGENTS.md)
- [Política de Seguridad (`SECURITY.md`)](./SECURITY.md)
- [Inventario de Datos Ley N.° 8968](./docs/governance/01_INVENTARIO_DATOS_LEY_8968.md)
- [Matriz de Riesgos OWASP y Operación](./docs/governance/02_MATRIZ_RIESGOS_OWASP_Y_OPERACION.md)
- [Registros de Decisiones de Arquitectura (ADR)](./docs/governance/03_DECISIONES_ARQUITECTURA_ADR.md)
- [Política de Privacidad Ley N.° 8968 y PRODHAB](./docs/legal/politica_privacidad_ley8968.md)
- [Términos, Condiciones y Supervisión Humana de Agentes IA](./docs/legal/terminos_condiciones_ia.md)
- [Ley N.° 8968 Protección de Datos y ARCO](./docs/legal/01_LEY_8968_PROTECCION_DATOS_Y_ARCO.md)
- [Ley N.° 8454 Firma Digital y Documentos](./docs/legal/02_LEY_8454_FIRMA_DIGITAL_Y_DOCUMENTOS.md)
- [Ley N.° 7472 Defensa del Consumidor](./docs/legal/03_LEY_7472_DEFENSA_CONSUMIDOR_Y_COMERCIO.md)
- [Términos y Convenios con Talleres](./docs/legal/04_TERMINOS_CONDICIONES_Y_CONVENIOS_TALLERES.md)
- [Documentación de Flujos n8n](./n8n-workflows/README.md)

## Despliegue en Producción
- **Frontend (Vercel):** https://apex-oem-cr.vercel.app
- **Backend API (Render):** https://apex-oem-cr.onrender.com/api/v1/health


## Verificación Rápida de Servicios
- **API Health:** `GET /api/v1/health`
- **Catálogo OEM:** `GET /api/v1/catalog/parts?limit=12`
- **Historial BCCR:** `GET /api/v1/integrations/bccr/history`

