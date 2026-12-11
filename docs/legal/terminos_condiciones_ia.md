# Términos, Condiciones de Uso y Gobernanza de los 17 Agentes de IA (APEX OEM CR)

**Versión vigente:** v2.2  
**Ámbito:** Plataforma APEX OEM CR · Motocicletas Especializadas MX y Enduro · República de Costa Rica

---

## 1. Objeto Comercial y Modalidades de Adquisición

APEX OEM CR conecta compradores y pilotos de motocicletas especializadas off-road con talleres colaboradores verificados y proveedores OEM bajo reglas deterministas de transparencia cambiaria (BCCR) y trazabilidad 3D:

- **Modalidad A (Contacto Directo en Taller CR):** compra o reserva con inventario local (`inmediato_cr`), sin cargos de flete aéreo internacional ni gestión aduanal de plataforma.
- **Modalidad B (Logística Integral Puerta a Puerta):** cálculo determinista de precio OEM USD, flete por peso, arancel aduanal, IVA 13% en Costa Rica, envío local GAM/Nacional y conversión oficial a colones mediante tasa venta BCCR.
- **Beneficios de Cliente Frecuente y Lealtad `4 = 1`:** descuento automático del 12% en recomendaciones complementarias al alcanzar 3 o más pedidos válidos y emisión de cupón único gratuito de mantenimiento preventivo al completar 4 servicios verificados.

---

## 2. Uso de los 17 Agentes Especializados de Inteligencia Artificial (`determinista_con_llm`)

La plataforma integra un orquestador de **17 agentes especializados** distribuidos en 4 capas arquitectónicas (Motores #1 al #17, incluyendo el Recomendador de Deseos y Compra Complementaria #17), impulsados por proveedor LLM por defecto `OpenRouter` (con respaldo `DeepSeek`/`OpenAI` y modo determinista local) sobre datos reales consultados en MySQL mediante Sequelize:

1. **Cero alucinaciones en cifras y códigos:** Todo precio, cálculo de IVA/arancel, stock en taller, lectura de horómetro, tasa BCCR y elegibilidad de descuentos se calcula de forma **100% determinista** en el servidor antes de pasar `structuredSystemData` al modelo LLM para su síntesis analítica.
2. **Aislamiento RBAC y anti-IDOR:** Cada agente valida los roles autorizados antes de ejecutarse (`403 FORBIDDEN` ante acceso indebido) y restringe consultas personales (#2 Compatibilidad y #17 Recomendaciones) exclusivamente al usuario autenticado cuando el rol no es `admin` ni `auditor`.
3. **RAG Verificable:** El Agente #8 y el Asistente Técnico APEX indexan dinámicamente las políticas legales almacenadas en la tabla `LegalPolicy` y los documentos normativos de `docs/legal/`. Si no existe evidencia con puntaje mínimo (`minScore >= 0.2`), el sistema informa ausencia de respaldo verificable.

---

## 3. Límites de Responsabilidad y Supervisión Humana Obligatoria (*Human-in-the-Loop*)

El uso de agentes de IA en APEX OEM CR constituye una herramienta de apoyo técnico y operativo, sujeta estrictamente a las siguientes salvaguardas de supervisión humana obligatoria:

1. **Aprobación de Talleres y Publicaciones OEM (`adminModerationService.js`):** El Agente #13 evalúa riesgo y anomalías de precio (>40% respecto a `reference_usd`), pero **únicamente un Administrador humano** aprueba o rechaza la publicación hacia producción.
2. **Resolución de Reclamos y Garantías (`WarrantyClaim`):** El Agente #9 analiza evidencia documental y plazos vigentes devolviendo siempre `auto_closed: false`; ningún reclamo de garantía ni reembolso se cierra automáticamente sin decisión administrativa humana.
3. **Anomalías de Horómetro (`motorHoursValidationService.js`):** Si una lectura BLE, ESP32 o manual resulta inferior al acumulado histórico, el sistema bloquea la sobrescritura (HTTP `409`) y exige confirmación humana (`meter_replacement` o `audited_correction` con justificación auditada).
4. **Cumplimiento ARCO y Retención Legal (`privacyService.js`):** Toda solicitud de baja requiere validación de contraseña del titular y verificación automática de bloqueos contables o garantías abiertas (`retenido_legal`), bajo trazabilidad inmutable en `AuditLog` y `AiExecutionLog`.
