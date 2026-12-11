# Libro de Marca, Sistema de Diseño iOS y Mockups — APEX OEM CR

**Documento:** Guía Oficial de Identidad Visual, Normativa de Logotipo, Tokens Cromáticos y Mapas Wireframe por Módulo  
**Referencia Técnica:** [ApexLogo.jsx](../../frontend/src/components/ApexLogo.jsx), [tailwind.config.js](../../frontend/tailwind.config.js), [index.css](../../frontend/src/index.css), [IosUiControls.jsx](../../frontend/src/components/ui/IosUiControls.jsx), [ApexCharts.jsx](../../frontend/src/components/ui/ApexCharts.jsx), [MotoKineticBackground.jsx](../../frontend/src/components/MotoKineticBackground.jsx)

---

## 1. Esencia y Posicionamiento de Marca

- **Nombre Oficial:** **APEX OEM CR**
- **Propuesta de Valor:** Precisión OEM, transparencia cambiaria (BCCR) y trazabilidad 3D para el motociclismo Motocross y Enduro en Costa Rica.
- **Tono Comunicacional:** Técnico, directo, confiable y cercano al piloto y taller profesional; redactado en español natural de comercio electrónico costarricense sin jerga interna de desarrollo expuesta al usuario final.

---

## 2. Sistema Cromático Oficial (HEX, RGB y CMYK)

La interfaz abandona el modo oscuro genérico para privilegiar legibilidad en taller, contraste óptimo bajo luz natural y estética **Apple iOS Glass**:

| Token / Uso | HEX | RGB | CMYK (Impresión) | Función Visual |
|---|---|---|---|---|
| **Superficie Primaria** | `#FFFFFF` | `rgb(255, 255, 255)` | `C:0% M:0% Y:0% K:0%` | Tarjetas principales, tablas, modales y barra inferior fija. |
| **Fondo Lienzo (Canvas Apple)** | `#F5F5F7` | `rgb(245, 245, 247)` | `C:1% M:1% Y:0% K:3%` | Fondo base de la plataforma y paneles secundarios. |
| **Borde Sutil** | `#E5E7EB` | `rgb(229, 231, 235)` | `C:3% M:2% Y:0% K:8%` | Delimitación limpia de tarjetas, inputs, divisores y paginación. |
| **Púrpura Técnico (`apex.violet`)** | `#6D28D9` | `rgb(109, 40, 217)` | `C:50% M:82% Y:0% K:15%` | Acento principal, botones primarios, píldoras activas y contorno del isotipo. |
| **Púrpura Brillante (`apex.purple`)** | `#9D00FF` | `rgb(157, 0, 255)` | `C:38% M:100% Y:0% K:0%` | Estado *hover* de CTAs, anillos de enfoque y vértice energético central del isotipo. |
| **Tint Suave Púrpura (`apex.soft`)** | `#F3E8FF` | `rgb(243, 232, 255)` | `C:5% M:9% Y:0% K:0%` | Fondos de etiquetas OEM, badges de categoría y tarjetas de convenios. |
| **Negro Título (`apple.title`)** | `#09090B` | `rgb(9, 9, 11)` | `C:18% M:18% Y:0% K:96%` | Encabezados principales, montos clave y fondo del isotipo hexagonal. |
| **Negro Carbón (`apple.text`)** | `#18181B` | `rgb(24, 24, 27)` | `C:11% M:11% Y:0% K:89%` | Cuerpo de lectura y controles secundarios. |
| **Gris Secundario (`apple.secondary`)** | `#52525B` | `rgb(82, 82, 91)` | `C:10% M:10% Y:0% K:64%` | Metadatos, etiquetas auxiliares, subtítulos y footer fijo. |
| **Verde Esmeralda (Éxito / Stock CR)** | `#059669` | `rgb(5, 150, 105)` | `C:97% M:0% Y:30% K:41%` | Stock inmediato en CR, verificación Hacienda, ahorro y descuento `3+` pedidos. |
| **Azul Técnico (Logística / Info)** | `#0284C7` | `rgb(2, 132, 199)` | `C:99% M:34% Y:0% K:22%` | Estados de tránsito aéreo/aduana y comparativas secundarias. |
| **Ámbar Alerta (Moderación / Horómetro)** | `#D97706` | `rgb(217, 119, 6)` | `C:0% M:45% Y:97% K:15%` | Desgaste preventivo cercano a umbral, observaciones y anomalías. |
| **Rojo Error / Crítico** | `#DC2626` | `rgb(220, 38, 38)` | `C:0% M:83% Y:83% K:14%` | Prioridad crítica, bloqueos de seguridad y alertas de validación. |

---

## 3. Normativa Oficial del Logotipo, Retícula y Usos

### 3.1 Geometría y Versiones Oficiales (`ApexLogo.jsx`)
El emblema de **APEX OEM CR** se construye en cuadrícula base `40×40` mediante un hexágono regular oscuro (`#09090B`) con trazo exterior púrpura (`#6D28D9`), un chevron ascendente blanco (`#FFFFFF`) en forma de vértice `"A"` y un punto focal circular (`#9D00FF`):

1. **Versión Principal Horizontal:** Isotipo hexagonal (`34px`) a la izquierda seguido de wordmark `APEX OEM CR` en `Inter ExtraBold` (`#09090B`) y descriptor `MX / ENDURO` (`JetBrains Mono`, `#6D28D9`). Uso estándar en `Navbar`, encabezados web y documentos corporativos.
2. **Isotipo (Emblema Hexagonal Standalone):** Hexágono único con `"A"` y punto púrpura sin wordmark. Uso reservado para favicons, avatar institucional, sellos digitales de garantía y botones compactos móviles (`<= 48px`).
3. **Versión Monocromática (Positiva / Negativa):**
   - *Monocromática Oscura:* Hexágono y wordmark en carbón `#09090B` / `#18181B` con fondo transparente para impresión láser, facturas y documentos legales.
   - *Monocromática Invertida:* Trazos y wordmark 100 % blanco `#FFFFFF` sobre fondo `#6D28D9` o `#09090B`.

### 3.2 Retícula de Construcción, Área de Protección y Tamaños Mínimos

```text
   +-------------------------------------------------------+
   |                     1.5x (Margen)                     |
   |     +----------+                                      |
   |1.5x | /  /\  \ |   APEX OEM CR                   1.5x |
   |     | \ /__\ / |   MX / ENDURO · BCCR                 |
   |     +----------+   <-- Paso modular base: 8px -->     |
   |                     1.5x (Margen)                     |
   +-------------------------------------------------------+
```

- **Unidad Modular Base (`Grid`):** **`8px`** (`0.5rem` en Tailwind CSS). Todos los márgenes internos (`p-4`, `p-6`), radios de tarjetas (`16px` / `24px`), separación entre tarjetas (`gap-3` / `gap-4`) y alineación del logotipo respetan múltiplos de `8px`.
- **Área de Protección (Respeto):** **`1.5x`**, medida a partir de la altura o ancho base `x` del isotipo hexagonal (`x = 40px` en escala estándar -> resguardo libre mínimo de `60px` en piezas promocionales o `12px` en UI compacta proporcional al tamaño reducido). Ningún texto, borde o botón puede invadir esa zona.
- **Tamaños Mínimos Obligatorios:**
  * **Entorno Digital / Web:** **`120px`** de ancho total para la versión horizontal completa; **`28px`** de lado para el isotipo aislado.
  * **Entorno Impreso:** **`30mm`** de ancho total para la versión horizontal; **`8mm`** de lado para el isotipo aislado.

### 3.3 Usos Incorrectos Prohibidos
1. **Deformar o estirar** desproporcionadamente el ancho/alto del hexágono o la tipografía.
2. **Rotar o inclinar** el isotipo fuera de su eje vertical de `0°`.
3. **Sustituir la paleta oficial** por degradados multicolor, verde neón o tonos fuera del sistema HEX/CMYK definido.
4. **Colocar la versión horizontal oscura sobre fondos negros o fotografías oscuras** sin el contenedor cristal (`#FFFFFF` al `88%` con `backdrop-blur-md`).
5. **Reemplazar las tipografías oficiales** (`Inter` para marca/UI y `JetBrains Mono` para códigos/tabulares).
6. **Eliminar el vértice púrpura `#9D00FF`** en la versión a color completo.

---

## 4. Tipografía y Componentes Firma iOS

- **Tipografía Principal (`sans`):** `'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif`.
- **Tipografía Técnica (`mono` / `.font-mono-tech`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` con `font-variant-numeric: tabular-nums` en códigos OEM, precios USD/CRC y lecturas de horómetro.
- **Componentes de Interfaz:** `.ios-card`, `.ios-card-lg`, `.ios-glass`, `IosSegmentedTabs`, `IosModal`, `IosPagination` (`3×3`), `MotoKineticBackground` (GPU `translate3d`), `ApexCharts` SVG interactivos, `<AiDecisionCard />` (clasificación, prioridad y alertas en `AuditLog`) y `<Footer />` fijo de `44px`.

---

## 5. Índice Completo de Mockups Vectoriales (`docs/entregables/mockups/`)

Todos los flujos y pantallas definidas en [routePaths.js](../../frontend/src/routes/routePaths.js) cuentan con cobertura **7/7 en Escritorio (`1280×800`) y 7/7 en Móvil (`390×844`)** (14 archivos SVG verificados):

| Módulo / Rol | Mockup Escritorio (`1280×800`) | Mockup Móvil (`390×844`) | Pantallas y Rutas Cubiertas |
|---|---|---|---|
| **Público y Autenticación** | [`public_auth/desktop_landing_login_registro_legal.svg`](./entregables/mockups/public_auth/desktop_landing_login_registro_legal.svg) | [`public_auth/mobile_landing_login_registro_legal.svg`](./entregables/mockups/public_auth/mobile_landing_login_registro_legal.svg) | Landing `/`, Login + Google Sign-In `/login`, Registro Comprador TSE + Ley 8968 `/registro-comprador`, Afiliar Taller Hacienda `/registro-taller`, Recuperación OTP Gmail `/recuperar`, Políticas `/legal`, Estados HTTP `/estado/:code` |
| **Comprador (Catálogo y Visor 3D)** | [`desktop_catalogo_y_visor_3d.svg`](./entregables/mockups/desktop_catalogo_y_visor_3d.svg) | [`mobile_garaje_y_horas_motor.svg`](./entregables/mockups/mobile_garaje_y_horas_motor.svg) | Explorador `3×3` `/comprador/catalogo`, Visor 3D PBR + Calibración `/comprador/visor-3d`, Comparador BCCR `/comprador/piezas/:id`, Garaje NHTSA + Horómetro BLE/ESP32 + Lealtad `4=1` (`/comprador/garaje`) |
| **Comprador (Perfil, Panel, Deseos, Solicitudes, Checkout y Órdenes)** | [`buyer/desktop_comprador_perfil_panel_solicitudes_ordenes.svg`](./entregables/mockups/buyer/desktop_comprador_perfil_panel_solicitudes_ordenes.svg) | [`buyer/mobile_comprador_perfil_panel_solicitudes_ordenes.svg`](./entregables/mockups/buyer/mobile_comprador_perfil_panel_solicitudes_ordenes.svg) y [`mobile_lista_deseos_y_checkout_bccr.svg`](./entregables/mockups/mobile_lista_deseos_y_checkout_bccr.svg) | Perfil circular + Mi Panel + ARCO `/comprador/perfil`, Deseos + 12% cliente frecuente (`3+` pedidos) `/comprador/wishlist`, Solicitudes IA #5 `/comprador/solicitudes`, Checkout BCCR `/comprador/checkout`, Órdenes 6 Hitos + Garantías `/comprador/ordenes` |
| **Taller Colaborador Completo** | [`workshop/desktop_taller_completo.svg`](./entregables/mockups/workshop/desktop_taller_completo.svg) | [`workshop/mobile_taller_completo.svg`](./entregables/mockups/workshop/mobile_taller_completo.svg) | Panel Taller + Gráficas SVG + Convenio `4=1` + Copiloto IA #7 `/taller`, Inventario OEM + Magic Bytes `/taller/inventario`, Cotizaciones `/taller/cotizaciones`, Pedidos y Guías `/taller/pedidos` |
| **Administrador (Analítica y Trazabilidad)** | [`desktop_panel_admin_y_trazabilidad.svg`](./entregables/mockups/desktop_panel_admin_y_trazabilidad.svg) | *(Integrado en vistas móviles de Admin y Auditoría)* | Dashboard Ejecutivo SVG `/admin` y Reporte Automatizado de Trazabilidad OEM en 4 etapas (`/admin/operaciones`, `/auditor`) |
| **Administrador (Moderación, CRM, 3D y Usuarios)** | [`admin/desktop_admin_moderacion_crm_3d_usuarios.svg`](./entregables/mockups/admin/desktop_admin_moderacion_crm_3d_usuarios.svg) | [`admin/mobile_admin_moderacion_crm_3d_usuarios.svg`](./entregables/mockups/admin/mobile_admin_moderacion_crm_3d_usuarios.svg) | Cola Moderación + Selector Visual Fotos Curadas `/admin/moderacion`, CRM Postventa Horómetro `/admin`, Modelos 3D `.glb` `/admin/modelos-3d`, Usuarios/Roles y Cliente Confianza `/admin/usuarios`, Reclamos `/admin/operaciones` |
| **Auditoría y Centro 17 Agentes IA** | [`auditor_ai/desktop_auditor_y_centro_17_agentes.svg`](./entregables/mockups/auditor_ai/desktop_auditor_y_centro_17_agentes.svg) | [`auditor_ai/mobile_auditor_y_centro_17_agentes.svg`](./entregables/mockups/auditor_ai/mobile_auditor_y_centro_17_agentes.svg) | Panel Auditor `/auditor` (Bitácora Inmutable, Trazabilidad CSV/PDF, Evaluación IA #12 Ley 8968) y Centro de 17 Agentes `/ia` (4 Capas + Probar en Vivo 1 Clic + `<AiDecisionCard />` con citas verificables) |

---

## 6. Entregables Documentales Complementarios

- **Anteproyecto Formal Exportado (Word OOXML):** [`Anteproyecto_APEX_OEM_CR.docx`](./entregables/Anteproyecto_APEX_OEM_CR.docx) (compilación de [`ANTEPROYECTO.md`](./ANTEPROYECTO.md) y [`REQUERIMIENTOS_Y_HU.md`](./REQUERIMIENTOS_Y_HU.md)).
- **Matriz de Decisión y Efecto Real de los 17 Agentes IA:** [`AGENTES_IA_DECISION_MATRIZ.md`](./AGENTES_IA_DECISION_MATRIZ.md).
- **Cronograma Detallado con Fechas y Sprints:** [`CRONOGRAMA.md`](./CRONOGRAMA.md).
