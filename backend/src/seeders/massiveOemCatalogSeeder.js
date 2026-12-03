import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Op } from 'sequelize';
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
import bcrypt from 'bcryptjs';
import { getMotoImageUrl, getPartImageUrl } from './imageManifest.js';

const BATCH_SIZE = 500;
const DEFAULT_EXCHANGE_RATE = 512.8;

const TARGET_MOTORCYCLES = [
  {
    key: 'yamaha_yz450f',
    brand: 'Yamaha',
    model: 'YZ450F',
    year: 2024,
    version: 'Monster Energy Edition',
    engine_cc: 450,
    category: 'Motocross',
    codeStyle: 'yamaha',
    modelPrefix: 'BHR',
    seriesSeed: 1,
    isTwoStroke: false,
  },
  {
    key: 'honda_crf450r',
    brand: 'Honda',
    model: 'CRF450R',
    year: 2023,
    version: 'Works Edition',
    engine_cc: 450,
    category: 'Motocross',
    codeStyle: 'honda',
    modelPrefix: 'MKE',
    seriesSeed: 2,
    isTwoStroke: false,
  },
  {
    key: 'ktm_300_exc_tpi',
    brand: 'KTM',
    model: '300 EXC TPI',
    year: 2024,
    version: 'Erzbergrodeo',
    engine_cc: 300,
    category: 'Enduro',
    codeStyle: 'ktm',
    modelPrefix: '554',
    seriesSeed: 3,
    isTwoStroke: true,
  },
  {
    key: 'kawasaki_kx250',
    brand: 'Kawasaki',
    model: 'KX250',
    year: 2024,
    version: 'Standard',
    engine_cc: 250,
    category: 'Motocross',
    codeStyle: 'kawasaki',
    modelPrefix: '07',
    seriesSeed: 4,
    isTwoStroke: false,
  },
  {
    key: 'husqvarna_fe350',
    brand: 'Husqvarna',
    model: 'FE 350',
    year: 2024,
    version: 'Heritage',
    engine_cc: 350,
    category: 'Enduro',
    codeStyle: 'husqvarna',
    modelPrefix: '250',
    seriesSeed: 5,
    isTwoStroke: false,
  },
  {
    key: 'gasgas_ec300',
    brand: 'GasGas',
    model: 'EC 300',
    year: 2024,
    version: 'Standard',
    engine_cc: 300,
    category: 'Enduro',
    codeStyle: 'gasgas',
    modelPrefix: 'A46',
    seriesSeed: 6,
    isTwoStroke: true,
  },
  {
    key: 'yamaha_yz250f',
    brand: 'Yamaha',
    model: 'YZ250F',
    year: 2023,
    version: 'Monster Energy Edition',
    engine_cc: 250,
    category: 'Motocross',
    codeStyle: 'yamaha',
    modelPrefix: '1SL',
    seriesSeed: 7,
    isTwoStroke: false,
  },
];

// 14 sistemas mecánicos completos: 38 piezas en los primeros 2 y 37 en los siguientes 12 = 520 piezas/moto
export const MECHANICAL_SYSTEMS_CATALOG = [
  {
    systemName: 'Motor, Cilindro y Pistón',
    groupNum: '11',
    items: [
      ['Pistón Forjado Medida Estándar (A)', 178.0, 0.34],
      ['Pistón Forjado Sobremedida (B)', 182.0, 0.34],
      ['Pistón Forjado Alta Compresión (C)', 195.0, 0.35],
      ['Juego Completo de Anillos de Pistón', 46.0, 0.04],
      ['Anillo Superior de Compresión Nitruro', 26.0, 0.02],
      ['Anillo Rascador de Aceite / Segundo Aro', 24.0, 0.02],
      ['Pasador (Bulón) de Pistón Recubierto DLC', 34.0, 0.09],
      ['Seguro Circlip de Pasador (Par)', 6.5, 0.01],
      ['Cilindro Completo Tratamiento Nikasil', 480.0, 2.35],
      ['Camisa Revestimiento Técnico Cilindro', 210.0, 1.15],
      ['Empaque de Base de Cilindro 0.4 mm', 11.5, 0.03],
      ['Empaque de Base de Cilindro 0.5 mm', 12.0, 0.03],
      ['Empaque de Base de Cilindro 0.75 mm', 12.5, 0.03],
      ['Empaque de Culata Multicapa Acero (MLS)', 38.0, 0.06],
      ['Juego Completo de Empaques Top-End', 74.0, 0.18],
      ['Juego Completo de Empaques Motor Bottom-End', 89.0, 0.28],
      ['Espárrago Largo de Cilindro M10', 14.0, 0.12],
      ['Espárrago Corto de Base Cilindro M8', 11.0, 0.08],
      ['Tuerca Bridada de Culata M10x1.25', 8.5, 0.03],
      ['Arandela Endurecida Tuerca Culata', 6.0, 0.01],
      ['Perno Guía (Dowel Pin) Cilindro 10x14 mm', 6.5, 0.02],
      ['O-Ring Interno Cámara Refrigerante', 9.0, 0.01],
      ['O-Ring Externo Culata Viton Alta Temp', 11.5, 0.01],
      ['Cárter Central Izquierdo Aluminio Fundido', 445.0, 3.8],
      ['Cárter Central Derecho Aluminio Fundido', 435.0, 3.65],
      ['Tapa Lateral Izquierda Encendido / Volante', 165.0, 0.85],
      ['Empaque Tapa Lateral Encendido', 16.0, 0.04],
      ['Respiradero Cárter con Válvula Unidireccional', 22.0, 0.06],
      ['Manguera Respiradero Cárter Silicona', 14.5, 0.08],
      ['Sensor Temperatura Refrigerante en Culata', 42.0, 0.05],
      ['Soporte Superior Motor Aluminio Anodizado', 48.0, 0.24],
      ['Soporte Inferior Motor Chasis Derecho', 36.0, 0.19],
      ['Tornillo Pasante Anclaje Motor M10x110', 15.0, 0.14],
      ['Tapa Trasera Inspección Pistón / Válvula', 29.0, 0.11],
      ['Perno Hexagonal Brida Cárter M6x40 mm', 6.0, 0.02],
      ['Perno Hexagonal Brida Cárter M6x55 mm', 6.5, 0.03],
      ['Bujía Roscado Culata Casquillo Reparación', 18.0, 0.04],
      ['Sello Tóricos Galería Principal Bloque', 8.0, 0.01],
    ],
  },
  {
    systemName: 'Culata, Válvulas y Distribución',
    groupNum: '12',
    items: [
      ['Culata Completa Ensamblada de Fábrica', 475.0, 3.2],
      ['Tapa de Válvulas / Balancines Aleación Mg', 138.0, 0.55],
      ['Empaque Tapa de Válvulas Siliconado', 29.0, 0.06],
      ['Válvula de Admisión Titanio Alta Resistencia', 94.0, 0.04],
      ['Válvula de Escape Titanio / Nitrurada', 102.0, 0.04],
      ['Resorte Exterior de Válvula Progresivo', 24.0, 0.05],
      ['Resorte Interior de Válvula Competición', 19.0, 0.03],
      ['Retén de Aceite Guía de Válvula (Kit x4)', 22.0, 0.02],
      ['Platillo Retenedor Superior en Titanio', 32.0, 0.02],
      ['Cuñas (Chavetas) Cónicas de Válvula (Par)', 9.5, 0.01],
      ['Asiento Inferior de Resorte Endurecido', 11.0, 0.02],
      ['Botador / Taqué Mecánico de Precisión', 34.0, 0.03],
      ['Kit Pastillas de Reglaje (Shims 7.48/9.48mm)', 45.0, 0.15],
      ['Guía de Válvula de Admisión Bronce/Acero', 28.0, 0.04],
      ['Guía de Válvula de Escape Sinterizada', 29.0, 0.04],
      ['Árbol de Levas de Admisión / Control Escape', 265.0, 0.68],
      ['Árbol de Levas de Escape con Descompresor', 278.0, 0.72],
      ['Piñón Superior de Árbol de Levas', 54.0, 0.16],
      ['Mecanismo Descompresor Automático', 68.0, 0.09],
      ['Resorte Retorno Descompresor Centrífugo', 10.5, 0.01],
      ['Cadena de Distribución Silenciosa 114L', 84.0, 0.32],
      ['Tensor Automático de Cadena Distribución', 76.0, 0.22],
      ['Empaque Base Tensor de Distribución', 7.5, 0.01],
      ['Patín / Guía Fija Cadena Distribución', 39.0, 0.14],
      ['Patín Tensor Móvil Cadena Distribución', 44.0, 0.16],
      ['Perno Pivote Guía de Distribución', 12.0, 0.04],
      ['Rodamiento Bolas Árbol de Levas Derecho', 31.0, 0.08],
      ['Rodamiento Bolas Árbol de Levas Izquierdo', 31.0, 0.08],
      ['Puente / Bancada Sujeción Árbol de Levas', 86.0, 0.34],
      ['Perno Fijación Bancada Culata M6x32', 7.0, 0.02],
      ['Balancín Seguidor DLC Baja Fricción', 92.0, 0.08],
      ['Eje Pivote de Balancines Cromado', 28.0, 0.07],
      ['Arandela Sellado Perno Tapa de Válvulas', 8.5, 0.01],
      ['Gobernador Centrífugo / Actuador Válvula', 64.0, 0.18],
      ['Varilla Empujadora Actuador Culata', 24.0, 0.09],
      ['Retén Superior Eje Válvula Auxiliar', 11.0, 0.02],
      ['Tapón Roscado Puesta a Punto Distribución', 13.5, 0.03],
      ['Sensor Posición Árbol de Levas / Fase', 58.0, 0.06],
    ],
  },
  {
    systemName: 'Cigüeñal, Biela y Balanceador',
    groupNum: '13',
    items: [
      ['Cigüeñal Completo Balanceado de Fábrica', 468.0, 4.15],
      ['Kit de Biela Forjada con Muñón y Jaula', 238.0, 0.65],
      ['Cojinete Principal Cigüeñal Izquierdo', 46.0, 0.24],
      ['Cojinete Principal Cigüeñal Derecho', 46.0, 0.24],
      ['Retén Cigüeñal Lado Encendido PTFE', 18.5, 0.03],
      ['Retén Cigüeñal Lado Embrague Doble Labio', 19.5, 0.03],
      ['Jaula Agujas Pie de Biela Alta Carga', 22.0, 0.04],
      ['Jaula Agujas Cabeza de Biela Plata/Acero', 34.0, 0.06],
      ['Muñón / Bulón Inferior de Cigüeñal', 49.0, 0.18],
      ['Arandela Axial de Empuje Biela (Par)', 14.0, 0.02],
      ['Eje Balanceador Contrarrotante Completo', 174.0, 0.88],
      ['Engranaje Impulsor Eje Balanceador', 62.0, 0.21],
      ['Engranaje Conducido Balanceador Amortiguado', 68.0, 0.24],
      ['Rodamiento Eje Balanceador Delantero', 26.0, 0.09],
      ['Rodamiento Eje Balanceador Trasero', 26.0, 0.09],
      ['Chaveta Media Luna Volante Magnético', 7.5, 0.01],
      ['Chaveta Recta Piñón Primario Cigüeñal', 8.0, 0.01],
      ['Piñón Primario Conductor del Cigüeñal', 72.0, 0.26],
      ['Tuerca Bloqueo Piñón Primario M18', 12.5, 0.04],
      ['Arandela Resorte Cónica Piñón Primario', 9.0, 0.02],
      ['Semieje Izquierdo de Cigüeñal Forjado', 185.0, 1.45],
      ['Semieje Derecho de Cigüeñal Forjado', 189.0, 1.5],
      ['Casquillo Espaciador Retén Primario', 16.0, 0.04],
      ['O-Ring Sellado Casquillo Primario', 6.5, 0.01],
      ['Peso Inercial Adicional Volante / Cigüeñal', 95.0, 0.48],
      ['Amortiguador Goma Engranaje Balanceador', 18.0, 0.03],
      ['Seguro Seeger Eje Balanceador 17 mm', 6.0, 0.01],
      ['Rodamiento Agujas Auxiliar Arrancador', 24.0, 0.05],
      ['Engranaje Libre (Bendix) Cigüeñal', 112.0, 0.34],
      ['Embrague Unidireccional Arranque (Sprag)', 96.0, 0.28],
      ['Plato Portador Resortes Balanceador', 34.0, 0.12],
      ['Perno Cónico Fijación Peso Inercial', 9.5, 0.02],
      ['Buje Guía Lubricación Eje Cigüeñal', 14.5, 0.03],
      ['Boquilla Inyectora Aceite Bajo Pistón', 19.0, 0.02],
      ['Tubo Alimentación Aceite Muñón Primario', 15.0, 0.03],
      ['Tuerca Volante Magnético Alta Resistencia', 13.0, 0.04],
      ['Kit Reconstrucción Completa Bancada Motor', 165.0, 0.72],
    ],
  },
  {
    systemName: 'Embrague y Transmisión',
    groupNum: '14',
    items: [
      ['Campana Exterior de Embrague Aluminio CNC', 298.0, 1.35],
      ['Cubo / Centro Interno de Embrague Forjado', 148.0, 0.62],
      ['Placa Opresora (Plato de Presión) Embrague', 88.0, 0.42],
      ['Kit Completo Discos de Fricción Embrague', 114.0, 0.48],
      ['Kit Completo Discos Separadores Acero', 69.0, 0.56],
      ['Juego 6 Resortes Reforzados de Embrague', 26.0, 0.14],
      ['Resorte Diafragma (Belleville) Embrague DDS', 58.0, 0.18],
      ['Tapa Exterior de Embrague Aluminio', 118.0, 0.52],
      ['Empaque Tapa Exterior de Embrague', 14.0, 0.03],
      ['Tapa Interior Completa Bomba y Embrague', 195.0, 0.94],
      ['Varilla Empujadora Hidráulica / Mecánica', 29.0, 0.11],
      ['Rodamiento Empuje Plato Opresor', 24.0, 0.04],
      ['Cilindro Esclavo Hidráulico Completo', 154.0, 0.28],
      ['Kit Sellos Pistón Cilindro Esclavo', 28.0, 0.03],
      ['Bomba Hidráulica Maestra Embrague en Manillar', 215.0, 0.36],
      ['Eje Primario (Entrada) Caja de Cambios', 142.0, 0.64],
      ['Eje Secundario (Salida) Caja de Cambios', 156.0, 0.78],
      ['Engranaje Conducido 1ra Velocidad', 78.0, 0.29],
      ['Engranaje Deslizante 2da Velocidad', 74.0, 0.27],
      ['Engranaje Doble 3ra / 4ta Velocidad', 92.0, 0.33],
      ['Engranaje Conducido 5ta Velocidad', 76.0, 0.26],
      ['Engranaje Relación Larga 6ta Velocidad', 82.0, 0.28],
      ['Tambor Selector de Cambios Aluminio/Acero', 148.0, 0.46],
      ['Horquilla Selectora Izquierda Cambios', 58.0, 0.17],
      ['Horquilla Selectora Central Cambios', 58.0, 0.17],
      ['Horquilla Selectora Derecha Cambios', 58.0, 0.17],
      ['Eje Guía de Horquillas Selector', 24.0, 0.13],
      ['Eje Pedal Selector de Cambios Completo', 64.0, 0.29],
      ['Palanca Cambios Aluminio Forjado Punta Abatible', 49.0, 0.19],
      ['Piñón de Salida (Ataque) 13 Dientes', 31.0, 0.24],
      ['Piñón de Salida (Ataque) 14 Dientes', 32.0, 0.26],
      ['Seguro / Tuerca Bloqueo Piñón de Ataque', 9.5, 0.02],
      ['Retén Eje Secundario Salida Cadena', 14.5, 0.03],
      ['Buje Distanciador Eje Salida Cadena', 16.5, 0.05],
      ['Corona Trasera Bimetálica 50 Dientes', 79.0, 0.68],
      ['Cadena de Transmisión X-Ring 520x118L', 124.0, 1.85],
      ['Sensor Posición de Marcha (Gear Position)', 52.0, 0.06],
    ],
  },
  {
    systemName: 'Admisión e Inyección',
    groupNum: '15',
    items: [
      ['Cuerpo de Aceleración 44 mm Completo EFI', 385.0, 0.92],
      ['Inyector de Combustible Alta Atomización', 148.0, 0.09],
      ['Sensor de Posición de Mariposa (TPS)', 139.0, 0.06],
      ['Sensor Presión Absoluta Múltiple (MAP)', 78.0, 0.04],
      ['Sensor Temperatura Aire Admisión (IAT)', 44.0, 0.03],
      ['Actuador Control Ralentí Electrónico (ISC)', 86.0, 0.11],
      ['Bomba de Combustible Sumergible Completa', 245.0, 0.62],
      ['Filtro Micro-Malla Bomba de Combustible', 28.0, 0.04],
      ['Regulador Presión Combustible 3.5 Bar', 64.0, 0.08],
      ['Línea Combustible Alta Presión Conector Rápido', 49.0, 0.12],
      ['Kit O-Rings Riel e Inyector Viton', 14.0, 0.01],
      ['Tobera de Admisión Goma / Goma-Aluminio', 54.0, 0.22],
      ['Abrazadera Inoxidable Tobera Cuerpo Mariposa', 12.0, 0.04],
      ['Caja de Filtro de Aire Completa Moldeada', 112.0, 0.78],
      ['Elemento Filtro de Aire Espuma Doble Etapa', 29.0, 0.14],
      ['Jaula Plástica Soporte Filtro de Aire', 24.0, 0.12],
      ['Tornillo Sujeción Rápida Filtro de Aire', 11.5, 0.04],
      ['Sellador / Junta Goma Base Caja Filtro', 15.0, 0.05],
      ['Conjunto Válvula de Láminas (Reed Valve)', 168.0, 0.34],
      ['Juego Láminas de Carbono Admisión (Par)', 58.0, 0.03],
      ['Perno Control Aire Ralentí Anodizado', 18.0, 0.02],
      ['Polea Doble Cable Cuerpo Acelerador', 32.0, 0.07],
      ['Resorte Retorno Mariposa Acelerador', 9.5, 0.02],
      ['Sello Eje Mariposa Admisión', 11.0, 0.01],
      ['Tapa Protectora Polvo Sensor TPS', 14.0, 0.03],
      ['Conducto / Resonador Entrada Aire', 39.0, 0.26],
      ['Ducto Arranque Frío / Válvula Enriquecedora', 34.0, 0.06],
      ['Kit Juntas Revisión Cuerpo Aceleración', 36.0, 0.04],
      ['Filtro En Línea Conector Rápido Gasolina', 22.0, 0.03],
      ['Sonda Temperatura Bloque Compensación Mezcla', 41.0, 0.05],
      ['Sensor Presión Cárter Transferencia (CCP)', 84.0, 0.06],
      ['Sello Base Tanque Módulo Bomba Gasolina', 19.5, 0.05],
      ['Abrazadera Retén Inyector Secundario', 13.0, 0.02],
      ['Manguera Vacío Referencia Sensor MAP', 10.5, 0.03],
      ['Rejilla Parallamas / Difusor Admisión', 21.0, 0.07],
      ['Cubierta Lateral Entrada Aire Caja Filtro', 38.0, 0.24],
      ['Kit O-Rings Conexión Rápida Tanque', 16.0, 0.02],
    ],
  },
  {
    systemName: 'Sistema de Lubricación y Bomba de Aceite',
    groupNum: '16',
    items: [
      ['Bomba de Aceite Completa Rotor Trocoide', 118.0, 0.29],
      ['Rotor Interior y Exterior Bomba Aceite', 48.0, 0.14],
      ['Eje Impulsor Bomba de Aceite Acero', 26.0, 0.08],
      ['Engranaje Plástico/Acero Bomba de Aceite', 24.0, 0.07],
      ['Filtro de Aceite Cartucho OEM Papel/Sintético', 14.5, 0.07],
      ['Tapa de Filtro de Aceite Mecanizada', 39.0, 0.11],
      ['Resorte Presión Tapa Filtro de Aceite', 7.5, 0.02],
      ['O-Ring Sellado Tapa Filtro de Aceite', 6.5, 0.01],
      ['Malla Coladora Gruesa Cárter Inferior', 18.0, 0.05],
      ['Válvula Alivio Presión Aceite con Bola', 29.0, 0.06],
      ['Resorte Calibrado Válvula Alivio Aceite', 8.5, 0.01],
      ['Tapón Magnético Drenaje Aceite M12', 16.0, 0.05],
      ['Arandela Cobre Drenaje Aceite (Pack x5)', 7.5, 0.02],
      ['Mirilla Nivel Aceite Vidrio / Ventana', 19.0, 0.03],
      ['Varilla Medidora Nivel Aceite Roscada', 15.0, 0.04],
      ['Tapón Llenado Aceite Aluminio con O-Ring', 17.5, 0.04],
      ['Línea Externa Lubricación Culata Trenzado', 56.0, 0.16],
      ['Perno Hueco (Banjo) Línea Lubricación Culata', 12.0, 0.03],
      ['Bomba Aceite Autolube Electrónica 2T', 184.0, 0.24],
      ['Manguera Transparente Mezcla Bomba 2T', 14.0, 0.05],
      ['Depósito Aceite Lubricación Separado 2T', 78.0, 0.38],
      ['Sensor Nivel Mínimo Depósito Aceite', 42.0, 0.05],
      ['Sello Eje Bomba de Aceite Viton', 11.5, 0.02],
      ['Carcasa Interior Bomba Presión Lubricación', 46.0, 0.18],
      ['Perno Fijación Cuerpo Bomba Aceite M6', 6.0, 0.02],
      ['Pin Guía Arrastre Rotor Bomba Aceite', 6.5, 0.01],
      ['Válvula Check Retención Galería Aceite', 24.0, 0.04],
      ['Empaque Divisor Cárter Aceite Transmisión', 14.0, 0.03],
      ['Buje Suministro Lubricación Caja Cambios', 18.5, 0.05],
      ['Tapón Galería Inspección Presión Aceite', 11.0, 0.03],
      ['Retén Separador Aceite Motor / Transmisión', 16.5, 0.03],
      ['Respiradero Caja Cambios Tubo Superior', 13.0, 0.04],
      ['Boquilla Rociadora Lubricación Embrague', 17.0, 0.03],
      ['O-Ring Unión Tubo Lubricación Cigüeñal', 6.5, 0.01],
      ['Filtro Tamiz Línea Autolube Inline', 19.0, 0.03],
      ['Junta Tóricos Tapa Bomba Scavenge', 8.0, 0.01],
      ['Kit Completo Retenes Bomba Lubricación', 32.0, 0.04],
    ],
  },
  {
    systemName: 'Sistema de Refrigeración',
    groupNum: '17',
    items: [
      ['Radiador de Aluminio Lado Izquierdo', 238.0, 0.96],
      ['Radiador de Aluminio Lado Derecho', 246.0, 1.02],
      ['Tapa de Radiador Alta Presión 1.8 Bar', 26.0, 0.08],
      ['Kit Completo Mangueras Silicona Radiador', 78.0, 0.58],
      ['Manguera Superior Entrada Radiador', 24.0, 0.16],
      ['Manguera Inferior Salida Bomba Agua', 24.0, 0.16],
      ['Manguera Puente Compensación Entre Radiadores', 18.0, 0.11],
      ['Manguera Purga y Rebosadero Tanque', 12.0, 0.07],
      ['Impulsor (Propela) Bomba de Agua Aluminio', 42.0, 0.13],
      ['Eje de Bomba de Agua Acero Endurecido', 49.0, 0.17],
      ['Tapa Carcasa Bomba de Agua Fundición', 58.0, 0.24],
      ['Empaque Tapa Bomba de Agua', 9.5, 0.02],
      ['Sello Mecánico Cerámico Bomba de Agua', 36.0, 0.05],
      ['Retén Aceite Trasero Eje Bomba Agua', 13.5, 0.02],
      ['Rodamiento Bolas Eje Bomba de Agua', 18.0, 0.04],
      ['Termostato Bypass Apertura 70°C', 48.0, 0.11],
      ['Carcasa Alojamiento de Termostato', 44.0, 0.18],
      ['Electroventilador Automático Radiador SPAL', 132.0, 0.52],
      ['Soporte Montaje Electroventilador en Radiador', 28.0, 0.14],
      ['Termoswitch Bulbo Activación Ventilador', 38.0, 0.05],
      ['Kit Bujes Goma Antivibración Radiador', 16.0, 0.08],
      ['Abrazadera Acero Inox Manguera (Set x8)', 19.0, 0.12],
      ['Rejilla Protectora Frontal de Radiador (Par)', 34.0, 0.28],
      ['Vaso de Expansión / Recuperación Refrigerante', 32.0, 0.21],
      ['Tapa Goma Vaso de Expansión', 9.0, 0.03],
      ['Perno Purgado Aire Sistema Refrigerante', 8.5, 0.02],
      ['Conector "Y" Aluminio Circuito Refrigeración', 26.0, 0.09],
      ['Engranaje Conducido Bomba de Agua', 29.0, 0.09],
      ['O-Ring Tapa Bomba de Agua Viton', 8.0, 0.01],
      ['Kit Completo Reconstrucción Bomba de Agua', 79.0, 0.34],
      ['Perno Montaje Radiador con Espaciador (x4)', 12.0, 0.06],
      ['Deflector Aire Trasero Radiador', 21.0, 0.15],
      ['Abrazadera Fijación Línea Rebosadero', 7.5, 0.02],
      ['Sensor Alerta Sobretemperatura Tablero', 34.0, 0.04],
      ['Arandela Sellado Tapón Drenaje Refrigerante', 6.5, 0.01],
      ['Tubo Rígido Entrada Bloque Refrigerante', 31.0, 0.12],
      ['O-Ring Tubo Entrada Bloque Cilindro', 7.0, 0.01],
    ],
  },
  {
    systemName: 'Sistema de Escape',
    groupNum: '18',
    items: [
      ['Cabezal / Pipa de Escape Acero/Titanio', 345.0, 1.45],
      ['Silenciador / Mofle Aluminio Ovalado OEM', 395.0, 1.95],
      ['Tubo Intermedio Unión Escape con Cabezal', 138.0, 0.64],
      ['Cartucho Fibra Cerámica Silenciador OEM', 34.0, 0.35],
      ['Malla Perforada Interna de Silenciador', 42.0, 0.29],
      ['Tapa Trasera Spark Arrestor Silenciador', 64.0, 0.26],
      ['Kit Resortes Giratorios Escape (x4)', 18.0, 0.12],
      ['Empaque / Anillo Cobre Unión Escape-Culata', 12.5, 0.03],
      ['Juego O-Rings Boca Escape Cilindro (Par)', 14.0, 0.02],
      ['Brida Flotante Fijación Escape en Cilindro', 38.0, 0.21],
      ['Abrazadera Acero Unión Cabezal-Silenciador', 24.0, 0.09],
      ['Manguito Silicona Unión Pipa y Silenciador', 19.5, 0.08],
      ['Protector Térmico Fibra Carbono/Aluminio', 68.0, 0.22],
      ['Juego Remaches Acero Inox Silenciador (x12)', 11.5, 0.05],
      ['Buje Goma Antivibración Soporte Silenciador', 14.5, 0.06],
      ['Espaciador Aluminio Soporte Silenciador', 9.0, 0.03],
      ['Empaque Unión Grafito Diámetro 38/42 mm', 16.0, 0.04],
      ['Sonda Lambda (Sensor O2) Rosca M12/M18', 89.0, 0.11],
      ['Tapón Diagnóstico Gases Colector Escape', 14.0, 0.03],
      ['Boquilla Salida Removible DB-Killer End', 46.0, 0.18],
      ['Cámara Resonadora Expansión Primaria', 165.0, 0.62],
      ['Tornillo Montaje Silenciador M8x25 (Par)', 8.5, 0.04],
      ['Tuerca Autoblocante Brida Escape M8', 7.5, 0.02],
      ['Soporte Soldado Chasis Suspensión Pipa', 24.0, 0.12],
      ['Cinta Aislante Térmica Colector Escape', 28.0, 0.25],
      ['Empaque Tapa Trasera Silenciador', 9.5, 0.02],
      ['Gancho Reforzado Soporte Resorte Escape', 10.5, 0.03],
      ['Rejilla Apagachispas Acero Forestal', 38.0, 0.09],
      ['Perno Allen Fijación Punta Escape (x4)', 8.0, 0.02],
      ['Protector Anticalor Plástico Tapa Lateral', 18.0, 0.08],
      ['Arandela Goma Amortiguadora Silenciador', 8.5, 0.02],
      ['Buje Latón Soporte Flotante Cabezal', 15.0, 0.05],
      ['Aro Retención Grafito Colector Primario', 17.0, 0.04],
      ['Abrazadera Banda Completa Mofle Trasero', 32.0, 0.16],
      ['Espárrago Salida Escape en Culata M8', 11.0, 0.05],
      ['Pletina Fijación Protector Calor Colector', 14.0, 0.06],
      ['Kit Completo Montaje Escape y Sellos', 52.0, 0.28],
    ],
  },
  {
    systemName: 'Suspensión Delantera',
    groupNum: '19',
    items: [
      ['Barra Interna Cromada Horquilla 48/49 mm', 268.0, 1.85],
      ['Botella Externa Anodizada Horquilla Delantera', 285.0, 1.92],
      ['Kit Sellos Retenes Horquilla SKF / NOK (Par)', 48.0, 0.16],
      ['Kit Guardapolvos Horquilla 48/49 mm (Par)', 34.0, 0.12],
      ['Buje de Fricción Interno Horquilla Recubierto', 24.0, 0.08],
      ['Buje de Fricción Externo Guía Botella', 26.0, 0.09],
      ['Juego Resortes Calibrados Horquilla 4.6 N/mm', 138.0, 2.65],
      ['Cartucho Hidráulico Cerrado Completo Lado Izq.', 365.0, 1.45],
      ['Tapón Superior Horquilla con Clicker Compresión', 78.0, 0.22],
      ['Válvula Inferior Ajuste Rebote Base Cartucho', 84.0, 0.24],
      ['Purgadores Rápidos Aire Horquilla M4x0.7', 22.0, 0.03],
      ['Tija (Yugo) Superior Aluminio Forjado CNC', 215.0, 0.94],
      ['Tija (Yugo) Inferior con Espiga de Dirección', 268.0, 1.38],
      ['Kit Rodamientos Cónicos Pipa Dirección', 58.0, 0.34],
      ['Tuerca Superior Ajuste Pipa Dirección', 19.0, 0.06],
      ['Sello Guardapolvo Inferior Dirección', 12.0, 0.03],
      ['Juego Abrazaderas (Risers) Manillar 28.6 mm', 64.0, 0.32],
      ['Silentblocks Amortiguación Goma Tija Superior', 28.0, 0.11],
      ['Anillo Retención Seguro Clip Retén Horquilla', 8.5, 0.02],
      ['Arandela Apoyo Retén Horquilla 48 mm', 9.0, 0.02],
      ['Válvula Presurización Cartucho Neumático/Aire', 34.0, 0.04],
      ['Guía Plástica Resorte Interior Horquilla', 19.5, 0.09],
      ['Perno Allen Brida Tija M8x35 (Pack x4)', 14.0, 0.09],
      ['Eje Compresión Aguja Clicker Superior', 29.0, 0.04],
      ['Puntera Inferior (Lug) Izquierda Eje Rueda', 148.0, 0.72],
      ['Puntera Inferior (Lug) Derecha Soporte Pinza', 154.0, 0.76],
      ['O-Ring Tapón Superior Cartucho Horquilla', 8.0, 0.01],
      ['Vástago Acero Rectificado Cartucho 12 mm', 89.0, 0.38],
      ['Juego Laminillas (Shims) Valving Base Fork', 38.0, 0.06],
      ['Top-Out Spring Resorte Extensión Interna', 24.0, 0.14],
      ['Separador Pre-Carga Aluminio Resorte Horquilla', 16.5, 0.07],
      ['Banda Deslizante Tefflon Pistón Cartucho', 19.0, 0.02],
      ['Sello Blader / Pistón Flotante Horquilla', 29.0, 0.04],
      ['Perno Inferior Bloqueo Eje Delantero (Pack)', 13.5, 0.06],
      ['Tapa Inferior Aluminio Paso Ajuste Rebote', 22.0, 0.05],
      ['Bumper Goma Tope Fondo Horquilla (Par)', 21.0, 0.09],
      ['Kit Servicio Completo Barras y Cartuchos', 112.0, 0.44],
    ],
  },
  {
    systemName: 'Suspensión Trasera y Basculante',
    groupNum: '20',
    items: [
      ['Amortiguador Trasero Completo Gas / Aceite', 478.0, 3.85],
      ['Resorte Amortiguador Trasero 54 N/mm', 142.0, 2.25],
      ['Tuerca y Contratuerca Precarga Resorte', 32.0, 0.14],
      ['Kit Completo Reconstrucción Bieletas Trasero', 96.0, 0.54],
      ['Brazo / Balancín Aluminio Suspensión Trasera', 158.0, 0.68],
      ['Tirante (Dogbone) Bieleta Amortiguador', 78.0, 0.32],
      ['Kit Rodamientos Agujas Eje de Basculante', 74.0, 0.42],
      ['Eje Principal Basculante Acero Tratado', 68.0, 0.64],
      ['Tuerca Autoblocante Eje Basculante M16', 14.0, 0.06],
      ['Basculante Completo Aleación Aluminio', 460.0, 4.4],
      ['Guía Trasera Cadena Compuesto UHMW', 46.0, 0.28],
      ['Deslizador Superior e Inferior Basculante', 38.0, 0.24],
      ['Patineta Rodillo Tensor Superior Cadena', 19.5, 0.09],
      ['Buje Retén Rodamiento Superior Amortiguador', 28.0, 0.08],
      ['Rodamiento Esférico (Heim Joint) Inferior Shock', 36.0, 0.11],
      ['Vejiga (Bladder) Depósito Gas Nitrógeno', 34.0, 0.07],
      ['Kit Sellos Cabeza (Seal Head) Amortiguador', 44.0, 0.09],
      ['Top-Out Bumper Poliuretano Vástago Shock', 22.0, 0.06],
      ['Vástago Cromado Duro 16/18 mm Amortiguador', 98.0, 0.44],
      ['Clicker Ajuste Alta y Baja Velocidad Compresión', 74.0, 0.16],
      ['Perno Montaje Superior Amortiguador M10', 14.5, 0.08],
      ['Perno Montaje Inferior Amortiguador M10', 14.5, 0.08],
      ['Válvula Carga Gas Nitrógeno Schrader', 16.0, 0.03],
      ['Tapón Aluminio Depósito Piggyback Shock', 39.0, 0.11],
      ['Casquillos Espaciadores Bieleta (Pack x6)', 34.0, 0.18],
      ['Retenes Labio Doble Pivote Basculante (x4)', 18.0, 0.04],
      ['Protector Goma Barro Amortiguador (Mud Flap)', 24.0, 0.16],
      ['Aleta Tiburón Protector Corona Basculante', 39.0, 0.21],
      ['Banda Teflón Pistón Amortiguador Trasero', 19.0, 0.02],
      ['Perno Fijación Guía Cadena Basculante M6', 8.5, 0.03],
      ['Placa Interior Aluminio Guía de Cadena', 29.0, 0.12],
      ['Eje Pasante Bieleta Inferior Endurecido', 26.0, 0.16],
      ['Pistón Flotante Separador Gas-Aceite', 38.0, 0.09],
      ['Juego Laminillas Valving Amortiguador', 42.0, 0.06],
      ['O-Ring Cuerpo Depósito Compensador Shock', 9.0, 0.01],
      ['Tope Goma Final Carrera Amortiguador', 24.0, 0.08],
      ['Buje Aluminio Soporte Guía de Cadena', 12.0, 0.03],
    ],
  },
  {
    systemName: 'Sistema de Frenos Delantero y Trasero',
    groupNum: '21',
    items: [
      ['Disco Freno Delantero Floreado 260/270 mm', 138.0, 0.78],
      ['Disco Freno Trasero Acero Templado 240 mm', 112.0, 0.64],
      ['Juego Pastillas Freno Delantero Sinterizadas', 48.0, 0.21],
      ['Juego Pastillas Freno Trasero Sinterizadas', 44.0, 0.19],
      ['Cáliper (Mordaza) Freno Delantero Completo', 285.0, 0.74],
      ['Cáliper (Mordaza) Freno Trasero Completo', 245.0, 0.62],
      ['Bomba Maestra Freno Delantero Manillar', 198.0, 0.39],
      ['Bomba Maestra Freno Trasero Integrada', 154.0, 0.34],
      ['Kit Reparación Pistón Bomba Freno Delantero', 34.0, 0.05],
      ['Kit Reparación Pistón Bomba Freno Trasero', 32.0, 0.05],
      ['Kit Pistones y Sellos Cáliper Delantero', 54.0, 0.14],
      ['Kit Pistones y Sellos Cáliper Trasero', 49.0, 0.12],
      ['Latiguillo Freno Delantero Acero Trenzado', 68.0, 0.22],
      ['Latiguillo Freno Trasero Acero Trenzado', 58.0, 0.19],
      ['Palanca (Leva) Freno Delantero Forjada', 34.0, 0.11],
      ['Pedal de Freno Trasero Aluminio Forjado', 78.0, 0.36],
      ['Punta Dentada Reemplazable Pedal de Freno', 26.0, 0.06],
      ['Resorte Retorno Pedal de Freno Trasero', 9.5, 0.03],
      ['Soporte Portacáliper Flotante Trasero', 84.0, 0.38],
      ['Pasador Guía Fijación Pastillas (Par)', 14.0, 0.04],
      ['Tornillo Purgador Líquido DOT4 con Capuchón', 9.0, 0.02],
      ['Perno Banjo Doble Fijación Latiguillo', 11.5, 0.03],
      ['Arandelas Sellado Cobre Latiguillo (Pack x6)', 7.5, 0.02],
      ['Tapa Depósito Líquido Freno Delantero', 22.0, 0.06],
      ['Diafragma Goma Tapa Depósito Delantero', 11.0, 0.02],
      ['Tapa Depósito Líquido Freno Trasero', 19.5, 0.05],
      ['Diafragma Goma Depósito Trasero', 10.0, 0.02],
      ['Pernos Fijación Disco Delantero M6 (Set x6)', 16.0, 0.07],
      ['Pernos Fijación Disco Trasero M6 (Set x6)', 16.0, 0.07],
      ['Fuelle Protector Goma Pasador Cáliper (x2)', 11.5, 0.02],
      ['Chapa Antivibración Pastillas de Freno', 12.0, 0.02],
      ['Protector Plástico Disco Freno Trasero (Aleta)', 38.0, 0.24],
      ['Cubre Disco Delantero Integral Rally/Enduro', 44.0, 0.29],
      ['Guía Latiguillo Delantero en Horquilla', 15.0, 0.05],
      ['Cable Seguridad (Brake Snake) Pedal Trasero', 16.5, 0.05],
      ['Pin Eje Horquilla Actuador Bomba Trasera', 12.0, 0.03],
      ['Sello Guardapolvo Pistón Cáliper 27 mm', 14.0, 0.02],
    ],
  },
  {
    systemName: 'Ruedas, Bujes, Radios y Neumáticos',
    groupNum: '22',
    items: [
      ['Aro (Llanta) Delantero Excel/DID 21x1.60', 225.0, 1.85],
      ['Aro (Llanta) Trasero 18/19x2.15 Aluminio 7050', 245.0, 2.25],
      ['Maza / Buje Delantero Aluminio Mecanizado', 265.0, 1.15],
      ['Maza / Buje Trasero Aluminio Alta Carga', 295.0, 1.48],
      ['Juego 36 Radios y Niples Rueda Delantera 21"', 74.0, 0.72],
      ['Juego 36 Radios y Niples Rueda Trasera 18/19"', 78.0, 0.78],
      ['Kit Rodamientos y Retenes Rueda Delantera', 36.0, 0.18],
      ['Kit Rodamientos y Retenes Rueda Trasera', 42.0, 0.24],
      ['Eje Rueda Delantero Acero Hueco Tratado', 64.0, 0.54],
      ['Eje Rueda Trasero Acero Cromoly M22/M25', 74.0, 0.68],
      ['Tuerca Eje Delantero Aluminio Anodizado', 18.0, 0.05],
      ['Tuerca Eje Trasero Autoblocante Alta Carga', 21.0, 0.07],
      ['Espaciador Derecho Rueda Delantera Lip-Lock', 16.5, 0.06],
      ['Espaciador Izquierdo Rueda Delantera', 16.5, 0.06],
      ['Espaciadores Bimetálicos Rueda Trasera (Par)', 28.0, 0.11],
      ['Buje Separador Interno Entre Rodamientos', 22.0, 0.12],
      ['Juego Tensores de Cadena Traseros CNC (Par)', 46.0, 0.19],
      ['Perno Ajuste Tensor Cadena con Tuerca (Par)', 14.0, 0.07],
      ['Prensa Talón (Rim Lock) Delantero 1.60"', 19.0, 0.11],
      ['Prensa Talón (Rim Lock) Trasero 2.15"', 21.0, 0.13],
      ['Cámara Heavy Duty 4 mm 80/100-21 Delantera', 28.0, 0.95],
      ['Cámara Heavy Duty 4 mm 110/90-18/19 Trasera', 32.0, 1.25],
      ['Banda Protectora Caucho Niples Aro 21"', 7.5, 0.08],
      ['Banda Protectora Caucho Niples Aro 18/19"', 8.0, 0.09],
      ['Juego Tornillos Corona Trasera Torx M8 (x6)', 19.0, 0.12],
      ['Mousse Espuma Antipinchazos Delantero 21"', 145.0, 1.4],
      ['Mousse Espuma Antipinchazos Trasero 18/19"', 158.0, 1.8],
      ['Seguro Seeger Retención Rodamiento Buje', 7.5, 0.02],
      ['Guía Iman Sensor Velocímetro en Disco', 12.0, 0.01],
      ['Tirador Rápido Aluminio Eje Delantero', 29.0, 0.09],
      ['Válvula Tuerca y Capuchón Metal Cámara (x2)', 7.0, 0.02],
      ['Radio Individual Acero Inoxidable 21" (x4)', 14.0, 0.08],
      ['Radio Individual Reforzado Rueda Trasera (x4)', 15.0, 0.09],
      ['Niple Aluminio/Latón M4 (Pack x10)', 12.5, 0.04],
      ['Rueda Completa Delantera Armada de Fábrica', 465.0, 4.35],
      ['Neumático Compuesto Intermedio 80/100-21', 98.0, 3.6],
      ['Neumático Compuesto Enduro/MX 110/90-19/18', 118.0, 4.8],
    ],
  },
  {
    systemName: 'Chasis, Subchasis, Plásticos y Asiento',
    groupNum: '23',
    items: [
      ['Subchasis Trasero Completo Aluminio / Poliamida', 348.0, 1.95],
      ['Guardabarros Delantero Moldeado OEM', 48.0, 0.48],
      ['Guardabarros Trasero Integral OEM', 56.0, 0.62],
      ['Tapa Radiador (Shroud) Lado Izquierdo', 54.0, 0.36],
      ['Tapa Radiador (Shroud) Lado Derecho', 54.0, 0.36],
      ['Tapa Lateral Portanúmero Lado Izquierdo', 46.0, 0.31],
      ['Tapa Lateral Portanúmero Lado Derecho', 46.0, 0.31],
      ['Portanúmeros Frontal / Careta Faro Delantero', 42.0, 0.28],
      ['Juego Cubrehorquillas Inferiores (Par)', 39.0, 0.29],
      ['Asiento Completo Base Plástica y Espuma', 195.0, 1.65],
      ['Funda Asiento Antideslizante Estriada OEM', 58.0, 0.34],
      ['Espuma Moldeada de Asiento Densidad Estándar', 68.0, 0.62],
      ['Tanque de Combustible Polietileno Alta Densidad', 365.0, 2.45],
      ['Tapa Roscada Tanque Gasolina con Venteo', 29.0, 0.14],
      ['Manguera Válvula Unidireccional Tapa Tanque', 12.0, 0.04],
      ['Estribera (Posapié) Ancha Acero Inox Izquierda', 74.0, 0.38],
      ['Estribera (Posapié) Ancha Acero Inox Derecha', 74.0, 0.38],
      ['Resorte Retorno Estribera Alta Tensión (Par)', 14.0, 0.06],
      ['Pasador y Chaveta Eje de Estriberas (Par)', 12.0, 0.07],
      ['Cubre Cárter (Skid Plate) Compuesto/Aluminio', 94.0, 0.85],
      ['Kit Completo Plásticos Carrocería OEM', 248.0, 3.1],
      ['Pata Lateral (Parador) Aluminio Forjado Enduro', 86.0, 0.44],
      ['Resorte Doble Retención Pata Lateral', 14.5, 0.07],
      ['Cinta Goma Soportes Tanque de Gasolina', 16.0, 0.09],
      ['Pernos Rápidos Tapa Filtro / Asiento Dzus', 14.0, 0.04],
      ['Guía Plástica Cableado Frontal en Careta', 12.0, 0.04],
      ['Protector Lateral Chasis Botas Piloto (Par)', 34.0, 0.26],
      ['Tornillo Anclaje Subchasis M8 Aluminio/Acero', 16.0, 0.09],
      ['Soporte Aluminio Guardabarros Trasero Interno', 38.0, 0.24],
      ['Gomas Tope Asiento Base Chasis (Pack x4)', 11.0, 0.05],
      ['Caballete Central / Placa Montaje Cubre Cárter', 26.0, 0.18],
      ['Kit Tornillería General Plásticos (Set x36)', 38.0, 0.35],
      ['Asa / Agarradera Trasera Rescate Enduro', 36.0, 0.22],
      ['Deflector Salpicaduras Bajo Asiento', 24.0, 0.18],
      ['Goma Apoyo Tanque Sobre Tubo Central Chasis', 14.0, 0.08],
      ['Soporte Farol Delantero Bandas Elastómero', 18.0, 0.09],
      ['Calcomanía / Gráficos Laterales de Fábrica', 68.0, 0.22],
    ],
  },
  {
    systemName: 'Sistema Eléctrico, Encendido y Controles',
    groupNum: '24',
    items: [
      ['Unidad de Control Electrónico (ECU / CDI)', 445.0, 0.42],
      ['Estator Magneto Generador de Encendido', 238.0, 0.78],
      ['Rotor / Volante Magnético Balanceado', 198.0, 0.96],
      ['Bobina de Alta Tensión de Encendido', 86.0, 0.22],
      ['Capuchón Resistivo Supresor de Bujía', 28.0, 0.05],
      ['Bujía Punta de Iridio Láser OEM', 24.0, 0.05],
      ['Regulador / Rectificador de Voltaje 12V', 124.0, 0.28],
      ['Motor de Arranque Eléctrico Completo', 278.0, 1.18],
      ['Relé (Solenoide) de Arranque con Fusible 20A', 46.0, 0.14],
      ['Batería Litio-Ion LiFePO4 12V Ligera OEM', 158.0, 0.65],
      ['Arnés / Ramal Eléctrico Principal Motor EFI', 184.0, 0.85],
      ['Sensor Posición Cigüeñal (CKP / Pickup)', 58.0, 0.07],
      ['Sensor Inclinación / Caída (Bank Angle)', 64.0, 0.06],
      ['Interruptor Selector Mapas / Control Tracción', 89.0, 0.14],
      ['Botón Paro Motor (Kill Switch) Estanco', 32.0, 0.06],
      ['Botón Arranque Eléctrico Manillar Derecho', 36.0, 0.07],
      ['Velocímetro Digital / Horómetro Multifunción', 175.0, 0.24],
      ['Sensor Velocidad Rueda Delantera Cableado', 44.0, 0.09],
      ['Faro Delantero LED Alta Luminosidad Enduro', 135.0, 0.38],
      ['Piloto Trasero LED Bajo Guardabarros', 42.0, 0.12],
      ['Manillar Aluminio Cónico 28.6 mm Sin Barra', 112.0, 0.74],
      ['Pad Protector Central Manillar Espuma CNC', 24.0, 0.09],
      ['Juego Puños Lock-On / Goma Dual Compound', 28.0, 0.13],
      ['Caña / Tubo de Acelerador con Levas', 32.0, 0.09],
      ['Carcasa Aluminio Mecanismo Acelerador', 54.0, 0.16],
      ['Cable de Acelerador Abrir/Cerrar Doble', 38.0, 0.21],
      ['Cable de Embrague Reforzado Baja Fricción', 32.0, 0.19],
      ['Portamaneta e Interruptor Seguridad Embrague', 48.0, 0.15],
      ['Palanca de Embrague Forjada', 31.0, 0.11],
      ['Relé Principal Alimentación Inyección', 26.0, 0.04],
      ['Capacitor Condensador Regulador Arranque', 49.0, 0.09],
      ['Caja Portafusibles Principal Impermeable', 28.0, 0.07],
      ['Cubremanos Cerrados / Abiertos OEM (Par)', 48.0, 0.36],
      ['Interruptor Luces Altas / Claxon Enduro', 52.0, 0.11],
      ['Bocina / Claxon Compacto 12V Resistente Agua', 22.0, 0.14],
      ['Cable Tierra (Masa) Chasis a Motor', 14.0, 0.08],
      ['Kit Abrazaderas Plásticas Reutilizables Arnés', 11.0, 0.04],
    ],
  },
];

function formatAuthenticOemCode(motoSpec, systemGroupNum, itemIndex) {
  const s = motoSpec.seriesSeed;
  const g = String(systemGroupNum).padStart(2, '0');
  const idx = itemIndex + 1;
  const i2 = String(idx).padStart(2, '0');
  const i3 = String(idx).padStart(3, '0');

  switch (motoSpec.codeStyle) {
    case 'yamaha': {
      // Formato Yamaha: BHR-11631-00-00 / 1SL-XXXXX-XX-00
      return `${motoSpec.modelPrefix}-${g}6${i2}-${String(s).padStart(2, '0')}-00`;
    }
    case 'honda': {
      // Formato Honda: 13101-MKE-A00 / 12200-MKE-A70
      const catDigit = String((idx % 9) + 1);
      const mid3 = `${g}${catDigit}`;
      const suffixNum = String((idx * 3) % 99).padStart(2, '0');
      return `1${mid3}${i2}-${motoSpec.modelPrefix}-A${suffixNum}`.slice(0, 14);
    }
    case 'ktm': {
      // Formato KTM: 79036041000 / 55430007000 (11 dígitos)
      return `${motoSpec.modelPrefix}${g}0${i3}00`;
    }
    case 'kawasaki': {
      // Formato Kawasaki: 13001-0774 / 11004-0789
      const groupBlock = `${g}0${String(idx % 90 + 10).slice(0, 2)}`;
      return `${groupBlock}-${motoSpec.modelPrefix}${i2}`;
    }
    case 'husqvarna': {
      // Formato Husqvarna: 25036041000 / 26530007000 (11 dígitos)
      return `${motoSpec.modelPrefix}${g}0${i3}00`;
    }
    case 'gasgas': {
      // Formato GasGas: A46030007000 / A49036041000
      return `${motoSpec.modelPrefix}0${g}0${i3}00`;
    }
    default:
      return `OEM-${s}${g}-${i3}`;
  }
}

async function ensureWorkshopsAndMotorcycles() {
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

  const resolvedBikes = [];
  for (const spec of TARGET_MOTORCYCLES) {
    let bike = await MotorcycleCatalog.findOne({
      where: {
        brand: spec.brand,
        model: spec.model,
      },
    });

    if (!bike) {
      [bike] = await MotorcycleCatalog.findOrCreate({
        where: {
          brand: spec.brand,
          model: spec.model,
          year: spec.year,
          version: spec.version,
        },
        defaults: {
          brand: spec.brand,
          model: spec.model,
          year: spec.year,
          version: spec.version,
          engine_cc: spec.engine_cc,
          category: spec.category,
          image_url: getMotoImageUrl(spec.brand, spec.model),
        },
      });
    } else if (!bike.image_url) {
      await bike.update({ image_url: getMotoImageUrl(spec.brand, spec.model) });
    }

    resolvedBikes.push({ spec, record: bike });
  }

  return { motoAsap, enduroEscazu, resolvedBikes };
}

export async function seedMassiveOemCatalog({ sync = false, verbose = true } = {}) {
  await connectDatabase({ sync });

  const { motoAsap, enduroEscazu, resolvedBikes } = await ensureWorkshopsAndMotorcycles();

  const existingParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code'],
    raw: true,
  });
  const dbPartKeys = new Set(
    existingParts.map((p) => `${p.motorcycle_id}::${String(p.oem_code).toLowerCase()}`)
  );

  // Limpia posibles duplicados con sufijo "-1" generados en ejecuciones previas si ya existe el código base
  const duplicateSuffixIds = existingParts
    .filter((p) => {
      const code = String(p.oem_code);
      if (!/-\d+$/.test(code)) return false;
      const baseCode = code.replace(/-\d+$/, '');
      return (
        baseCode !== code &&
        dbPartKeys.has(`${p.motorcycle_id}::${baseCode.toLowerCase()}`) &&
        !['74.0', '1'].includes(baseCode)
      );
    })
    .map((p) => p.id);

  if (duplicateSuffixIds.length > 0) {
    for (let offset = 0; offset < duplicateSuffixIds.length; offset += BATCH_SIZE) {
      const idBatch = duplicateSuffixIds.slice(offset, offset + BATCH_SIZE);
      await OemPart.destroy({
        where: { id: { [Op.in]: idBatch } },
      });
    }
    duplicateSuffixIds.forEach((id) => {
      const removed = existingParts.find((p) => p.id === id);
      if (removed) {
        dbPartKeys.delete(`${removed.motorcycle_id}::${String(removed.oem_code).toLowerCase()}`);
      }
    });
  }

  const batchSeenKeys = new Set();
  const partRowsToInsert = [];

  for (const { spec, record } of resolvedBikes) {
    const priceMultiplier =
      spec.engine_cc >= 450 ? 1.06 : spec.engine_cc >= 350 ? 1.03 : 1.0;

    let itemGlobalIdx = 0;
    for (const sys of MECHANICAL_SYSTEMS_CATALOG) {
      for (let i = 0; i < sys.items.length; i += 1) {
        const [baseName, baseUsd, weightKg] = sys.items[i];
        const baseOemCode = formatAuthenticOemCode(spec, sys.groupNum, i);
        let oemCode = baseOemCode;

        // Si el código ya existe dentro del mismo lote generado, ajusta código interno sin alterar DB existente
        let internalIdx = 1;
        while (batchSeenKeys.has(`${record.id}::${oemCode.toLowerCase()}`)) {
          oemCode = `${baseOemCode}-${internalIdx}`;
          internalIdx += 1;
        }
        const compositeKey = `${record.id}::${oemCode.toLowerCase()}`;
        batchSeenKeys.add(compositeKey);
        itemGlobalIdx += 1;

        // Idempotente: si ya existe en MySQL no crea copias extra
        if (dbPartKeys.has(compositeKey)) {
          continue;
        }
        dbPartKeys.add(compositeKey);

        const adjustedPrice = Math.round(baseUsd * priceMultiplier * 100) / 100;
        const clampedPrice = Math.min(480.0, Math.max(6.0, adjustedPrice));

        partRowsToInsert.push({
          motorcycle_id: record.id,
          model_3d_id: null,
          mesh_node_id: null,
          system_name: sys.systemName,
          oem_code: oemCode,
          superseded_by_code: null,
          name: `${baseName} (${spec.brand} ${spec.model})`,
          description: `Repuesto OEM original ${spec.brand} ${spec.model} (${spec.year}) para ${sys.systemName}. Peso est.: ${weightKg.toFixed(
            2
          )} kg.`,
          verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
          reference_usd: clampedPrice,
          image_url: getPartImageUrl(sys.systemName, baseName),
        });

        itemGlobalIdx += 1;
      }
    }

    if (verbose) {
      console.log(
        `[CatalogGen] Preparadas ${itemGlobalIdx} piezas OEM estructuradas para ${spec.brand} ${spec.model} (${spec.year}).`
      );
    }
  }

  for (let offset = 0; offset < partRowsToInsert.length; offset += BATCH_SIZE) {
    const batch = partRowsToInsert.slice(offset, offset + BATCH_SIZE);
    await OemPart.bulkCreate(batch, { ignoreDuplicates: true });
  }

  // Cargar todas las piezas persistidas para asignar ofertas aprobadas en talleres
  const allDbParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code', 'reference_usd'],
    raw: true,
  });

  const existingOffers = await WorkshopInventory.findAll({
    attributes: ['workshop_id', 'oem_part_id'],
    raw: true,
  });
  const existingOfferKeys = new Set(
    existingOffers.map((row) => `${row.workshop_id}::${row.oem_part_id}`)
  );

  const bikeBrandById = new Map(
    resolvedBikes.map(({ spec, record }) => [Number(record.id), spec.brand])
  );

  const offerRowsToInsert = [];

  for (const part of allDbParts) {
    const brand = bikeBrandById.get(Number(part.motorcycle_id)) || 'Yamaha';
    const baseUsd = Number(part.reference_usd || 35.0);
    const primaryWorkshop =
      ['KTM', 'Husqvarna', 'GasGas'].includes(brand) ? motoAsap : enduroEscazu;
    const secondaryWorkshop =
      primaryWorkshop.id === motoAsap.id ? enduroEscazu : motoAsap;

    const primaryKey = `${primaryWorkshop.id}::${part.id}`;
    if (!existingOfferKeys.has(primaryKey)) {
      existingOfferKeys.add(primaryKey);
      const localPriceUsd = Math.round(baseUsd * 1.04 * 100) / 100;
      const isHeavyOrExpensive = baseUsd > 220;
      offerRowsToInsert.push({
        workshop_id: primaryWorkshop.id,
        oem_part_id: part.id,
        price_usd: localPriceUsd,
        price_crc: Math.round(localPriceUsd * DEFAULT_EXCHANGE_RATE * 100) / 100,
        stock_qty: isHeavyOrExpensive ? 2 : 5 + (Number(part.id) % 8),
        availability_type: isHeavyOrExpensive
          ? AVAILABILITY_TYPES.PEDIDO_LOCAL
          : AVAILABILITY_TYPES.INMEDIATO_CR,
        delivery_days: isHeavyOrExpensive ? 4 : 1,
        warranty_days: 90,
        evidence_url: `/uploads/evidences/oem-${String(part.oem_code).toLowerCase()}.pdf`,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        moderation_notes: 'Stock oficial verificado y aprobado para producción.',
      });
    }

    // Agrega segunda oferta comparativa (importación / distribuidor alterno) en la mitad del catálogo
    if (Number(part.id) % 2 === 0) {
      const secondaryKey = `${secondaryWorkshop.id}::${part.id}`;
      if (!existingOfferKeys.has(secondaryKey)) {
        existingOfferKeys.add(secondaryKey);
        const importPriceUsd = Math.round(baseUsd * 1.07 * 100) / 100;
        offerRowsToInsert.push({
          workshop_id: secondaryWorkshop.id,
          oem_part_id: part.id,
          price_usd: importPriceUsd,
          price_crc: Math.round(importPriceUsd * DEFAULT_EXCHANGE_RATE * 100) / 100,
          stock_qty: 3,
          availability_type: AVAILABILITY_TYPES.IMPORTACION,
          delivery_days: 8,
          warranty_days: 90,
          evidence_url: `/uploads/evidences/oem-alt-${String(part.oem_code).toLowerCase()}.pdf`,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
          moderation_notes: 'Oferta comparativa de importación OEM aprobada.',
        });
      }
    }
  }

  for (let offset = 0; offset < offerRowsToInsert.length; offset += BATCH_SIZE) {
    const batch = offerRowsToInsert.slice(offset, offset + BATCH_SIZE);
    await WorkshopInventory.bulkCreate(batch, { ignoreDuplicates: true });
  }

  // Conteo exacto por motocicleta usando Sequelize ORM
  const allMotorcycles = await MotorcycleCatalog.findAll({
    order: [
      ['brand', 'ASC'],
      ['model', 'ASC'],
    ],
    raw: true,
  });

  const perMotorcycleCounts = [];
  for (const moto of allMotorcycles) {
    const count = await OemPart.count({
      where: { motorcycle_id: moto.id },
    });
    perMotorcycleCounts.push({
      id: moto.id,
      brand: moto.brand,
      model: moto.model,
      year: moto.year,
      oem_parts_count: count,
    });
  }

  const totalPartsCount = await OemPart.count();
  const totalOffersCount = await WorkshopInventory.count();

  if (verbose) {
    console.log('\n[Seed:Catalog] Conteo de piezas OEM por motocicleta en MySQL:');
    console.table(perMotorcycleCounts);
    console.log(
      `[Seed:Catalog] Totales DB -> OemPart: ${totalPartsCount} | WorkshopInventory: ${totalOffersCount}`
    );
  }

  return {
    insertedPartsBatchCount: partRowsToInsert.length,
    insertedOffersBatchCount: offerRowsToInsert.length,
    totalPartsCount,
    totalOffersCount,
    perMotorcycleCounts,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  seedMassiveOemCatalog({ sync: true, verbose: true })
    .then(async (summary) => {
      console.log(
        '[Seed:Catalog] Proceso masivo finalizado exitosamente:',
        JSON.stringify(
          {
            totalPartsCount: summary.totalPartsCount,
            totalOffersCount: summary.totalOffersCount,
            motorcycles: summary.perMotorcycleCounts.length,
          },
          null,
          2
        )
      );
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[Seed:Catalog] Error ejecutando seeder masivo:', error.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar si no conectó
      }
      process.exit(1);
    });
}
