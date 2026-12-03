# Workflows de n8n — APEX OEM CR

Esta carpeta contiene los 3 flujos oficiales de automatización exportados en JSON para importar directamente en **n8n**.

## Flujos incluidos

1. `01_sincronizacion_diaria_bccr.json`
   - **Disparador:** Cron diario a las 7:00 AM (`America/Costa_Rica`).
   - **Acción:** Llama a `POST /api/v1/n8n/webhooks/bccr-sync` para actualizar el tipo de cambio USD/CRC del BCCR en `ExchangeRateLog` y valida si hubo actualización oficial o fallback.
2. `02_notificaciones_aprobacion_logistica.json`
   - **Disparador:** Webhook (`apex-oem-events`).
   - **Acción:** Clasifica eventos (`taller_aprobado`, `repuesto_publicado`, `hito_logistico`), formatea el mensaje de notificación y registra confirmación trazable en `POST /api/v1/n8n/webhooks/notifications`.
3. `03_baja_anonimizacion_ley8968.json`
   - **Disparador:** Webhook (`apex-ley8968-baja`).
   - **Acción:** Ejecuta la supresión/anonimización ARCO bajo la Ley N.° 8968 en `POST /api/v1/n8n/webhooks/privacy-deletion` y genera la respuesta de confirmación o retención legal temporal para el titular.

## Configuración requerida en n8n

Define en las variables de entorno de tu instancia n8n:

- `APEX_API_BASE_URL`: URL base del backend (por defecto `http://localhost:4000`).
- `N8N_WEBHOOK_SECRET`: Debe coincidir con `N8N_WEBHOOK_SECRET` en `backend/.env` (enviado en la cabecera HTTP `x-n8n-secret`).

## Prueba rápida desde PowerShell

```powershell
$headers = @{ "x-n8n-secret" = "apex_n8n_webhook_secret_2026" }
Invoke-RestMethod -Method Post -Uri "http://localhost:4000/api/v1/n8n/webhooks/bccr-sync" -Headers $headers
```
