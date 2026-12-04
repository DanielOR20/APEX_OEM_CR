import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDatabase, sequelize } from '../config/database.js';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  PART_VERIFICATION_LEVELS,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import {
  MotorcycleCatalog,
  OemPart,
  User,
  Workshop,
  WorkshopInventory,
} from '../models/index.js';
import { getMotoImageUrl } from './imageManifest.js';

const BATCH_SIZE = 500;
const DEFAULT_EXCHANGE_RATE = 512.8;

const TARGET_SIX_BIKES = [
  { brand: 'Yamaha', model: 'YZ450F', year: 2024, version: 'Monster Energy Edition', engine_cc: 450, category: 'Motocross', style: 'yamaha', codeTag: 'YZ45' },
  { brand: 'Honda', model: 'CRF450R', year: 2023, version: 'Works Edition', engine_cc: 450, category: 'Motocross', style: 'honda', codeTag: 'CRF45' },
  { brand: 'KTM', model: '300 EXC TPI', year: 2024, version: 'Erzbergrodeo', engine_cc: 300, category: 'Enduro', style: 'ktm', codeTag: 'KTM30' },
  { brand: 'Kawasaki', model: 'KX250', year: 2024, version: 'Standard', engine_cc: 250, category: 'Motocross', style: 'kawasaki', codeTag: 'KX25' },
  { brand: 'Husqvarna', model: 'FE 350', year: 2024, version: 'Heritage', engine_cc: 350, category: 'Enduro', style: 'husqvarna', codeTag: 'FE35' },
  { brand: 'GasGas', model: 'EC 300', year: 2024, version: 'Standard', engine_cc: 300, category: 'Enduro', style: 'gasgas', codeTag: 'EC30' },
];

// Exactamente 80 piezas técnicas de sellado, O-rings (Viton/NBR), retenes y empaques por motocicleta (480 en total)
export const SEAL_AND_ORING_TEMPLATES = [
  // Lubricación y Filtrado (10)
  ['O-ring Tapa Filtro de Aceite 24x2.5mm NBR', 'Sistema de Lubricación y Bomba de Aceite', 'Tapa lateral del filtro de aceite; sello Viton/NBR 24x2.5 mm resistente a temperatura.', 4.5, 1.0],
  ['O-ring Interno Filtro de Aceite 18x2.0mm Viton', 'Sistema de Lubricación y Bomba de Aceite', 'Asiento interno del elemento filtrante; diámetro 18x2.0 mm Viton fluorocarbono.', 4.2, 1.0],
  ['O-ring Tapón Drenaje Cárter 16x2.2mm Viton', 'Sistema de Lubricación y Bomba de Aceite', 'Tapón inferior de vaciado de aceite de motor; 16x2.2 mm anti-fuga térmica.', 3.9, 1.0],
  ['O-ring Mirilla Nivel de Aceite Cárter 21x2.4mm', 'Sistema de Lubricación y Bomba de Aceite', 'Ventanilla de inspección de nivel de aceite en tapa derecha; goma NBR 70 Shore.', 4.8, 1.0],
  ['O-ring Colador Primario de Aceite 28x2.5mm', 'Sistema de Lubricación y Bomba de Aceite', 'Tamiz de succión inferior del cárter; sello 28x2.5 mm alta presión.', 4.6, 1.0],
  ['O-ring Tubo de Presión Bomba de Aceite 10x1.8mm', 'Sistema de Lubricación y Bomba de Aceite', 'Ducto de lubricación entre semicárter y culata; 10x1.8 mm Viton.', 3.8, 1.0],
  ['Retén Eje Rotor Bomba de Aceite 12x22x5mm', 'Sistema de Lubricación y Bomba de Aceite', 'Retén radial doble labio 12x22x5 mm del eje impulsor de bomba de aceite.', 8.5, 1.05],
  ['O-ring Tapa Llenado de Aceite 19x3.0mm', 'Sistema de Lubricación y Bomba de Aceite', 'Tapón roscado de llenado superior de aceite; junta tórica 19x3.0 mm NBR.', 3.7, 1.0],
  ['Arandela Selladora Cobre Drenaje Aceite 12x18x1.5mm', 'Sistema de Lubricación y Bomba de Aceite', 'Arandela aplastable de cobre recocido 12x18x1.5 mm para tapón de cárter.', 3.2, 1.0],
  ['Empaque Tapa Carter Bomba de Aceite OEM', 'Sistema de Lubricación y Bomba de Aceite', 'Junta troquelada sin asbesto con cordón de silicona para tapa de aceite.', 11.4, 1.08],

  // Refrigeración y Bomba de Agua (10)
  ['O-ring Carcasa Bomba de Agua 38x2.0mm EPDM/Viton', 'Sistema de Refrigeración y Radiadores', 'Tapa exterior del impulsor de bomba de agua; 38x2.0 mm resistente a refrigerante.', 5.4, 1.0],
  ['Retén Mecánico Bomba de Agua 12x26x7mm Cerámico', 'Sistema de Refrigeración y Radiadores', 'Sello mecánico primario del eje de bomba de agua evitando paso a aceite.', 18.5, 1.1],
  ['Retén Aceite Trasero Bomba de Agua 12x24x6mm Viton', 'Sistema de Refrigeración y Radiadores', 'Retén interior lado cárter para eje de bomba de agua 12x24x6 mm.', 9.6, 1.05],
  ['O-ring Termostato Culata 32x2.5mm Viton', 'Sistema de Refrigeración y Radiadores', 'Alojamiento del termostato en salida de culata; junta 32x2.5 mm.', 4.9, 1.0],
  ['O-ring Racor Culata Salida Refrigerante 14x2.0mm', 'Sistema de Refrigeración y Radiadores', 'Conector de aluminio en culata hacia manguera de radiador superior.', 4.1, 1.0],
  ['O-ring Sensor Temperatura Refrigerante 11x1.9mm', 'Sistema de Refrigeración y Radiadores', 'Base roscada del sensor ECT en culata; sello térmico Viton 11x1.9 mm.', 4.3, 1.0],
  ['Empaque Base Cuerpo Bomba de Agua OEM', 'Sistema de Refrigeración y Radiadores', 'Junta plana OEM entre cubierta derecha y cuerpo de bomba de agua.', 7.8, 1.0],
  ['Sello Tapón de Purga Bomba de Agua 6x10x1.0mm', 'Sistema de Refrigeración y Radiadores', 'Arandela selladora de cobre para tornillo de purga de aire en bomba.', 3.1, 1.0],
  ['Junta Tóricos Acople Radiador Derecho 17x2.2mm', 'Sistema de Refrigeración y Radiadores', 'Acople transversal de retorno entre radiador izquierdo y derecho.', 4.4, 1.0],
  ['Sello Goma Tapa Radiador Alta Presión 1.8 Bar', 'Sistema de Refrigeración y Radiadores', 'Válvula selladora inferior en goma fluorada para tapa de radiador.', 6.2, 1.0],

  // Escape y Pipa (8)
  ['O-ring Pipa/Bufanda de Escape 44x3.0mm Viton Alta Temp', 'Sistema de Escape y Silenciador', 'Acople de bufanda/colector con brida de cilindro; 44x3.0 mm Viton 250°C.', 7.9, 1.0],
  ['O-ring Secundario Brida Escape 42x3.0mm Viton', 'Sistema de Escape y Silenciador', 'Segundo anillo de estanqueidad en boca de cilindro 44/42x3.0 mm Viton verde.', 7.5, 1.0],
  ['Empaque Unión Colector a Silenciador Grafito 38x43mm', 'Sistema de Escape y Silenciador', 'Buje sellador de malla acero-grafito entre colector medio y silenciador.', 14.2, 1.05],
  ['Empaque Base Brida Escape en Culata Anillo Cobre', 'Sistema de Escape y Silenciador', 'Junta aplastable metálica de asiento entre salida de culata y colector.', 8.4, 1.0],
  ['Sello Goma Soporte Trasero Silenciador Antivibración', 'Sistema de Escape y Silenciador', 'Grommet aislador térmico para abrazadera de montaje en subchasis.', 5.8, 1.0],
  ['O-ring Tapa Trasera Silenciador Remachable 76x2.5mm', 'Sistema de Escape y Silenciador', 'Junta perimetral de copa trasera para mantenimiento de fibra acústica.', 6.9, 1.0],
  ['Sello Válvula de Escape Lateral Eje 10x18x5mm Viton', 'Sistema de Escape y Silenciador', 'Retén de eje actuador de válvula de potencia lateral resistente a gases.', 9.4, 1.05],
  ['O-ring Cubierta Válvula Escape Lateral 46x2.0mm', 'Sistema de Escape y Silenciador', 'Tapa izquierda/derecha de mecanismo gobernador de válvula de escape.', 5.2, 1.0],

  // Admisión, Carburación / Inyección (10)
  ['O-ring Tornillo Mezcla Carburador/Cuerpo Aceleración 3.5x1.2mm Viton', 'Admisión, Inyección y Caja de Aire', 'Aguja reguladora de mezcla baja; 3.5x1.2 mm Viton resistente a etanol.', 4.4, 1.0],
  ['O-ring Superior Inyector de Combustible 7.5x3.5mm Viton', 'Admisión, Inyección y Caja de Aire', 'Riel superior del inyector OEM; goma Viton azul/negra 7.5x3.5 mm.', 6.8, 1.0],
  ['O-ring Inferior Inyector en Tobera 9.2x2.6mm Viton', 'Admisión, Inyección y Caja de Aire', 'Asiento de inyector contra conducto de admisión evitando entrada de aire falso.', 6.9, 1.0],
  ['O-ring Bomba Combustible a Tanque 54x3.5mm FKM', 'Admisión, Inyección y Caja de Aire', 'Brida inferior de módulo de bomba dentro del tanque de gasolina; FKM Viton.', 12.6, 1.05],
  ['O-ring Conector Rápido Línea Combustible 6.0x1.8mm Viton', 'Admisión, Inyección y Caja de Aire', 'Acople macho de desconexión rápida bajo tanque; paquete sellador doble.', 5.5, 1.0],
  ['O-ring Regulador Presión Combustible 14x1.8mm', 'Admisión, Inyección y Caja de Aire', 'Carcasa interna del regulador 3.5 bar en base de bomba de gasolina.', 5.9, 1.0],
  ['O-ring Tapa Cuba / Sensor TPS Mariposa 22x1.5mm', 'Admisión, Inyección y Caja de Aire', 'Sello antipolvo y antihumedad entre eje de mariposa y sensor TPS.', 5.1, 1.0],
  ['O-ring Bota de Admisión a Cilindro 48x2.5mm Viton', 'Admisión, Inyección y Caja de Aire', 'Unión entre tobera de goma y boca de admisión o láminas reed.', 6.4, 1.0],
  ['Empaque Caja Láminas Reed / Conducto Admisión', 'Admisión, Inyección y Caja de Aire', 'Junta dual delantera y trasera para bloque de láminas o cuerpo de admisión.', 8.9, 1.0],
  ['Sello Goma Tapa Filtro Aire Caja Estanca 185x3.0mm', 'Admisión, Inyección y Caja de Aire', 'Cordón sellador perimetral de tapa lateral de caja de aire contra polvo.', 9.5, 1.0],

  // Motor, Cigüeñal, Culata y Empaques (14)
  ['Retén Cigüeñal Lado Volante/Estator 25x37x6mm PTFE/Viton', 'Cigüeñal, Biela y Balanceador', 'Retén principal izquierdo de cigüeñal resistente a presión alterna de cárter.', 14.8, 1.08],
  ['Retén Cigüeñal Lado Embrague/Primario 30x42x7mm Viton', 'Cigüeñal, Biela y Balanceador', 'Retén principal derecho de cigüeñal doble labio con resorte inoxidable.', 15.9, 1.08],
  ['Retén Eje Balanceador Motor 15x25x5mm NBR', 'Cigüeñal, Biela y Balanceador', 'Sello de aceite en extremo de eje contrabalanceador interno.', 8.7, 1.0],
  ['Sello Vástago de Válvula Admisión Viton 4.5mm (Set x2)', 'Culata, Válvulas y Distribución', 'Retenes de guía de válvula de admisión Viton alta temperatura con resorte.', 12.4, 1.05],
  ['Sello Vástago de Válvula Escape Viton 4.5mm Alta Temp (Set x2)', 'Culata, Válvulas y Distribución', 'Retenes reforzados para guías de escape sometidas a carga térmica extrema.', 13.2, 1.05],
  ['Empaque Tapa de Válvulas / Balancines Silicona OEM', 'Culata, Válvulas y Distribución', 'Junta moldeada perimetral de tapa superior de culata + sellos de bujía.', 24.5, 1.1],
  ['O-ring Tensor Automático Cadena Distribución 20x2.0mm', 'Culata, Válvulas y Distribución', 'Brida de apoyo del tensor lateral contra bloque de cilindro.', 4.5, 1.0],
  ['O-ring Pistón/Punta Descompresor Árbol Levas 8x1.5mm', 'Culata, Válvulas y Distribución', 'Anillo de retención hidráulica o sellado de tapa lateral de inspección.', 4.1, 1.0],
  ['Empaque Metálico MLS Culata Multicapa OEM', 'Motor, Cilindro y Pistón', 'Junta multicapa de acero inoxidable revestida con elastómero FKM.', 36.8, 1.12],
  ['Empaque Base de Cilindro 0.50mm Aluminio/Composición', 'Motor, Cilindro y Pistón', 'Junta base para calibración de altura de compresión y squish.', 14.9, 1.05],
  ['O-ring Exterior Camisa / Tapa Superior Cilindro 96x2.2mm', 'Motor, Cilindro y Pistón', 'Sello Viton de culata/cilindro para paso de refrigerante en cámara.', 9.8, 1.0],
  ['O-ring Interno Culata Cámara Combustión 78x2.0mm Viton', 'Motor, Cilindro y Pistón', 'Junta tórica interna de cámara de combustión resistente a detonación.', 10.6, 1.0],
  ['Kit Completo Empaques Top-End Motor OEM', 'Motor, Cilindro y Pistón', 'Juego superior completo: culata, base, escape, tensor y retenes de válvula.', 58.0, 1.15],
  ['Kit Completo Empaques Full Engine (Cárter + Top End)', 'Motor, Cilindro y Pistón', 'Juego integral de juntas, empaques de tapas y sellos de motor completo.', 118.0, 1.2],

  // Transmisión, Embrague y Ejes (10)
  ['Retén Eje Piñón de Salida (Countershaft) 28x40x7mm', 'Embrague, Caja y Transmisión', 'Retén de eje secundario de transmisión; kit incluye O-ring interno y buje.', 13.5, 1.06],
  ['O-ring Buje Eje Piñón de Salida 22x2.0mm Viton', 'Embrague, Caja y Transmisión', 'O-ring interior alojado detrás del collarín del piñón de ataque.', 4.6, 1.0],
  ['Retén Eje Pedal de Cambios 12x22x6mm Doble Labio', 'Embrague, Caja y Transmisión', 'Retén inferior izquierdo del selector de marchas resistente al barro.', 8.9, 1.0],
  ['Retén Eje Arranque / Crankcase Kick-Starter 18x28x6mm', 'Embrague, Caja y Transmisión', 'Sello radial para tapa de embrague en paso del eje selector o patada.', 9.2, 1.0],
  ['Retén Varilla Empujadora Embrague 8x16x5mm Viton', 'Embrague, Caja y Transmisión', 'Retén de entrada izquierda para varilla de accionamiento de embrague.', 7.8, 1.0],
  ['O-ring Pistón Esclavo Bomba Embrague Hidráulico 24x2.5mm EPDM', 'Embrague, Caja y Transmisión', 'Sello EPDM compatible con fluido DOT 4 / mineral en receptor de embrague.', 8.4, 1.0],
  ['Empaque Tapa Exterior de Embrague OEM', 'Embrague, Caja y Transmisión', 'Junta perimetral de tapa pequeña desmontable de embrague.', 12.2, 1.05],
  ['Empaque Tapa Primaria Derecha de Embrague OEM', 'Embrague, Caja y Transmisión', 'Junta completa de cubierta lateral derecha de motor y cárter.', 17.6, 1.08],
  ['Empaque Central Separación Semicárteres OEM', 'Embrague, Caja y Transmisión', 'Junta central del bloque de cárter principal izquierdo-derecho.', 19.8, 1.08],
  ['O-ring Tapa Inspección Volante / Tiempo 34x2.5mm', 'Sistema Eléctrico, Encendido y Manillar', 'Tapón roscado superior e izquierdo de puesta a punto de cigüeñal.', 4.7, 1.0],

  // Suspensión Delantera 48mm y Trasera (10)
  ['Retén Horquilla Delantera 48x58x9.5mm Baja Fricción (Par)', 'Suspensión Delantera y Tijas', 'Retenes principales SKF/NOK 48 mm de aceite para barras invertidas.', 34.5, 1.1],
  ['Guardapolvo Horquilla Delantera 48mm Triple Labio (Par)', 'Suspensión Delantera y Tijas', 'Rascadores exteriores 48 mm antipolvo y barro para suspensión delantera.', 28.0, 1.08],
  ['O-ring Tapa Superior Barra Horquilla 45x2.0mm NBR', 'Suspensión Delantera y Tijas', 'Sello superior del tapón anodizado de precarga de cartucho.', 5.4, 1.0],
  ['O-ring Regulador Compresión / Rebote Cartucho 12x1.5mm', 'Suspensión Delantera y Tijas', 'Sello interno de aguja clicker en cartucho cerrado o cámara aire.', 4.8, 1.0],
  ['O-ring Pistón Interno Cartucho Horquilla 20x2.5mm Viton', 'Suspensión Delantera y Tijas', 'Anillo de estanqueidad del pistón de válvula intermedia de cartucho.', 6.2, 1.0],
  ['Retén Cabezal Amortiguador Trasero Monoshock 16x26x7mm', 'Suspensión Trasera, Amortiguador y Basculante', 'Kit sello principal del vástago 16 mm del shock trasero KYB/Showa/WP.', 22.8, 1.1],
  ['O-ring Vejiga / Pistón Reservorio Nitrógeno Shock 44x3.2mm', 'Suspensión Trasera, Amortiguador y Basculante', 'Sello del depósito piggyback para separación aceite-nitrógeno.', 6.9, 1.0],
  ['Retén Bieleta y Basculante Agujas 22x29x4mm (Set x4)', 'Suspensión Trasera, Amortiguador y Basculante', 'Sellos laterales antipolvo para rodamientos de agujas de bieleta.', 16.4, 1.05],
  ['O-ring Tornillo Purga Nitrógeno Amortiguador 5x1.5mm', 'Suspensión Trasera, Amortiguador y Basculante', 'Micro O-ring de goma nitrilo para válvula de carga del reservorio.', 3.9, 1.0],
  ['Sello Guardapolvo Rótula Inferior Heim Joint Amortiguador', 'Suspensión Trasera, Amortiguador y Basculante', 'Anillos laterales Viton que protegen la rótula inferior en basculante.', 9.8, 1.0],

  // Frenos, Ruedas y Eléctrico (8)
  ['O-ring / Sello Pistón Pinza de Freno Delantera 27mm EPDM (Par)', 'Sistema de Frenos (Delantero y Trasero)', 'Retenes cuadrado-cónicos y guardapolvos para pistones de mordaza delantera.', 19.5, 1.05],
  ['O-ring / Sello Pistón Pinza de Freno Trasera 25mm EPDM', 'Sistema de Frenos (Delantero y Trasero)', 'Juego de anillo retención hidráulica DOT 4 y fuelle pinza trasera.', 17.9, 1.05],
  ['Arandela Selladora Latiguillo Freno Banjo M10 Cobre (Set x4)', 'Sistema de Frenos (Delantero y Trasero)', 'Arandelas crush M10x14x1.0 mm para acople banjo de bomba y cáliper.', 4.8, 1.0],
  ['Kit Sellos Copa Bomba Freno Delantera/Trasera 11mm', 'Sistema de Frenos (Delantero y Trasero)', 'Embolo con sellos EPDM primarios y secundarios para cilindro maestro.', 21.5, 1.05],
  ['Retén Maza Rueda Delantera Lado Disco/Espaciador 26x37x7mm', 'Ruedas, Bujes y Neumáticos', 'Sellos de buje delantero evitando ingreso de agua y arena al rodamiento.', 11.4, 1.02],
  ['Retén Maza Rueda Trasera Izquierdo/Derecho 32x47x7mm', 'Ruedas, Bujes y Neumáticos', 'Retenes de labio reforzado para espaciadores de eje rueda trasera.', 12.8, 1.02],
  ['Empaque Tapa Magneto / Estator Encendido OEM', 'Sistema Eléctrico, Encendido y Manillar', 'Junta perimetral de cubierta izquierda de estator y captador CKP.', 14.5, 1.05],
  ['O-ring Motor de Arranque Eléctrico Bendix 24x3.0mm Viton', 'Sistema Eléctrico, Encendido y Manillar', 'Sello de cuello del motor de arranque evitando filtración hacia cárter.', 5.6, 1.0],
];

function formatSealOemCode(bikeSpec, index) {
  const n2 = String(index + 1).padStart(2, '0');
  switch (bikeSpec.style) {
    case 'yamaha':
      return `93210-S${n2}01-00`;
    case 'honda':
      return `913${n2}-MKE-801`;
    case 'ktm':
      return `0770${n2}0800`;
    case 'kawasaki':
      return `92055-S0${n2}`;
    case 'husqvarna':
      return `250077${n2}00`;
    case 'gasgas':
      return `A46077${n2}00`;
    default:
      return `${bikeSpec.codeTag}-SEAL-${n2}`;
  }
}

async function ensureWorkshopsAndTargetBikes() {
  let motoAsap = await Workshop.findOne({ where: { legal_id: '3-101-845920' } });
  let enduroEscazu = await Workshop.findOne({ where: { legal_id: '3-101-772419' } });

  if (!motoAsap) {
    const hash = await bcrypt.hash('Taller1234!', 10);
    const [wsUser] = await User.findOrCreate({
      where: { email: 'taller@motoasap.cr' },
      defaults: {
        full_name: 'Encargado MotoASAP Performance CR',
        email: 'taller@motoasap.cr',
        phone: '+506 2272-4500',
        password_hash: hash,
        role: USER_ROLES.COLABORADOR,
        status: USER_STATUSES.ACTIVO,
      },
    });
    [motoAsap] = await Workshop.findOrCreate({
      where: { legal_id: '3-101-845920' },
      defaults: {
        user_id: wsUser.id,
        business_name: 'MotoASAP Performance CR',
        legal_id: '3-101-845920',
        province: 'San José',
        canton: 'Curridabat',
        address: '200 metros este de Plaza del Sol, Curridabat, San José',
        authorized_brands: ['KTM', 'Husqvarna', 'GasGas', 'Yamaha'],
        hacienda_verified: true,
        approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
        rating: 4.9,
      },
    });
  }

  if (!enduroEscazu) {
    const hash = await bcrypt.hash('Taller1234!', 10);
    const [wsUser2] = await User.findOrCreate({
      where: { email: 'ventas@endurocr.cr' },
      defaults: {
        full_name: 'Gerencia Enduro & MX Parts Escazú',
        email: 'ventas@endurocr.cr',
        phone: '+506 2289-7100',
        password_hash: hash,
        role: USER_ROLES.COLABORADOR,
        status: USER_STATUSES.ACTIVO,
      },
    });
    [enduroEscazu] = await Workshop.findOrCreate({
      where: { legal_id: '3-101-772419' },
      defaults: {
        user_id: wsUser2.id,
        business_name: 'Enduro & MX Parts Escazú',
        legal_id: '3-101-772419',
        province: 'San José',
        canton: 'Escazú',
        address: 'Contiguo a Multiplaza Escazú, Guachipelín, San José',
        authorized_brands: ['Honda', 'Kawasaki', 'Suzuki', 'Yamaha'],
        hacienda_verified: true,
        approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
        rating: 4.7,
      },
    });
  }

  const bikes = [];
  for (const spec of TARGET_SIX_BIKES) {
    let bike = await MotorcycleCatalog.findOne({
      where: { brand: spec.brand, model: spec.model },
    });
    if (!bike) {
      [bike] = await MotorcycleCatalog.findOrCreate({
        where: { brand: spec.brand, model: spec.model, year: spec.year },
        defaults: {
          ...spec,
          image_url: getMotoImageUrl(spec.brand, spec.model),
        },
      });
    }
    bikes.push({ spec, record: bike });
  }

  return { motoAsap, enduroEscazu, bikes };
}

export async function seedSealAndOringCatalog({ sync = false, verbose = true } = {}) {
  await connectDatabase({ sync });

  const { motoAsap, enduroEscazu, bikes } = await ensureWorkshopsAndTargetBikes();
  const existingParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code'],
    raw: true,
  });
  const existingKeySet = new Set(
    existingParts.map((p) => `${p.motorcycle_id}::${String(p.oem_code).toLowerCase()}`)
  );

  const partRows = [];
  const targetCodes = [];

  for (const { spec, record } of bikes) {
    SEAL_AND_ORING_TEMPLATES.forEach(([partName, sysName, techDesc, baseUsd, mult], idx) => {
      const oemCode = formatSealOemCode(spec, idx);
      const key = `${record.id}::${oemCode.toLowerCase()}`;
      targetCodes.push({ motorcycle_id: record.id, oem_code: oemCode });

      if (existingKeySet.has(key)) return;
      existingKeySet.add(key);

      const priceUsd = Math.round(baseUsd * mult * 100) / 100;
      partRows.push({
        motorcycle_id: record.id,
        model_3d_id: null,
        mesh_node_id: null,
        system_name: sysName,
        oem_code: oemCode,
        superseded_by_code: null,
        name: `${partName} (${spec.brand} ${spec.model})`,
        description: `${techDesc} Compatible directo con ${spec.brand} ${spec.model} (${spec.year}).`,
        verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
        reference_usd: priceUsd,
        image_url: '/images/parts/oring-seal.svg',
      });
    });
  }

  for (let i = 0; i < partRows.length; i += BATCH_SIZE) {
    await OemPart.bulkCreate(partRows.slice(i, i + BATCH_SIZE), { ignoreDuplicates: true });
  }

  // Asegura stock en talleres aprobados para las piezas de sellado recién insertadas o existentes
  const sealDbParts = await OemPart.findAll({
    where: { image_url: '/images/parts/oring-seal.svg' },
    attributes: ['id', 'motorcycle_id', 'oem_code', 'reference_usd'],
    raw: true,
  });

  const existingOffers = await WorkshopInventory.findAll({
    attributes: ['workshop_id', 'oem_part_id'],
    raw: true,
  });
  const existingOfferSet = new Set(
    existingOffers.map((o) => `${o.workshop_id}::${o.oem_part_id}`)
  );

  const bikeBrandMap = new Map(bikes.map((b) => [Number(b.record.id), b.spec.brand]));
  const offersToInsert = [];

  for (const part of sealDbParts) {
    const brand = bikeBrandMap.get(Number(part.motorcycle_id)) || 'Yamaha';
    const primaryWs = ['KTM', 'Husqvarna', 'GasGas'].includes(brand) ? motoAsap : enduroEscazu;
    const secondaryWs = primaryWs.id === motoAsap.id ? enduroEscazu : motoAsap;
    const refUsd = Number(part.reference_usd || 6.5);

    const k1 = `${primaryWs.id}::${part.id}`;
    if (!existingOfferSet.has(k1)) {
      existingOfferSet.add(k1);
      const localUsd = Math.round(refUsd * 1.03 * 100) / 100;
      offersToInsert.push({
        workshop_id: primaryWs.id,
        oem_part_id: part.id,
        price_usd: localUsd,
        price_crc: Math.round(localUsd * DEFAULT_EXCHANGE_RATE * 100) / 100,
        stock_qty: 12 + (Number(part.id) % 15),
        availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
        delivery_days: 1,
        warranty_days: 90,
        evidence_url: `/uploads/evidences/seal-${String(part.oem_code).toLowerCase()}.pdf`,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        moderation_notes: 'Sello/O-ring OEM con medidas verificadas en inventario local.',
      });
    }

    if (Number(part.id) % 2 === 0) {
      const k2 = `${secondaryWs.id}::${part.id}`;
      if (!existingOfferSet.has(k2)) {
        existingOfferSet.add(k2);
        const altUsd = Math.round(refUsd * 1.06 * 100) / 100;
        offersToInsert.push({
          workshop_id: secondaryWs.id,
          oem_part_id: part.id,
          price_usd: altUsd,
          price_crc: Math.round(altUsd * DEFAULT_EXCHANGE_RATE * 100) / 100,
          stock_qty: 8,
          availability_type: AVAILABILITY_TYPES.IMPORTACION,
          delivery_days: 6,
          warranty_days: 90,
          evidence_url: `/uploads/evidences/seal-alt-${String(part.oem_code).toLowerCase()}.pdf`,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
          moderation_notes: 'Repuesto OEM de sellado técnico disponible bajo importación.',
        });
      }
    }
  }

  for (let i = 0; i < offersToInsert.length; i += BATCH_SIZE) {
    await WorkshopInventory.bulkCreate(offersToInsert.slice(i, i + BATCH_SIZE), {
      ignoreDuplicates: true,
    });
  }

  const totalSealsInDb = sealDbParts.length;
  if (verbose) {
    console.log(
      `[SealSeeder] ${partRows.length} piezas nuevas de sellado/O-ring insertadas (${totalSealsInDb} sellos totales en DB, ${offersToInsert.length} ofertas de taller creadas).`
    );
  }

  return {
    insertedParts: partRows.length,
    totalSealsInDb,
    insertedOffers: offersToInsert.length,
    perBikeTemplates: SEAL_AND_ORING_TEMPLATES.length,
    bikesCount: bikes.length,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  seedSealAndOringCatalog({ sync: false, verbose: true })
    .then(async (summary) => {
      console.log('[SealSeeder] Resumen:', JSON.stringify(summary, null, 2));
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[SealSeeder] Error:', error);
      try {
        await sequelize.close();
      } catch {
        // Ignorar
      }
      process.exit(1);
    });
}
