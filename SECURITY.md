# Política de Seguridad y Divulgación Responsable — APEX OEM CR

## 1. Alcance y Reporte de Vulnerabilidades (Divulgación Responsable)

APEX OEM CR valora la colaboración ética de investigadores de seguridad, auditores y desarrolladores para mantener la confidencialidad, integridad y disponibilidad de la plataforma en Costa Rica.

- **Canal de Reporte Seguro:** Enviar detalle técnico reproducible (sin explotar datos reales de terceros ni provocar denegación de servicio) al equipo de Seguridad y Cumplimiento de APEX OEM CR (`seguridad@apexcr.com`).
- **Compromiso de Respuesta:**
  - Acuse de recibo y triaje inicial en un máximo de **48 horas hábiles**.
  - Evaluación de severidad CVSS y plan de mitigación dentro de **5 días hábiles**.
  - Prohibición estricta de divulgación pública antes de liberar el parche correspondiente.

## 2. Arquitectura Criptográfica y Protección de Secretos

- **Cifrado PII en Reposo (Ley N.° 8968):** `national_id` y `exact_address` en `User` se cifran transparentemente con **AES-256-GCM** (`IV` de 96 bits + `AuthTag` de 128 bits, prefijo `enc:v1:`) usando claves derivadas por HKDF-SHA256 desde variables de entorno (`DATA_ENCRYPTION_KEY`).
- **Hashing de Credenciales y Códigos Temporales:** Contraseñas (`password_hash`) y códigos OTP/recuperación (`PhoneOtpCode`, `PasswordResetToken`) se almacenan con **bcrypt** (>= 10 rondas).
- **Sesiones JWT y Revocación Activa:** Todos los JWT incluyen `jti` único verificable en `RevokedToken` al cerrar sesión (`POST /api/v1/auth/logout`).
- **Integridad de Comprobantes:** Hashes `SHA-256` sobre payload canónico financiero y fiscal en `GET /api/v1/orders/:id/receipt`.

## 3. Mapeo de Controles OWASP Top 10 (2021)

| Categoría OWASP | Control Implementado en APEX OEM CR |
| --- | --- |
| **A01 Broken Access Control** | Middleware `authenticateJWT` + `authorizeRoles` (RBAC estricto para `comprador`, `colaborador`, `admin`, `auditor`), verificación de titularidad por recurso, bloqueo de auto-degradación administrativa y protección anti-tampering (`guardServerComputedFieldsMiddleware`). |
| **A02 Cryptographic Failures** | AES-256-GCM para PII en MySQL, `defaultScope` excluyendo hashes secretos, bcrypt >= 10 rondas, redacción PII automática en `auditService` y logs de IA. |
| **A03 Injection** | Exclusividad de Sequelize ORM parametrizado (cero SQL nativo crudo), validación estricta con `zod`, sanitización XSS/NoSQL en entrada/salida (`requestSanitizer`, `httpAuthMiddleware`) y neutralización de inyección de fórmulas CSV (`escapeCsvCell`). |
| **A04 Insecure Design** | Transacciones atómicas `sequelize.transaction()` con bloqueos `LOCK.UPDATE` en descuento de inventario, llaves `idempotency_key` en pagos y reglas de negocio `4=1` / `is_trusted_customer` calculadas solo en servidor. |
| **A05 Security Misconfiguration** | `helmet`, `hpp`, CORS con allowlist estricta en `app.js`, rate limiters dedicados (`apiLimiter`, `authLimiter`, `paymentLimiter`, `aiLimiter`), Swagger seguro y manejo estandarizado RFC 7807 sin fuga de stack traces en producción. |
| **A07 Identification & Auth Failures** | OTP `+506` con máximo 3 intentos y expiración a 5 min, tokens de reset con vencimiento y revocación inmediata en logout. |
| **A08 Software & Data Integrity** | Inspección binaria de *magic bytes* en subidas (`uploadMiddleware.js`), rechazo y borrado de binarios falsificados, prevención de firmas HMAC/secretos en webhooks n8n/WhatsApp. |
| **A09 Logging & Monitoring Failures** | Tabla inmutable `AuditLog` en todas las acciones críticas + vista solo lectura del Auditor y exportación CSV escapada. |
| **A10 Server-Side Request Forgery (SSRF)** | Validación estricta HTTPS + bloqueo de localhost, IPs privadas/link-local/CGNAT y metadatos cloud en `ssrfGuard.js` (`validateSafeExternalUrl`) para evidencias y conectores B2B federados (`ExternalSupplierSource`). |
