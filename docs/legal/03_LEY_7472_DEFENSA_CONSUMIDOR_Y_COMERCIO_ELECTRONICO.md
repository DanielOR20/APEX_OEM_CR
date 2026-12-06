# Cumplimiento Ley N.° 7472: Defensa del Consumidor y Comercio Electrónico

**Plataforma:** APEX OEM CR  
**Normativa aplicable:** Ley N.° 7472 (*Ley de Promoción de la Competencia y Defensa Efectiva del Consumidor*) de Costa Rica, su Reglamento y normativa tributaria nacional aplicable.

---

## 1. Transparencia de Precios en USD y CRC (Tipo de Cambio Oficial BCCR)

En acatamiento del deber de información veraz, clara y oportuna establecido por la Ley N.° 7472:

1. **Exhibición Dual Obligatoria:** Toda oferta de repuesto OEM, kit de mantenimiento, hardware compatible, resultado de búsqueda federada, cotización y orden presenta el monto total tanto en **Dólares (USD)** como en **Colones Costarricenses (CRC)** calculados con el tipo de cambio de referencia vigente del **Banco Central de Costa Rica (BCCR)** (`ExchangeRateLog`).
2. **Desglose Previo al Pago:** Antes de autorizar cualquier transacción, el comprador visualiza por separado:
   - Precio base del repuesto OEM (`part_price_usd`)
   - Flete internacional (`freight_usd`) cuando aplica Logística Integral
   - Tributos aduanales e IVA estimados en Costa Rica (`customs_usd`)
   - Costo de entrega local GAM o Nacional (`delivery_usd`)
   - Total final exacto en CRC y USD (`total_crc`, `total_usd`) y el tipo de cambio aplicado (`exchange_rate_used`).

## 2. Garantías OEM, Originalidad y Postventa

- **Declaración Obligatoria de Originalidad:** Todo taller colaborador debe certificar documentalmente que los repuestos ofertados son originales OEM de fábrica y especificar el plazo de cobertura (`warranty_days`, típicamente entre 30 y 90 días).
- **Gestión Formal de Reclamos (`WarrantyClaim`):** El comprador dispone de canal directo postventa (`/comprador/ordenes`) para adjuntar evidencia verificada (`jpg`, `png`, `webp`, `pdf`) y abrir un reclamo de garantía con trazabilidad de estado (`abierto`, `en_revision`, `aprobado_reposicion`, `reembolsado`, `cerrado`). Ningún reclamo se cierra automáticamente por inteligencia artificial sin resolución humana administrativa.

## 3. Devoluciones, Despachos y Trazabilidad Fiscal

- **Confirmación de Entrega y Discrepancias:** El comprador confirma la recepción conforme del paquete tras verificar transportista y número de guía. Ante defectos de fabricación, empaque dañado o incompatibilidad OEM respecto al catálogo técnico verificado, procede la reposición o reembolso conforme a la cobertura vigente.
- **Identificación Tributaria y CABYS:** Los compradores pueden registrar su cédula física o jurídica (`national_id` validada con Registro Civil / Hacienda CR y cifrada con AES-256-GCM) y todos los talleres afiliados cuentan con validación de cédula jurídica (`legal_id`) y condición tributaria activa ante el Ministerio de Hacienda de Costa Rica (`haciendaIntegration.js`), garantizando respaldo comercial compatible con facturación electrónica y clasificación CABYS para repuestos de motocicleta.
