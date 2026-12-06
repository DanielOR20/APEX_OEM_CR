# Cumplimiento Integral Ley N.° 8968 y Decreto N.° 37554-JP (PRODHAB)

**Plataforma:** APEX OEM CR · Repuestos Originales para Motocicletas de Motocross y Enduro en Costa Rica  
**Normativa aplicable:** Ley N.° 8968 (*Protección de la Persona frente al Tratamiento de sus Datos Personales*) y su Reglamento Decreto Ejecutivo N.° 37554-JP (PRODHAB).

---

## 1. Principios Rectores y Autodeterminación Informativa

APEX OEM CR trata datos personales bajo los principios de consentimiento expreso e informado, calidad de la información, finalidad específica, confidencialidad y seguridad activa:

1. **Consentimiento Informado y Versionado (`UserConsent`):** Ninguna cuenta de comprador o taller se registra sin aceptación explícita de las versiones vigentes de las políticas de privacidad y términos. La plataforma registra `user_id`, `policy_id`, fecha exacta (`accepted_at`), dirección IP (`ip_address`) y finalidad del tratamiento (`purpose`).
2. **Minimización y Control de Atributos:** El modelo `User` aplica `defaultScope` excluyendo `password_hash`, mientras `PhoneOtpCode` excluye `code_hash` y `PasswordResetToken` excluye `code_hash`. Los campos `is_trusted_customer`, `completed_orders_count`, `free_vouchers_available` y `phone_verified` están protegidos en servidor mediante `guardServerComputedFieldsMiddleware`.

## 2. Arquitectura de Cifrado en Reposo (AES-256-GCM)

Los identificadores críticos y datos sensibles en reposo (`User.national_id` y `User.exact_address`) se protegen mediante `backend/src/utils/cryptoVault.js`:

- **Algoritmo:** `aes-256-gcm` autenticado con IV aleatorio de 96 bits (`12 bytes`) y etiqueta de integridad `AuthTag` de 128 bits (`16 bytes`) con prefijo versionado `enc:v1:`.
- **Gestión de Clave:** Derivación determinista HKDF-SHA256 desde `DATA_ENCRYPTION_KEY` (sin secretos codificados en código fuente).
- **Redacción en Bitácoras:** El servicio de auditoría (`auditService.js`) y las consultas de logs (`AuditLog`, `AiExecutionLog`) enmascaran direcciones de correo electrónico, teléfonos `+506`, cédulas y señas exactas antes de su visualización o exportación CSV.

## 3. Ejercicio de Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)

Los titulares de datos ejercen sus derechos directamente desde `/perfil-privacidad` y `POST /api/v1/privacy/deletion-request`:

| Derecho ARCO | Implementación Técnica en APEX OEM CR |
| --- | --- |
| **Acceso** | Endpoint `GET /api/v1/auth/me` con historial de consentimientos firmados, versiones e IP registrada. |
| **Rectificación** | Actualización segura de perfil y dirección de entrega CR vía `PUT /api/v1/auth/delivery-profile` con validación Zod y cifrado AES-256-GCM. |
| **Cancelación (Baja)** | Proceso `privacyService.requestDataDeletion()`: evalúa retención legal temporal (`retenido_legal`) si existen órdenes en tránsito o garantías abiertas; de lo contrario, anonimiza `full_name`, `email`, `phone`, `national_id`, `exact_address` y datos VIN en `UserGarage` dentro de `sequelize.transaction()`. |
| **Oposición** | Ninguna casilla promocional u opcional se pre-marca sin acción afirmativa del usuario. |

## 4. Protocolo de Respuesta ante Incidentes y Brechas de Seguridad

En concordancia con el Decreto N.° 37554-JP:

1. **Detección y Contención:** Alertas inmediatas vía `AuditLog` (`createdAt`, `actor_id`, `action`), bloqueo de tokens comprometidos en `RevokedToken` (`token_jti`) y suspensión preventiva de cuentas o integraciones afectadas.
2. **Evaluación e Integridad:** Verificación forense sobre el tablero de Auditoría Solo Lectura (`/api/v1/audit/integrity`) para determinar alcance sin alteración de registros contables o probatorios.
3. **Notificación (Ventana Máxima de 5 días hábiles):** Comunicación documentada ante PRODHAB cuando proceda y notificación directa a las personas usuarias afectadas indicando datos comprometidos y medidas correctivas aplicadas.
