# Política de Privacidad y Protección de Datos Personales — Ley N.° 8968 (APEX OEM CR)

**Versión vigente:** v2.1  
**Responsable de Base de Datos:** Plataforma APEX OEM CR (República de Costa Rica)  
**Marco Normativo:** Ley N.° 8968 (*Protección de la Persona frente al Tratamiento de sus Datos Personales*) y Decreto Ejecutivo N.° 37554-JP (PRODHAB).

---

## 1. Categorías de Datos Personales Recopilados y Cifrado en Reposo

Para operar la trazabilidad de repuestos originales OEM, logística en Costa Rica y mantenimiento preventivo de motocicletas especializadas MX/Enduro, APEX OEM CR recopila únicamente las siguientes categorías:

1. **Datos de identidad y acceso:** nombre completo, correo electrónico, hash irreversible de contraseña (`bcryptjs`, 12 rondas) e identificador federado opcional de Google (`google_id`).
2. **Datos de contacto y entrega cifrados (AES-256-GCM):** número telefónico en formato Costa Rica (`+506`), provincia, cantón, distrito, notas de entrega y los campos sensibles **cédula (`national_id`)** y **señas exactas (`exact_address`)**, los cuales se cifran obligatoriamente en reposo mediante `AES-256-GCM` (`enc:v1:<iv>:<authTag>:<cipher>` con llave derivada por HKDF-SHA256 de `DATA_ENCRYPTION_KEY`) antes de su almacenamiento en MySQL.
3. **Datos de garaje y telemetría de horómetros:** marcas/modelos en `UserGarage`, apodo, VIN opcional, horas acumuladas de motor (`HourMeterDevice`, `MotorHourReading`) e historial de planes de mantenimiento (`MotorcycleMaintenancePlan`).
4. **Evidencia de consentimiento:** tabla `UserConsent` registrando `user_id`, `policy_id`, dirección IP (`ip_address`), fecha exacta (`accepted_at`) y finalidad (`purpose`), sin casillas pre-marcadas.

---

## 2. Transferencias y Procesamiento con Proveedores de IA y APIs Oficiales

De conformidad con el artículo 14 de la Ley N.° 8968 y la autodeterminación informativa:

- **Proveedores externos de IA (`OpenRouter` / `DeepSeek` / `OpenAI`):** El sistema utiliza el esquema `determinista_con_llm`. Antes de transmitir cualquier consulta o `structuredSystemData` a un modelo LLM externo, `llmClient.js` y `agentOrchestrator.js` aplican sanitización estricta de PII eliminando correos electrónicos, teléfonos `+506`, cédulas (`national_id`), direcciones exactas (`exact_address`), tokens y contraseñas. **Nunca** se envían datos personales identificables sin redactar para entrenamiento ni análisis externo.
- **APIs Oficiales en Costa Rica e Internacionales:**
  - **BCCR (Banco Central de Costa Rica):** consulta exclusiva del tipo de cambio oficial USD/CRC sin envío de datos personales de compradores.
  - **Ministerio de Hacienda / Registro Civil TSE:** verificación tributaria de cédulas jurídicas de talleres (`legal_id`) y autocompletado nominal autorizado de cédulas bajo sesión JWT autenticada.
  - **NHTSA vPIC:** consulta técnica no nominal de modelos y decodificación de catálogo de motocicletas.

---

## 3. Plazos de Conservación y Retención Legal Tributaria

- **Cuenta activa y perfil de entrega:** los datos se conservan mientras la relación comercial permanezca activa o hasta que el titular ejerza su derecho de supresión.
- **Registros contables y tributarios (`Order`, `OrderItem`, `PaymentTransaction`):** se conservan durante el plazo mínimo legal tributario aplicable en Costa Rica (al menos 5 años) manteniendo la integridad referencial contable sin exposición de PII tras la anonimización del titular.
- **Retención Legal Temporal (`retenido_legal`):** si el titular solicita la baja existiendo órdenes activas en tránsito o reclamos de garantía abiertos (`WarrantyClaim`), la solicitud queda registrada en estado `retenido_legal` hasta la entrega o resolución definitiva del caso, notificando por correo electrónico al titular.

---

## 4. Procedimiento para Ejercer los Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)

Todo usuario autenticado puede ejercer directamente sus derechos ARCO desde **Mi Perfil y Privacidad (`/perfil-privacidad`)**:

1. **Acceso y Rectificación:** consulta inmediata del historial de consentimientos firmados en `GET /api/v1/auth/me` y actualización cifrada de perfil en `PUT /api/v1/auth/delivery-profile`.
2. **Cancelación / Baja y Anonimización:** mediante `POST /api/v1/privacy/deletion-request` ingresando motivo explícito y **verificación obligatoria de contraseña actual (`bcrypt.compare`)**. Si no existen bloqueos legales vigentes, la plataforma ejecuta dentro de `sequelize.transaction()` la anonimización irreversible de nombre, correo (`anon_<id>@anonimizado.apexcr.local`), teléfono, cédula, dirección exacta y VIN en `UserGarage`, revocando el acceso y enviando confirmación formal al correo original registrado antes de anonimizar.
3. **Oposición y Auditoría:** ninguna autorización secundaria se activa por defecto y toda gestión queda registrada de forma inmutable en `AuditLog` y `DataDeletionRequest` para revisión del Auditor Ley N.° 8968.
