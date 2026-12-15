export const ARCHITECTURE_LAYERS = [
  {
    layer: 1,
    key: 'discovery_compatibility',
    shortLabel: 'Capa 1 · OEM & 3D',
    title: 'Capa 1 · Descubrimiento, Compatibilidad, Visor 3D y Recomendador',
    summary:
      'Búsqueda de repuestos, validación contra garaje vehicular, contexto 3D, solicitudes nuevas y compra complementaria.',
  },
  {
    layer: 2,
    key: 'quoting_workshops_warranty',
    shortLabel: 'Capa 2 · Cotización & RAG',
    title: 'Capa 2 · Cotización BCCR, Talleres, Soporte y Garantías',
    summary:
      'Comparador local vs. importación, armador de kits de desgaste, pre-validación de talleres, consultas RAG y reclamos.',
  },
  {
    layer: 3,
    key: 'executive_finance_compliance',
    shortLabel: 'Capa 3 · Dirección & Ley 8968',
    title: 'Capa 3 · Dirección Ejecutiva, Finanzas BCCR y Cumplimiento',
    summary:
      'KPIs operativos globales, conciliación financiera USD/CRC contra BCCR y puntaje de privacidad Ley N.° 8968.',
  },
  {
    layer: 4,
    key: 'autonomous_supervision_ops',
    shortLabel: 'Capa 4 · Autónomos CR',
    title: 'Capa 4 · Supervisión Autónoma de Calidad, Precios, Horómetro y Logística',
    summary:
      'Auditoría automática de cola pendiente, detección de sobreprecio/dumping, alertas CRM y monitoreo SLA.',
  },
];

export const SPECIALIZED_AGENT_SPECS = [
  {
    key: 'compatibility',
    agent_number: 1,
    title: 'Compatibilidad y Garaje OEM',
    shortSummary:
      'Verifica si un repuesto calza con la moto del comprador e incluye par de apriete e equivalencias.',
    whatItDoes:
      'Consulta en MySQL las tablas UserGarage, OemPart y MotorcycleCatalog para validar compatibilidad exacta, detectar piezas equivalentes del mismo sistema mecánico y calcular especificaciones de torque OEM.',
    inputs: [
      {
        name: 'Moto (opcional)',
        required: false,
        description: 'Motocicleta específica a validar; si se omite, evalúa el garaje del usuario.',
      },
      {
        name: 'Pieza OEM o consulta',
        required: false,
        description: 'Repuesto seleccionado del catálogo o código/nombre escrito manualmente.',
      },
    ],
    expectedOutput:
      'Dictamen de compatibilidad, vehículo evaluado, lista de piezas equivalentes en MySQL y tabla de torque de montaje en Nm.',
    manualSteps: [
      'Selecciona una motocicleta y una pieza OEM del catálogo real (por ejemplo 5TA-11311-00-00).',
      'Ejecuta la consulta para revisar si calza y ver sus equivalentes y especificaciones de torque.',
    ],
    fields: {
      showMoto: true,
      motoRequired: false,
      showPart: true,
      partRequired: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Código OEM o nombre de pieza (opcional)',
      textPlaceholder: 'Ej: 5TA-11311-00-00, cilindro o filtro de aceite',
      paramSummary: 'Evalúa la pieza elegida contra la motocicleta seleccionada o el garaje en MySQL.',
    },
    demoQuery: '5TA-11311-00-00',
    demoContext: { oem_code: '5TA-11311-00-00' },
  },
  {
    key: 'customs_quote',
    agent_number: 2,
    title: 'Cotizador y Logística Aduanal CR',
    shortSummary:
      'Desglosa costo local en Costa Rica vs. importación con IVA 13 %, arancel y tipo de cambio BCCR.',
    whatItDoes:
      'Cruza WorkshopInventory con el tipo de cambio vigente en ExchangeRateLog (BCCR / Hacienda) y aplica las reglas de pricingService para comparar entrega local CR frente a importación integral según zona.',
    inputs: [
      {
        name: 'Pieza OEM (recomendada)',
        required: false,
        description: 'Repuesto a cotizar en talleres locales e importación.',
      },
      {
        name: 'Zona de entrega CR',
        required: false,
        description: 'Zona GAM o Resto del País para ajustar el costo de envío local.',
      },
    ],
    expectedOutput:
      'Desglose en USD y CRC (precio base, flete aéreo, arancel aduanal, IVA 13 % y envío local) con mejor opción de compra.',
    manualSteps: [
      'Elige un repuesto del catálogo y la zona de entrega (GAM o Resto del País).',
      'Pulsa "Ejecutar consulta real" para ver el comparativo exacto en colones y dólares.',
    ],
    fields: {
      showMoto: false,
      showPart: true,
      partRequired: false,
      showZone: true,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Código OEM alternativo (opcional)',
      textPlaceholder: 'Ej: 5TA-11311-00-00',
      paramSummary: 'Calcula cotización local CR e importación usando el tipo de cambio BCCR vigente.',
    },
    demoQuery: '5TA-11311-00-00',
    demoContext: { delivery_zone: 'gam' },
  },
  {
    key: 'motor_hours_diagnosis',
    agent_number: 3,
    title: 'Diagnóstico de Horómetro y Mantenimiento',
    shortSummary:
      'Revisa horas de motor y planes de servicio para alertar mantenimientos vencidos o próximos.',
    whatItDoes:
      'Lee la última lectura en MotorHourReading y los intervalos de MotorcycleMaintenancePlan para calcular porcentaje de desgaste actual y recomendar los repuestos OEM necesarios ahora.',
    inputs: [
      {
        name: 'Motocicleta',
        required: false,
        description: 'Motocicleta cuyo plan de horas-motor deseas diagnosticar.',
      },
    ],
    expectedOutput:
      'Horas actuales registradas, porcentaje de avance de cada intervalo, servicios urgentes y lista de códigos OEM recomendados.',
    manualSteps: [
      'Selecciona una motocicleta del catálogo (ej. Yamaha YZ450F o KTM 300 EXC).',
      'Ejecuta la consulta para evaluar su desgaste y los repuestos preventivos recomendados.',
    ],
    fields: {
      showMoto: true,
      motoRequired: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Síntoma o consulta de mantenimiento (opcional)',
      textPlaceholder: 'Ej: revisión 40 horas, cambio de aceite y filtro',
      paramSummary: 'Cruza lecturas de horómetro e intervalos configurados en MySQL para la moto elegida.',
    },
    demoQuery: 'Diagnóstico preventivo por horas de motor',
    demoContext: {},
  },
];

export const AGENT_SPECS_BY_NUMBER = {
  1: {
    shortSummary:
      'Encuentra repuestos por nombre o código, identifica reemplazos oficiales vigentes y resume ofertas activas.',
    whatItDoes:
      'Consulta la tabla OemPart mediante catalogService y recorre hasta 4 niveles de reemplazos de fabricante para encontrar la referencia vigente. Además verifica WorkshopInventory y aplica el tipo de cambio BCCR.',
    inputs: [
      { name: 'Consulta o código OEM', required: false, description: 'Nombre de pieza, síntoma o código OEM (ej. 5TA-11311-00-00).' },
      { name: 'Motocicleta', required: false, description: 'Filtro opcional para acotar la búsqueda a un modelo específico.' },
    ],
    expectedOutput:
      'Lista de candidatos OEM con su código activo vigente, precios en USD/CRC, cantidad de ofertas aprobadas y resumen de disponibilidad.',
    manualSteps: [
      'Elige opcionalmente una moto o deja "Todas / Auto".',
      'Escribe "5TA-11311-00-00" o "pistón" en el campo de consulta.',
      'Pulsa "Ejecutar consulta real" para inspeccionar candidatos y ofertas.',
    ],
    fields: {
      showMoto: true,
      motoRequired: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Búsqueda OEM (código, pieza o síntoma)',
      textPlaceholder: 'Ej: 5TA-11311-00-00, pistón o filtro de aceite',
      paramSummary: 'Busca en OemPart por texto/código y filtra por la moto elegida si se indica.',
    },
    demoQuery: '5TA-11311-00-00',
    demoContext: { oem_code: '5TA-11311-00-00' },
  },
  2: {
    shortSummary:
      'Valida en 4 estados reales si una pieza calza con tu moto o mediante reemplazo oficial de fábrica.',
    whatItDoes:
      'Busca la pieza en OemPart y la compara contra la motocicleta seleccionada o contra el garaje real en UserGarage (protegido contra IDOR). Emite 4 dictámenes estrictos: compatible_exacto, compatible_por_reemplazo_oem, no_compatible o evidencia_insuficiente.',
    inputs: [
      { name: 'Pieza OEM', required: true, description: 'Repuesto a validar (por ID de catálogo o código OEM escrito).' },
      { name: 'Motocicleta', required: false, description: 'Moto específica a comparar; si se omite, evalúa tu UserGarage.' },
    ],
    expectedOutput:
      'Dictamen exacto de compatibilidad, vehículo evaluado y pieza de reemplazo si el código original fue sustituido.',
    manualSteps: [
      'Selecciona una pieza OEM en el selector de repuestos.',
      'Elige una motocicleta para forzar la comparación o déjala automática para usar el garaje.',
      'Pulsa "Ejecutar consulta real" para obtener el dictamen.',
    ],
    fields: {
      showMoto: true,
      motoRequired: false,
      showPart: true,
      partRequired: true,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Código OEM directo (opcional si ya elegiste pieza)',
      textPlaceholder: 'Ej: 5TA-11311-00-00',
      paramSummary: 'Valida compatibilidad de la Pieza OEM seleccionada contra la Moto o UserGarage.',
    },
    demoQuery: '5TA-11311-00-00',
    demoContext: { oem_code: '5TA-11311-00-00' },
  },
  3: {
    shortSummary:
      'Conecta un nodo 3D del modelo con su repuesto OEM, piezas vecinas del ensamble y stock en Costa Rica.',
    whatItDoes:
      'Relaciona el identificador de malla 3D (Model3DAsset / mesh_node_id) con su ficha OemPart, identifica repuestos adyacentes del mismo sistema mecánico, consulta ofertas en WorkshopInventory y extrae notas técnicas de la base RAG.',
    inputs: [
      { name: 'Pieza OEM', required: false, description: 'Repuesto de referencia del despiece 3D.' },
      { name: 'Nodo 3D o código OEM', required: false, description: 'Nombre de malla en el modelo .glb (ej. Part1, Part6) o código OEM.' },
    ],
    expectedOutput:
      'Ficha del componente seleccionado, piezas adyacentes del ensamble, extractos técnicos RAG y stock aprobado en CR.',
    manualSteps: [
      'Selecciona una pieza o escribe un nodo 3D válido como "Part1".',
      'Ejecuta la consulta para ver piezas vecinas y existencias locales.',
    ],
    fields: {
      showMoto: false,
      showPart: true,
      partRequired: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'ID de malla 3D o código OEM',
      textPlaceholder: 'Ej: Part1, Part6 o 5TA-11311-00-00',
      paramSummary: 'Inspecciona el nodo 3D o código OEM junto con piezas adyacentes y contexto RAG.',
    },
    demoQuery: 'Part1',
    demoContext: { oem_code: '5TA-11311-00-00', mesh_node_id: 'Part1' },
  },
  4: {
    shortSummary:
      'Compara todas las ofertas aprobadas locales vs. importación para hallar el menor precio y plazo.',
    whatItDoes:
      'Ejecuta getPartDetailAndOffers sobre OemPart, WorkshopInventory y BCCR, ordena las ofertas por precio comparable en colones y rapidez en días, y calcula una referencia de importación determinista según la zona de entrega.',
    inputs: [
      { name: 'Pieza OEM', required: true, description: 'Repuesto del catálogo sobre el cual construir la matriz comparativa.' },
      { name: 'Zona de entrega CR', required: false, description: 'GAM o Resto del País para estimar costo de envío.' },
    ],
    expectedOutput:
      'Matriz comparativa con oferta más económica, entrega más rápida, ahorro en CRC y días ahorrados.',
    manualSteps: [
      'Selecciona cualquier pieza OEM en el selector.',
      'Elige Zona GAM o Resto del País.',
      'Pulsa "Ejecutar consulta real" para ver el comparativo BCCR.',
    ],
    fields: {
      showMoto: false,
      showPart: true,
      partRequired: true,
      showZone: true,
      showOfferPrecheck: false,
      showText: false,
      paramSummary: 'Compara ofertas aprobadas en CR vs. importación para la Pieza OEM y Zona elegidas.',
    },
    demoQuery: '',
    demoContext: { oem_code: '5TA-11311-00-00', delivery_zone: 'gam' },
  },
  5: {
    shortSummary:
      'Estructura solicitudes de repuestos faltantes, sugiere códigos OEM posibles y clasifica criticidad.',
    whatItDoes:
      'Analiza el nombre del repuesto y síntoma reportado, busca coincidencias y reemplazos oficiales en OemPart, clasifica la urgencia real (si inmoviliza la moto o es preventivo) y deja lista la estructura para PartRequest.',
    inputs: [
      { name: 'Repuesto o síntoma', required: true, description: 'Descripción de la falla o nombre de la pieza buscada.' },
      { name: 'Motocicleta', required: false, description: 'Vehículo al que pertenece la solicitud.' },
    ],
    expectedOutput:
      'Nivel de criticidad (inmoviliza_moto vs. preventivo), códigos OEM candidatos y borrador estructurado para cotizar en talleres.',
    manualSteps: [
      'Elige una motocicleta de referencia.',
      'Describe la pieza o falla (ej. "Pistón forjado medida A, pérdida de compresión").',
      'Ejecuta para ver criticidad y códigos candidatos.',
    ],
    fields: {
      showMoto: true,
      motoRequired: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Pieza solicitada o síntoma mecánico',
      textPlaceholder: 'Ej: Pistón forjado medida A para motor 250cc',
      paramSummary: 'Detecta códigos OEM candidatos y clasifica criticidad a partir de la moto y texto.',
    },
    demoQuery: 'Pistón forjado medida A para motor 250cc',
    demoContext: {
      part_name: 'Pistón forjado medida A',
      symptom: 'Pérdida de compresión en cilindro',
    },
  },
  6: {
    shortSummary:
      'Arma un kit de mantenimiento con piezas de desgaste para una moto y calcula su ahorro local.',
    whatItDoes:
      'Filtra repuestos de desgaste o mantenimiento en OemPart para la motocicleta elegida (o usa el catálogo vehicular como respaldo) y compara el costo total del kit en Costa Rica frente a importación vía pricingService.',
    inputs: [
      { name: 'Motocicleta', required: true, description: 'Moto obligatoria sobre la cual armar el kit de mantenimiento.' },
      { name: 'Zona de entrega CR', required: false, description: 'GAM o Resto del País para calcular envío.' },
    ],
    expectedOutput:
      'Lista de piezas del kit, total local en CRC, total de importación en CRC y ahorro estimado.',
    manualSteps: [
      'Selecciona obligatoriamente una motocicleta en el selector.',
      'Elige la zona de entrega (GAM o Resto del País).',
      'Ejecuta para armar el kit y comparar costos totales.',
    ],
    fields: {
      showMoto: true,
      motoRequired: true,
      showPart: false,
      showZone: true,
      showOfferPrecheck: false,
      showText: false,
      paramSummary: 'Agrupa piezas de desgaste en OemPart para la Moto obligatoria y calcula ahorro CR.',
    },
    demoQuery: '',
    demoContext: { motoHint: 'Yamaha YZ250F', delivery_zone: 'gam' },
  },
  7: {
    shortSummary:
      'Pre-valida publicaciones de talleres: código OEM, URL de factura, tarifa vs. referencia y plazo.',
    whatItDoes:
      'Simula las reglas de moderación antes de guardar en WorkshopInventory: valida formato oficial de código OEM, evidencia documental (/uploads/... o https://), alerta si la tarifa supera ±40 % respecto a reference_usd y verifica coherencia de entrega.',
    inputs: [
      { name: 'Código OEM', required: true, description: 'Código de pieza a validar (5 a 30 caracteres alfanuméricos/guiones).' },
      { name: 'Precio USD, modalidad y días', required: false, description: 'Datos comerciales de la oferta para probar desvíos >40 % o incoherencia logística.' },
    ],
    expectedOutput:
      'Bandera ready_for_moderation, desviación porcentual de tarifa, coherencia logística y observaciones concretas.',
    manualSteps: [
      'Elige una pieza o escribe su código OEM (ej. 5TA-11311-00-00).',
      'Ajusta precio USD, disponibilidad y días de entrega para probar alertas.',
      'Pulsa "Ejecutar consulta real" para obtener las observaciones previas a moderación.',
    ],
    fields: {
      showMoto: false,
      showPart: true,
      partRequired: false,
      showZone: false,
      showOfferPrecheck: true,
      showText: true,
      textLabel: 'Código OEM a pre-validar',
      textPlaceholder: 'Ej: 5TA-11311-00-00',
      paramSummary: 'Valida formato OEM, factura, desviación >40 % vs. referencia y coherencia logística.',
    },
    demoQuery: '5TA-11311-00-00',
    demoContext: {
      oem_code: '5TA-11311-00-00',
      availability_type: 'inmediato_cr',
      delivery_days: 2,
      price_usd: 325,
      evidence_url: '/uploads/evidences/factura-oem-demo.pdf',
    },
  },
  8: {
    shortSummary:
      'Responde dudas técnicas y normativas con citas verificadas de políticas activas y manuales.',
    whatItDoes:
      'Consulta la base de conocimiento RAG (docs/legal/ + LegalPolicy en MySQL), recupera fragmentos relevantes con su puntaje de respaldo y sugiere derivar a solicitudes (#5) o garantías (#9) según la consulta.',
    inputs: [
      { name: 'Pregunta técnica o legal', required: true, description: 'Consulta sobre garantía OEM, programa 4=1, privacidad Ley N.° 8968 o logística.' },
    ],
    expectedOutput:
      'Respuesta fundamentada con citas verificables, evidence_score y recomendación de derivación si aplica.',
    manualSteps: [
      'Escribe una pregunta sobre garantías, Ley N.° 8968 o programa 4=1.',
      'Pulsa "Ejecutar consulta real" para ver fragmentos citados y su puntaje.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Pregunta sobre normativa o soporte técnico',
      textPlaceholder: 'Ej: ¿Cómo funciona la garantía OEM y el programa 4=1?',
      paramSummary: 'Consulta documentos legales en MySQL/Markdown mediante búsqueda semántica RAG.',
    },
    demoQuery: '¿Cómo funciona la garantía de repuestos OEM y el programa 4=1 en Costa Rica?',
    demoContext: {
      question: '¿Cómo funciona la garantía de repuestos OEM y el programa 4=1 en Costa Rica?',
    },
  },
  9: {
    shortSummary:
      'Audita reclamos de garantía abiertos según evidencia adjunta y plazo de cobertura sin autocerrar.',
    whatItDoes:
      'Lee WarrantyClaim junto con Order y Workshop para comprobar si existe evidence_url válida, descripción detallada (mínimo 20 caracteres) y si el reclamo ingresó dentro de la ventana de garantía de 30 días. Nunca cierra casos automáticamente.',
    inputs: [
      { name: 'ID de reclamo (opcional)', required: false, description: 'ID específico en WarrantyClaim; vacío analiza todos los reclamos abiertos.' },
    ],
    expectedOutput:
      'Evaluación por reclamo con estado de evidencia, días desde la orden, acción sugerida y bandera auto_closed: false.',
    manualSteps: [
      'Deja el campo vacío para auditar todos los reclamos abiertos o escribe un ID numérico.',
      'Ejecuta la consulta para revisar cobertura y sugerencia de resolución.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'ID de reclamo opcional (vacío = todos los abiertos)',
      textPlaceholder: 'Opcional: ej. 1 (vacío revisa todos los casos abiertos)',
      paramSummary: 'Inspecciona WarrantyClaim en MySQL evaluando evidencia y ventana de 30 días.',
    },
    demoQuery: '',
    demoContext: { warranty_window_days: 30 },
  },
  10: {
    shortSummary:
      'Consolida indicadores globales del marketplace, cobertura del catálogo y cuello de botella actual.',
    whatItDoes:
      'Ejecuta conteos agregados en tiempo real sobre MotorcycleCatalog, OemPart, Workshop, WorkshopInventory, Order y WarrantyClaim para calcular cobertura OEM, tasa de aprobación de talleres y prioridad operativa.',
    inputs: [
      { name: 'Sin parámetros manuales', required: false, description: 'Consulta directamente los totales actuales de MySQL.' },
    ],
    expectedOutput:
      'Cobertura de catálogo (%), tasa de aprobación de talleres (%), cuello de botella principal y totales ejecutivos.',
    manualSteps: [
      'Selecciona este agente (disponible para Administrador y Auditor).',
      'Pulsa "Ejecutar consulta real" sin llenar campos adicionales.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere parámetros manuales: consolida métricas ejecutivas directamente desde MySQL.',
      paramSummary: 'Consulta conteos reales en todas las tablas maestras y operativas.',
    },
    demoQuery: '',
    demoContext: {},
  },
  11: {
    shortSummary:
      'Concilia montos de órdenes USD/CRC, comisión de plataforma (8 %) y liquidación a talleres vía BCCR.',
    whatItDoes:
      'Suma el desglose financiero de todas las órdenes en Order (pieza, flete, aduana, entrega), contrasta contra el tipo de cambio oficial vigente de ExchangeRateLog y calcula margen de plataforma vs. liquidación neta a talleres.',
    inputs: [
      { name: 'Sin parámetros manuales', required: false, description: 'Lee directamente Order y el tipo de cambio vigente en BCCR.' },
    ],
    expectedOutput:
      'Totales en USD y CRC, liquidación a talleres, margen de plataforma (8 %) y varianza cambiaria BCCR.',
    manualSteps: [
      'Selecciona el agente (disponible para Administrador y Auditor).',
      'Pulsa "Ejecutar consulta real" para conciliar las órdenes vigentes.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere entradas manuales: concilia automáticamente las órdenes en Order con la tasa BCCR.',
      paramSummary: 'Calcula liquidación financiera y varianza cambiaria BCCR sobre Order.',
    },
    demoQuery: '',
    demoContext: {},
  },
  12: {
    shortSummary:
      'Evalúa cumplimiento Ley N.° 8968 con score de 0 a 100 según políticas, consentimientos y bajas ARCO.',
    whatItDoes:
      'Audita LegalPolicy (mínimo 4 políticas activas), UserConsent, cuentas activas/anonimizadas en User y solicitudes ARCO en DataDeletionRequest para emitir un puntaje de cumplimiento y generar alertas si hay solicitudes pendientes.',
    inputs: [
      { name: 'Sin parámetros manuales', required: false, description: 'Audita automáticamente las tablas legales y ARCO en MySQL.' },
    ],
    expectedOutput:
      'compliance_score (0-100), compliance_healthy y desglose de políticas, consentimientos y bajas ARCO.',
    manualSteps: [
      'Asegúrate de haber iniciado sesión como Administrador o Auditor.',
      'Pulsa "Ejecutar consulta real" para calcular el puntaje Ley N.° 8968 actual.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere entradas manuales: audita en vivo políticas, consentimientos y solicitudes ARCO.',
      paramSummary: 'Calcula score Ley N.° 8968 evaluando LegalPolicy, UserConsent y DataDeletionRequest.',
    },
    demoQuery: '',
    demoContext: {},
  },
  13: {
    shortSummary:
      'Audita la cola de moderación pendiente revisando originalidad OEM, factura y coherencia logística.',
    whatItDoes:
      'Inspecciona publicaciones pendientes de aprobación en WorkshopInventory junto con OemPart: valida códigos OEM, advierte reemplazos de fábrica, verifica URLs de evidencia, cruza modalidad vs. días de entrega y detecta desviaciones de precio >40 %.',
    inputs: [
      { name: 'Sin parámetros manuales', required: false, description: 'Lee directamente las ofertas en cola pendiente de moderación.' },
    ],
    expectedOutput:
      'Evaluaciones por publicación con nivel de riesgo (alto/medio/bajo), banderas y recomendación de moderación.',
    manualSteps: [
      'Disponible exclusivamente para Administrador.',
      'Pulsa "Ejecutar consulta real" para evaluar toda la cola de inventario pendiente.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere entradas manuales: audita automáticamente la cola pendiente de aprobación.',
      paramSummary: 'Evalúa autenticidad, factura y coherencia logística sobre WorkshopInventory pendiente.',
    },
    demoQuery: '',
    demoContext: {},
  },
  14: {
    shortSummary:
      'Detecta sobreprecios (>40 %) y dumping (<-40 %) comparando ofertas contra referencia OEM y mediana.',
    whatItDoes:
      'Analiza todo el inventario activo y pendiente en WorkshopInventory, calcula la mediana por repuesto entre los distintos talleres y detecta valores atípicos tanto frente al precio oficial de fábrica como frente al mercado local.',
    inputs: [
      { name: 'Sin parámetros manuales', required: false, description: 'Analiza estadísticamente todas las ofertas registradas en MySQL.' },
    ],
    expectedOutput:
      'Conteo de ofertas analizadas, sobreprecios (>40 %), alertas de dumping (<-40 %) y mediana por repuesto.',
    manualSteps: [
      'Selecciona el agente (Administrador o Auditor).',
      'Pulsa "Ejecutar consulta real" para correr el análisis estadístico de tarifas.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere entradas manuales: calcula medianas y desviaciones estadísticas en WorkshopInventory.',
      paramSummary: 'Compara tarifas contra reference_usd y mediana entre talleres para detectar anomalías.',
    },
    demoQuery: '',
    demoContext: {},
  },
  15: {
    shortSummary:
      'Detecta ofertas en stock inmediato CR y motos con horómetro alto para oportunidades de postventa CRM.',
    whatItDoes:
      'Combina alertas de ofertas aprobadas en Costa Rica (stock > 0 o precio por debajo de referencia) con el cruce de motocicletas en UserGarage que superan 25 horas de motor contra CrmLead para recomendar kits preventivos.',
    inputs: [
      { name: 'Sin parámetros manuales', required: false, description: 'Cruza inventario aprobado, garajes con horómetro alto y CRM.' },
    ],
    expectedOutput:
      'Alertas activas de stock local CR y oportunidades preventivas de postventa (Kit 25h o Top-End 40h).',
    manualSteps: [
      'Disponible para Administrador y Taller Colaborador.',
      'Pulsa "Ejecutar consulta real" para listar alertas de inventario y oportunidades CRM.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere entradas manuales: cruza stock inmediato CR con horómetros en UserGarage y CRM.',
      paramSummary: 'Genera alertas de disponibilidad local y oportunidades preventivas por horas-motor.',
    },
    demoQuery: '',
    demoContext: {},
  },
  16: {
    shortSummary:
      'Monitorea órdenes en tránsito bajo SLA de 24h local CR vs. 72h importación para detectar atrasos.',
    whatItDoes:
      'Revisa órdenes en estado activo de envío junto con OrderTrackingEvent, mide las horas transcurridas desde el último hito y clasifica retrasos como riesgo moderado o crítico estancado.',
    inputs: [
      { name: 'Horas límite SLA (opcional)', required: false, description: 'Sobrescribe el SLA automático de 24h local CR / 72h importación.' },
    ],
    expectedOutput:
      'Cantidad de órdenes en tránsito, riesgo moderado, estado crítico estancado y detalle por orden.',
    manualSteps: [
      'Opcionalmente ingresa un número entero de horas (ej. 48) o déjalo vacío para aplicar SLA oficial.',
      'Pulsa "Ejecutar consulta real" para auditar los hitos logísticos.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Horas SLA personalizadas (opcional, vacío = 24h CR / 72h Importación)',
      textPlaceholder: 'Opcional: ej. 48 (solo números positivos)',
      paramSummary: 'Evalúa órdenes en tránsito contra SLA diferenciado 24h local / 72h importación.',
    },
    demoQuery: '',
    demoContext: { local_sla_hours: 24, import_sla_hours: 72 },
  },
  17: {
    shortSummary:
      'Sugiere repuestos complementarios según compras, lista de deseos y garaje con 12 % DTO desde 3 pedidos.',
    whatItDoes:
      'Analiza el historial real de órdenes válidas, WishlistAlert y UserGarage del comprador mediante wishlistService para recomendar piezas OEM afines de sistemas complementarios y activar un 12 % de descuento automático al acumular 3+ pedidos.',
    inputs: [
      { name: 'Consulta automática por perfil', required: false, description: 'En Comprador usa tu propia cuenta; en Admin/Auditor evalúa el comprador de referencia.' },
    ],
    expectedOutput:
      'Pedidos válidos acumulados, elegibilidad del 12 % DTO y catálogo de repuestos complementarios con ahorro.',
    manualSteps: [
      'Selecciona este agente en Capa 1.',
      'Pulsa "Ejecutar consulta real" para ver recomendaciones complementarias reales desde MySQL.',
    ],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: false,
      noInputNote: 'No requiere campos adicionales: analiza pedidos reales, lista de deseos y UserGarage en MySQL.',
      paramSummary: 'Genera recomendaciones OEM complementarias y evalúa beneficio de 12 % por 3+ pedidos.',
    },
    demoQuery: '',
    demoContext: { limit: 6 },
  },
};

export function formatModuleTitle(rawName) {
  return String(rawName || 'Módulo Operativo')
    .replace(/^Agente\s*\d+\s*[-·:]?\s*/i, '')
    .trim();
}

export function inferAgentLayer(agent) {
  if (agent?.architecture_layer) {
    return (
      ARCHITECTURE_LAYERS.find((l) => l.layer === Number(agent.architecture_layer)) ||
      ARCHITECTURE_LAYERS[0]
    );
  }
  const num = Number(agent?.agent_number || 1);
  if ([1, 2, 3, 5, 17].includes(num)) return ARCHITECTURE_LAYERS[0];
  if ([4, 6, 7, 8, 9].includes(num)) return ARCHITECTURE_LAYERS[1];
  if ([10, 11, 12].includes(num)) return ARCHITECTURE_LAYERS[2];
  return ARCHITECTURE_LAYERS[3];
}

export function getAgentUiSpec(agent) {
  const num = Number(agent?.agent_number || 1);
  const base = AGENT_SPECS_BY_NUMBER[num];
  if (base) return base;
  return {
    shortSummary: agent?.description || 'Agente especializado conectado a Sequelize ORM en MySQL.',
    whatItDoes: agent?.description || 'Consulta registros reales en MySQL mediante Sequelize ORM.',
    inputs: [{ name: 'Parámetro opcional', required: false, description: 'Texto de consulta o contexto adicional.' }],
    expectedOutput: 'Resumen ejecutivo y estructura JSON auditada.',
    manualSteps: ['Pulsa "Ejecutar consulta real" para probar el agente con datos en vivo.'],
    fields: {
      showMoto: false,
      showPart: false,
      showZone: false,
      showOfferPrecheck: false,
      showText: true,
      textLabel: 'Parámetro de consulta (opcional)',
      textPlaceholder: 'Consulta técnica APEX OEM CR...',
      paramSummary: 'Ejecuta verificación directa contra MySQL.',
    },
    demoQuery: '',
    demoContext: {},
  };
}

export function buildAgentPayload(
  agentNumber,
  {
    promptInput = '',
    selectedMotoId = '',
    selectedPartId = '',
    selectedPartCode = '',
    deliveryZone = 'gam',
    offerPriceUsd = '185',
    offerAvailability = 'inmediato_cr',
    offerDeliveryDays = '2',
  } = {}
) {
  const text = String(promptInput || '').trim();
  const motoIdNum = Number.parseInt(String(selectedMotoId || ''), 10) || undefined;
  const partIdNum = Number.parseInt(String(selectedPartId || ''), 10) || undefined;

  switch (Number(agentNumber)) {
    case 1:
      return {
        ...(text ? { query: text } : {}),
        ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}),
      };
    case 2:
      return {
        ...(partIdNum ? { oem_part_id: partIdNum } : {}),
        ...(text ? { oem_code: text } : {}),
        ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}),
      };
    case 3: {
      const refCode = text || selectedPartCode;
      return refCode ? { oem_code: refCode, mesh_node_id: refCode } : {};
    }
    case 4:
      return {
        ...(partIdNum ? { part_id: partIdNum } : {}),
        delivery_zone: deliveryZone || 'gam',
      };
    case 5:
      return {
        part_name: text || 'Kit Empaques OEM MX',
        symptom: text || '',
        ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}),
      };
    case 6:
      return {
        ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}),
        delivery_zone: deliveryZone || 'gam',
      };
    case 7: {
      const code = text || selectedPartCode || '5TA-11311-00-00';
      return {
        oem_code: code,
        availability_type: offerAvailability || 'inmediato_cr',
        delivery_days: Number(offerDeliveryDays) || 2,
        price_usd: Number(offerPriceUsd) || 185,
        evidence_url: '/uploads/evidences/factura-oem-demo.pdf',
      };
    }
    case 8:
      return {
        question: text || '¿Cómo funciona la garantía de repuestos OEM y el programa 4=1 en Costa Rica?',
      };
    case 9:
      return Number.parseInt(text, 10)
        ? { claim_id: Number.parseInt(text, 10), warranty_window_days: 30 }
        : { warranty_window_days: 30 };
    case 16: {
      const customHours = Number.parseInt(text, 10);
      return customHours > 0
        ? { stale_hours: customHours }
        : { local_sla_hours: 24, import_sla_hours: 72 };
    }
    case 17:
      return { limit: 6 };
    default:
      return {};
  }
}
