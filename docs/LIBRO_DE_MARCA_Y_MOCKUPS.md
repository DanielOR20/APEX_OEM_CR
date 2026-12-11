# Libro de Marca, Sistema de Diseño iOS y Mockups — APEX OEM CR

**Documento:** Guía Oficial de Identidad Visual, Tokens de Interfaz y Mapas Wireframe  
**Referencia Técnica:** [tailwind.config.js](../frontend/tailwind.config.js), [index.css](../frontend/src/index.css), [IosUiControls.jsx](../frontend/src/components/ui/IosUiControls.jsx), [ApexCharts.jsx](../frontend/src/components/ui/ApexCharts.jsx), [MotoKineticBackground.jsx](../frontend/src/components/MotoKineticBackground.jsx)

---

## 1. Esencia y Posicionamiento de Marca

- **Nombre Oficial:** **APEX OEM CR**
- **Propuesta de Valor:** Precisión OEM, transparencia cambiaria (BCCR) y trazabilidad 3D para el motociclismo Motocross y Enduro en Costa Rica.
- **Tono Comunicacional:** Técnico, directo, confiable, cercano al piloto y taller profesional; redactado en español natural de comercio electrónico costarricense (sin tecnicismos internos de desarrollo expuestos al usuario final).

---

## 2. Sistema de Color Oficial

La interfaz abandona el modo oscuro genérico para privilegiar claridad de taller, alto contraste sobre luz natural y estética **Apple iOS Glass**:

| Token / Uso | Código Hex / Clase | Función Visual |
|---|---|---|
| **Superficie Primaria** | `#FFFFFF` | Tarjetas principales, tablas, modales y barra inferior fija. |
| **Superficie Cristal (Glass)** | `rgba(255,255,255,0.88)` + `backdrop-blur-md` | Contenedores flotantes (`.ios-card`, `.ios-glass`, `Navbar`) sobre fondo cinético. |
| **Fondo Lienzo (Canvas Apple)** | `#F5F5F7` | Fondo base y contenedores secundarios (`.apple-bg`). |
| **Borde Sutil** | `#E5E7EB` | Delimitación limpia de tarjetas, inputs, separadores y paginación. |
| **Acento Principal (Púrpura Técnico)** | `#6D28D9` (`apex.violet`) | Botones primarios, píldoras activas, links de foco, iconos clave e indicadores de cumplimiento. |
| **Acento Brillante / Hover** | `#9D00FF` (`apex.purple`) | Estados *hover* en CTAs primarios y anillo de enfoque en formularios. |
| **Tint Suave Púrpura** | `#F3E8FF` (`apex.soft`) | Fondos de etiquetas OEM, badges de categoría y banners informativos. |
| **Texto Título** | `#09090B` (`apple.title`) | Encabezados, montos principales y nombres de repuesto. |
| **Negro Carbón (Texto Base)** | `#18181B` (`apple.text`) | Cuerpo de lectura y controles secundarios. |
| **Texto Secundario** | `#52525B` (`apple.secondary`) | Metadatos, etiquetas auxiliares y descripciones. |
| **Semántica de Éxito / Ahorro** | `#059669` (`emerald-600/700`) | Stock local en CR, verificación OEM, descuentos 3+ pedidos y trazabilidad alta. |
| **Semántica Informativa y Alerta** | `#0284C7` (Azul) / `#D97706` (Ámbar) | Estados de tránsito logístico, advertencias de horómetro y moderación observada. |

---

## 3. Tipografía y Jerarquía Visual

- **Tipografía Principal (`sans`):** `'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif` para títulos (`font-bold tracking-tight`), botones y lectura fluida.
- **Tipografía Técnica (`mono` / `.font-mono-tech`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` con `font-variant-numeric: tabular-nums` obligatoria en **códigos OEM** (`5TA-11311-00-00`), precios **USD/CRC**, porcentajes y lecturas de **horómetro**.

---

## 4. Arquitectura de Layout y Componentes Firma

1. **Marco Fijo sin Desbordamiento Global (`h-full overflow-hidden`):**
   - `Layout.jsx` mantiene `<Navbar />` flotante superior (`z-40`), área central `<main className="relative z-10 flex-1 min-h-0 pb-11 overflow-hidden">` con desplazamiento interno limpio `.apple-scroll`, y `<Footer />` anclado a `bottom-0 h-11 z-30`.
2. **Fondo Cinético GPU (`MotoKineticBackground.jsx`):**
   - Tres carriles diagonales animados (`-rotate-6`) con fotografías de motocicletas MX/Enduro aceleradas por hardware (`translate3d`), mapa topográfico SVG en `#6D28D9` con parallax y velo Apple Glass (`backdrop-blur-[1.5px]`).
3. **Controles Estilo iOS (`IosUiControls.jsx`):**
   - **Tarjetas (`.ios-card` / `.ios-card-lg`):** radio `rounded-2xl` / `rounded-3xl`, sombra suave `ios-card` y borde `#E5E7EB`.
   - **Controles Segmentados (`IosSegmentedTabs`):** selector tipo píldora sobre `#F5F5F7` con botón activo en `#FFFFFF` elevado.
   - **Modales (`IosModal`):** superposición `bg-black/40 backdrop-blur-sm` con cabecera fija, subtítulo en mayúsculas `#6D28D9` y cuerpo desplazable.
   - **Paginación Determinista (`IosPagination`):** bloques `3×3` (9 tarjetas por vista en catálogo/admin) evitando listas infinitas sin control.
4. **Gráficas Corporativas (`ApexCharts.jsx`):**
   - Componentes SVG livianos (`ApexBarChartCard`, `ApexDonutChartCard`, `ApexTrendLineChartCard`) con tooltips interactivos y la paleta oficial `#6D28D9`, `#059669`, `#0284C7`, `#D97706`, `#18181B`.
5. **Botones Flotantes Apilados (`BuyerAssistantWidget.jsx`):**
   - Contenedor vertical `bottom-14 right-5 z-40` apilando el acceso directo a WhatsApp (`wa.me/50680002739`) encima de **Asistente APEX**, liberando la barra de paginación inferior y el `<Footer />`.

---

## 5. Mapa de Pantallas y Mockups Wireframe por Rol

### 5.1 Pantalla Principal del Comprador — Explorador Catálogo OEM & Comparador 3D (`/comprador/catalogo`, `/comprador/visor-3d`)

```text
+-----------------------------------------------------------------------------------+
| [APEX OEM CR]   Garaje | Catálogo* | Visor 3D | Deseos | Solicitudes | Órdenes | (O) |
+-----------------------------------------------------------------------------------+
|  Buscador OEM: [ Codigo / Nombre / Sintoma ]   Marca: [Todas v]   Sistema: [v]   |
+-----------------------------------------------------------------------------------+
|  +-----------------------+   +-----------------------+   +-----------------------+|
|  | [ Foto Curada 16:10 ] |   | [ Foto Curada 16:10 ] |   | [ Foto Curada 16:10 ] ||
|  | PILL: 5TA-11311-00-00 |   | PILL: B2W-23102-00-00 |   | PILL: 79038015000     ||
|  | Cilindro YZ450F OEM   |   | Horquilla KYB Invert. |   | Kit Embrague KTM 300  ||
|  | $285.00 · ~₡147,915   |   | $410.00 · ~₡212,790   |   | $168.00 · ~₡87,192    ||
|  | [Comparar y Ver 3D ->]|   | [Comparar y Ver 3D ->]|   | [Comparar y Ver 3D ->]||
|  +-----------------------+   +-----------------------+   +-----------------------+|
|  < Página 1 de N · Total repuestos >        [ Anterior ] [ Siguiente ]            |
+-----------------------------------------------------------------------------------+
|                                                          [ WhatsApp ]             |
|                                                          [ Asistente APEX ]       |
+-----------------------------------------------------------------------------------+
| (Shield) © 2026 APEX OEM CR · Trazabilidad 3D, Ley 8968 y BCCR | Privacidad | CR  |
+-----------------------------------------------------------------------------------+
```

### 5.2 Perfil Circular, Panel Personal y Lista de Deseos (`/comprador/perfil`, `/comprador/wishlist`)

```text
+-----------------------------------------------------------------------------------+
|  (Avatar / Iniciales)  Mi Perfil, Panel Personal y Privacidad                     |
|  [ Perfil y Foto ]  [ Mi Panel y Pedidos Hechos ]  [ Seguridad y Ley N.° 8968 ]   |
+-----------------------------------------------------------------------------------+
|  Deseos: Repuestos Guardados (3x1)                                                |
|  +-----------------------------------------------------------------------------+  |
|  | [Frecuentemente comprados juntos]     [ 12% DESCUENTO DESBLOQUEADO (3+)]   |  |
|  | Progreso: [=========================] 3 / 3 pedidos                         |  |
|  | +-----------------+  +-----------------+  +-----------------+               |  |
|  | | Empaque Culata  |  | Filtro Aceite   |  | Bujia Iridium   |               |  |
|  | | Antes $42 -> $37|  | Antes $18 -> $15|  | Antes $22 -> $19|               |  |
|  | | [Guardar][Ver]  |  | [Guardar][Ver]  |  | [Guardar][Ver]  |               |  |
|  | +-----------------+  +-----------------+  +-----------------+               |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

### 5.3 Portal de Taller Colaborador (`/taller`, `/taller/inventario`)

```text
+-----------------------------------------------------------------------------------+
| [APEX OEM CR]   Panel Taller* | Inventario | Cotizaciones | Pedidos         | (O) |
+-----------------------------------------------------------------------------------+
|  [KPI Cotizaciones]   [KPI Órdenes Activas]   [KPI Stock CR]   [KPI Cupones 4=1]  |
|  +------------------------------------+  +-------------------------------------+  |
|  | Grafica SVG: Embudo Cotizaciones   |  | Grafica SVG: Inventario por Sistema |  |
|  +------------------------------------+  +-------------------------------------+  |
|  Tabla Inventario OEM: Codigo | Moto | Disponibilidad | Precio USD | Estado Mod.  |
+-----------------------------------------------------------------------------------+
```

### 5.4 Portal Administrador y Auditoría (`/admin`, `/admin/moderacion`, `/auditor`, `/ia`)

```text
+-----------------------------------------------------------------------------------+
| [APEX OEM CR] Admin* | Moderación | Modelos 3D | Usuarios | Ops | IA | Auditoria  |
+-----------------------------------------------------------------------------------+
|  [ Dashboard Analitico ] [ Moderacion & Fotos Curadas ] [ CRM & Postventa MX ]    |
|  +----------------------+  +----------------------+  +-------------------------+  |
|  | Donut: Ordenes/Est.  |  | Barras: Top Sistemas |  | Tendencia Diaria USD/CRC|  |
|  +----------------------+  +----------------------+  +-------------------------+  |
|  Panel Trazabilidad OEM (/auditor y /admin/operaciones):                          |
|  Buscar OEM: [ 5TA-11311-00-00 ]   [ Exportar CSV ]   [ Imprimir / PDF ]          |
|  1. Origen OEM -> 2. Taller & Evidencia -> 3. Ordenes & Hitos -> 4. Auditoria/Score|
+-----------------------------------------------------------------------------------+
```

---

## 6. Inventario de Rutas del Frontend ([routePaths.js](../frontend/src/routes/routePaths.js))

| Grupo | Rutas Activas |
|---|---|
| **Públicas y Legal** | `/`, `/login`, `/registro`, `/registro-comprador`, `/registro-taller`, `/recuperar`, `/recuperar-contrasena`, `/legal`, `/politicas`, `/estado/:code` |
| **Comprador** | `/comprador` (redirige a `/comprador/perfil`), `/comprador/perfil`, `/comprador/garaje`, `/comprador/catalogo`, `/comprador/piezas/:id`, `/comprador/visor-3d`, `/comprador/wishlist`, `/comprador/solicitudes`, `/comprador/checkout`, `/comprador/ordenes` |
| **Taller Colaborador** | `/taller`, `/taller/inventario`, `/taller/cotizaciones`, `/taller/pedidos` |
| **Admin, IA y Auditor** | `/admin`, `/admin/moderacion`, `/admin/usuarios`, `/admin/operaciones`, `/admin/modelos-3d`, `/ia`, `/auditor`, `/perfil-privacidad` |

---

## 7. Entregables Visuales Vectoriales y Documento Formal (`docs/entregables/`)

Los mockups de alta fidelidad en escritorio (`1440×900`) y móvil (`390×844`) siguiendo la paleta Apple iOS Glass (`#FFFFFF`, `#F5F5F7`, `#6D28D9`, `#18181B`, `#059669`), así como el anteproyecto compilado, residen en `docs/entregables/`:

- **Documento Formal Exportado:** [Anteproyecto_APEX_OEM_CR.docx](./entregables/Anteproyecto_APEX_OEM_CR.docx) (compilación íntegra de [ANTEPROYECTO.md](./ANTEPROYECTO.md) y [REQUERIMIENTOS_Y_HU.md](./REQUERIMIENTOS_Y_HU.md)).
- **Mockup Desktop 1 (`1440×900`):** [desktop_catalogo_y_visor_3d.svg](./entregables/mockups/desktop_catalogo_y_visor_3d.svg) — Explorador OEM paginado `3×3`, visor Three.js interactivo, comparador local CR vs. importación con BCCR y botones flotantes apilados sobre footer fijo.
- **Mockup Desktop 2 (`1440×900`):** [desktop_panel_admin_y_trazabilidad.svg](./entregables/mockups/desktop_panel_admin_y_trazabilidad.svg) — Dashboard ejecutivo con gráficas SVG reales, KPIs CRM/Ley N.° 8968 y Reporte Automatizado de Trazabilidad OEM en 4 etapas.
- **Mockup Móvil 1 (`390×844`):** [mobile_garaje_y_horas_motor.svg](./entregables/mockups/mobile_garaje_y_horas_motor.svg) — Garaje NHTSA en viewport móvil, telemetría BLE/ESP32, alertas preventivas por porcentaje de desgaste y lealtad `4=1`.
- **Mockup Móvil 2 (`390×844`):** [mobile_lista_deseos_y_checkout_bccr.svg](./entregables/mockups/mobile_lista_deseos_y_checkout_bccr.svg) — Lista de deseos, banner de descuento automático `12%` para clientes frecuentes (`3+` pedidos) y resumen de checkout atómico BCCR.

