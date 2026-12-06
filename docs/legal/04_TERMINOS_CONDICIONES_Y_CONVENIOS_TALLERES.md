# Términos y Condiciones Generales y Marco de Convenios con Talleres Colaboradores

**Plataforma:** APEX OEM CR  
**Vigencia:** Versión consolidada v2.2 · República de Costa Rica

---

## 1. Objeto y Ámbito Especializado (Motocross y Enduro)

APEX OEM CR opera exclusivamente como plataforma tecnológica de trazabilidad, despiece 3D, comparación de precios OEM y gestión logística para motocicletas especializadas de **Motocross y Enduro** en Costa Rica (`Yamaha YZ/YZF/WR`, `KTM EXC/SX/XC-W`, `Honda CRF/CR`, `Husqvarna FE/TE/FC/TC`, `Kawasaki KX/KXF/KLX`, `GasGas EC/MC`, `Suzuki RM-Z/RM`, `Beta RR/Xtrainer`, `Sherco SE/SEF`). Las publicaciones y búsquedas federadas aplican filtrado automático para excluir segmentos urbanos, scooters y automóviles.

## 2. Obligaciones de Compradores y Nivel «Cliente de Confianza»

1. **Veracidad de Perfil de Entrega:** Antes de ejecutar pagos, el comprador debe proporcionar teléfono válido en Costa Rica (`+506`), provincia, cantón, distrito y señas exactas de entrega.
2. **Desbloqueo de Contra Entrega (Efectivo al Recibir):** La modalidad contra entrega (`cash_on_delivery`, sujeta a tope operativo de seguridad en USD) se habilita **exclusivamente en servidor** (`user.is_trusted_customer === true`) una vez completadas y confirmadas **>= 3 compras entregadas** (o umbral verificado) y validada la información de contacto y dirección en Costa Rica.
3. **Confirmación de Entrega:** Al recibir el pedido despachado, el comprador registra la conformidad en la plataforma para cerrar la orden, actualizar su historial de confianza y acreditar su sello correspondiente.

## 3. Convenios con Talleres Colaboradores y Moderación Editorial

1. **Habilitación Tributaria:** Cada taller aspirante acredita cédula jurídica (`legal_id`) verificable ante el Ministerio de Hacienda CR, ubicación en Costa Rica y marcas especializadas autorizadas.
2. **Control Editorial de Ofertas OEM:** Toda oferta publicada en inventario permanece en estado `pendiente_aprobacion` hasta ser revisada por Administración. Desviaciones tarifarias atípicas (`>= 40%` respecto al precio de referencia) o publicaciones duplicadas reciben alerta preventiva automática.
3. **Condiciones del Convenio Comercial (`Workshop.agreement_code`):** La participación activa en el convenio establece tarifa de comisión comercial, participación en red de mantenimientos y monto fijo de reembolso en CRC (`loyalty_reimbursement_crc`) por cada cupón canjeado y validado.

## 4. Reglamento del Programa de Lealtad `4 = 1 Gratis` (APEX Pass)

1. **Acumulación Verificada:** Por cada cuatro (4) mantenimientos preventivos o cambios de aceite verificados (registrados en taller colaborador en convenio o acreditados por orden entregada en plataforma), el servidor calcula automáticamente un (1) cupón gratuito de mantenimiento preventivo (`VOUCHER_THRESHOLD = 4`).
2. **Emisión y Canje de Un Solo Uso:** El cupón (`APEX-MANT-XXXXXX`) se genera exclusivamente en el backend, queda vinculado al taller en convenio seleccionado por el comprador y puede ser validado **una sola vez** (`POST /api/v1/workshop/loyalty/validate-voucher`).
3. **Liquidación al Taller:** Todo cupón validado por el taller pasa al flujo de liquidación administrativa (`PATCH /api/v1/admin/loyalty/vouchers/:id/settle`), acreditando al taller el monto pactado en su convenio comercial bajo trazabilidad inmutable en `AuditLog`.
