import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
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
  MaintenanceKit,
  MotorcycleCatalog,
  OemPart,
  User,
  Workshop,
  WorkshopInventory,
} from '../models/index.js';
import { getMotoImageUrl, getPartImageUrl } from './imageManifest.js';
import { resolveExactPartImage } from '../utils/partImageMapper.js';

const BATCH_SIZE = 400;
const SEED_EXCHANGE_RATE = 512.8;

/**
 * Catálogo completo de líneas Motocross y Enduro desde modelos históricos 2T (1988–1989)
 * y gama 1990–2027 para las 10 marcas principales.
 */
export const EXPANSION_MOTORCYCLE_LINEUPS = [
  // --- Yamaha ---
  { brand: 'Yamaha', model: 'YZ125', engine_cc: 125, category: 'Motocross 2T', version: '2T Competition', years: [1988, 1990, 1998, 2005, 2016, 2024, 2027], prefix: '1LX', is2T: true },
  { brand: 'Yamaha', model: 'YZ250', engine_cc: 249, category: 'Motocross 2T', version: '2T Competition', years: [1989, 1992, 2001, 2015, 2025, 2027], prefix: '5UP', is2T: true },
  { brand: 'Yamaha', model: 'YZ250F', engine_cc: 250, category: 'Motocross 4T', version: 'Monster Energy Edition', years: [2003, 2014, 2023, 2026, 2027], prefix: 'B7B', is2T: false },
  { brand: 'Yamaha', model: 'YZ450F', engine_cc: 449, category: 'Motocross 4T', version: 'Monster Energy Edition', years: [2006, 2018, 2024, 2027], prefix: 'BHR', is2T: false },
  { brand: 'Yamaha', model: 'WR250F', engine_cc: 250, category: 'Enduro 4T', version: 'Enduro Factory', years: [2004, 2017, 2025], prefix: 'B9E', is2T: false },
  { brand: 'Yamaha', model: 'WR450F', engine_cc: 449, category: 'Enduro 4T', version: 'Enduro Factory', years: [2007, 2019, 2026], prefix: 'BHR-W', is2T: false },

  // --- Honda ---
  { brand: 'Honda', model: 'CR125R', engine_cc: 125, category: 'Motocross 2T', version: 'HRC 2T', years: [1989, 1990, 1997, 2004, 2007], prefix: 'KZ4', is2T: true },
  { brand: 'Honda', model: 'CR250R', engine_cc: 249, category: 'Motocross 2T', version: 'HRC 2T', years: [1988, 1991, 1996, 2002, 2007], prefix: 'KZ3', is2T: true },
  { brand: 'Honda', model: 'CRF250R', engine_cc: 249, category: 'Motocross 4T', version: 'Unicam HRC', years: [2008, 2018, 2024, 2027], prefix: 'K95', is2T: false },
  { brand: 'Honda', model: 'CRF450R', engine_cc: 449, category: 'Motocross 4T', version: 'Works Edition', years: [2005, 2017, 2023, 2026, 2027], prefix: 'MKE', is2T: false },
  { brand: 'Honda', model: 'CRF450X', engine_cc: 449, category: 'Enduro 4T', version: 'Baja / Enduro', years: [2015, 2024, 2026], prefix: 'MEY', is2T: false },
  { brand: 'Honda', model: 'CRF250RX', engine_cc: 249, category: 'Enduro 4T', version: 'Cross-Country RX', years: [2015, 2024, 2026], prefix: 'K95-X', is2T: false },

  // --- KTM ---
  { brand: 'KTM', model: '125 SX', engine_cc: 125, category: 'Motocross 2T', version: 'Ready to Race', years: [1995, 2012, 2023, 2027], prefix: '505', is2T: true },
  { brand: 'KTM', model: '250 SX', engine_cc: 249, category: 'Motocross 2T', version: 'Ready to Race', years: [1998, 2016, 2024, 2027], prefix: '548', is2T: true },
  { brand: 'KTM', model: '250 SX-F', engine_cc: 250, category: 'Motocross 4T', version: 'Factory Edition', years: [2016, 2024, 2027], prefix: '790', is2T: false },
  { brand: 'KTM', model: '300 EXC', engine_cc: 293, category: 'Enduro 2T', version: 'Carburador Keihin', years: [1994, 2008], prefix: '548-E', is2T: true },
  { brand: 'KTM', model: '300 EXC TPI', engine_cc: 293, category: 'Enduro 2T', version: 'Erzbergrodeo TPI', years: [2018, 2024], prefix: '554', is2T: true },
  { brand: 'KTM', model: '300 EXC-F', engine_cc: 298, category: 'Enduro TBI / 4T', version: 'TBI / Factory Edition', years: [2026, 2027], prefix: '557', is2T: true },
  { brand: 'KTM', model: '350 EXC-F', engine_cc: 349, category: 'Enduro 4T', version: 'Six Days', years: [2013, 2021, 2026], prefix: '792', is2T: false },
  { brand: 'KTM', model: '450 SX-F', engine_cc: 449, category: 'Motocross 4T', version: 'Factory Edition', years: [2007, 2019, 2025, 2027], prefix: '794', is2T: false },
  { brand: 'KTM', model: '450 EXC-F', engine_cc: 449, category: 'Enduro 4T', version: 'Six Days', years: [2019, 2025, 2027], prefix: '795', is2T: false },

  // --- Kayo ---
  { brand: 'Kayo', model: 'Kayo KT250 2T', engine_cc: 250, category: 'Enduro 2T', version: 'Racing 2T', years: [2022, 2025, 2027], prefix: 'KY2T', is2T: true },
  { brand: 'Kayo', model: 'Kayo K6-R 250', engine_cc: 250, category: 'Motocross 4T', version: 'DOHC Racing', years: [2021, 2024, 2026], prefix: 'KYK6', is2T: false },
  { brand: 'Kayo', model: 'Kayo T4 250', engine_cc: 250, category: 'Enduro 4T', version: 'Enduro Pro', years: [2020, 2024, 2026], prefix: 'KYT4A', is2T: false },
  { brand: 'Kayo', model: 'Kayo T4 300', engine_cc: 300, category: 'Enduro 4T', version: 'Enduro 300', years: [2020, 2024, 2026], prefix: 'KYT4B', is2T: false },
  { brand: 'Kayo', model: 'Kayo K2 230', engine_cc: 223, category: 'Enduro Trail', version: 'Enduro Trail', years: [2022, 2025], prefix: 'KYK2', is2T: false },

  // --- GasGas ---
  { brand: 'GasGas', model: 'EC 250', engine_cc: 249, category: 'Enduro 2T', version: 'Standard', years: [2004, 2015, 2024, 2027], prefix: 'A45', is2T: true },
  { brand: 'GasGas', model: 'EC 300', engine_cc: 293, category: 'Enduro 2T', version: 'Standard', years: [2004, 2015, 2024, 2027], prefix: 'A46', is2T: true },
  { brand: 'GasGas', model: 'MC 250F', engine_cc: 250, category: 'Motocross 4T', version: 'Factory', years: [2021, 2024, 2026, 2027], prefix: 'A49', is2T: false },
  { brand: 'GasGas', model: 'MC 450F', engine_cc: 449, category: 'Motocross 4T', version: 'Troy Lee Designs', years: [2021, 2024, 2026, 2027], prefix: 'A44', is2T: false },

  // --- Husqvarna ---
  { brand: 'Husqvarna', model: 'TC 125', engine_cc: 125, category: 'Motocross 2T', version: '2T Competition', years: [1996, 2016, 2024, 2027], prefix: '215', is2T: true },
  { brand: 'Husqvarna', model: 'TC 250', engine_cc: 249, category: 'Motocross 2T', version: '2T Competition', years: [1996, 2016, 2024, 2027], prefix: '252', is2T: true },
  { brand: 'Husqvarna', model: 'FC 250', engine_cc: 250, category: 'Motocross 4T', version: 'Rockstar Edition', years: [2015, 2022, 2026, 2027], prefix: '254', is2T: false },
  { brand: 'Husqvarna', model: 'FC 450', engine_cc: 449, category: 'Motocross 4T', version: 'Rockstar Edition', years: [2015, 2022, 2026, 2027], prefix: '264', is2T: false },
  { brand: 'Husqvarna', model: 'TE 300', engine_cc: 293, category: 'Enduro 2T', version: 'Heritage', years: [2014, 2020, 2024, 2027], prefix: '255', is2T: true },
  { brand: 'Husqvarna', model: 'FE 350', engine_cc: 349, category: 'Enduro 4T', version: 'Heritage', years: [2014, 2020, 2024, 2027], prefix: '250', is2T: false },
  { brand: 'Husqvarna', model: 'FE 501', engine_cc: 510, category: 'Enduro 4T', version: 'Heritage', years: [2014, 2020, 2024, 2027], prefix: '258', is2T: false },

  // --- Suzuki ---
  { brand: 'Suzuki', model: 'RM125', engine_cc: 125, category: 'Motocross 2T', version: '2T Classic', years: [1990, 1996, 2003, 2008], prefix: '36E', is2T: true },
  { brand: 'Suzuki', model: 'RM250', engine_cc: 249, category: 'Motocross 2T', version: '2T Classic', years: [1989, 1990, 1996, 2003, 2008], prefix: '37E', is2T: true },
  { brand: 'Suzuki', model: 'RM-Z250', engine_cc: 249, category: 'Motocross 4T', version: 'DOHC', years: [2007, 2016, 2024, 2027], prefix: '28K', is2T: false },
  { brand: 'Suzuki', model: 'RM-Z450', engine_cc: 449, category: 'Motocross 4T', version: 'Doble Viga Aluminio', years: [2007, 2016, 2024, 2027], prefix: '28H', is2T: false },

  // --- Kawasaki ---
  { brand: 'Kawasaki', model: 'KX125', engine_cc: 125, category: 'Motocross 2T', version: '2T Classic', years: [1990, 1999, 2005], prefix: 'KX1', is2T: true },
  { brand: 'Kawasaki', model: 'KX250 2T', engine_cc: 249, category: 'Motocross 2T', version: '2T Classic', years: [1989, 1990, 1999, 2005], prefix: 'KX2T', is2T: true },
  { brand: 'Kawasaki', model: 'KX250', engine_cc: 249, category: 'Motocross 4T', version: 'Standard', years: [2009, 2019, 2024, 2027], prefix: 'KX25', is2T: false },
  { brand: 'Kawasaki', model: 'KX450', engine_cc: 449, category: 'Motocross 4T', version: 'SR Racing', years: [2009, 2019, 2024, 2027], prefix: 'KX45', is2T: false },
  { brand: 'Kawasaki', model: 'KLX300R', engine_cc: 292, category: 'Enduro 4T', version: 'Off-Road', years: [2008, 2021, 2026], prefix: 'KLX3', is2T: false },
  { brand: 'Kawasaki', model: 'KLX450R', engine_cc: 449, category: 'Enduro 4T', version: 'Enduro Pro', years: [2008, 2021, 2026], prefix: 'KLX4', is2T: false },

  // --- Beta ---
  { brand: 'Beta', model: 'RR 250 Racing', engine_cc: 249, category: 'Enduro 2T', version: 'Kayaba AOS', years: [2013, 2019, 2024, 2027], prefix: 'B25', is2T: true },
  { brand: 'Beta', model: 'RR 300 Racing', engine_cc: 293, category: 'Enduro 2T', version: 'Suspensión Kayaba AOS', years: [2013, 2019, 2024, 2027], prefix: 'B30', is2T: true },
  { brand: 'Beta', model: 'RR 390', engine_cc: 386, category: 'Enduro 4T', version: 'Racing', years: [2018, 2025], prefix: 'B39', is2T: false },
  { brand: 'Beta', model: 'RR 430', engine_cc: 431, category: 'Enduro 4T', version: 'Racing', years: [2018, 2025], prefix: 'B43', is2T: false },
  { brand: 'Beta', model: 'Xtrainer 300', engine_cc: 293, category: 'Enduro 2T', version: 'Oil Injection', years: [2017, 2023, 2026], prefix: 'BX30', is2T: true },

  // --- Sherco ---
  { brand: 'Sherco', model: '250 SE Factory', engine_cc: 249, category: 'Enduro 2T', version: 'Brembo + KYB', years: [2014, 2020, 2024, 2027], prefix: 'SH25', is2T: true },
  { brand: 'Sherco', model: '300 SE Factory', engine_cc: 293, category: 'Enduro 2T', version: 'Válvula Electrónica + Brembo', years: [2014, 2020, 2024, 2027], prefix: 'SH30', is2T: true },
  { brand: 'Sherco', model: '300 SEF Factory', engine_cc: 303, category: 'Enduro 4T', version: '4T DOHC KYB', years: [2016, 2022, 2026], prefix: 'SH30F', is2T: false },
  { brand: 'Sherco', model: '450 SEF Factory', engine_cc: 449, category: 'Enduro 4T', version: 'Rally / Enduro', years: [2016, 2022, 2026], prefix: 'SH45F', is2T: false },
];

/**
 * Plantilla de repuestos reales por motocicleta garantizando cobertura 1988–2007 (carburador/2T)
 * y 2008–2027 (TPI/TBI/EFI) con disponibilidad en talleres autorizados de Costa Rica.
 */
function buildEraPartsForBike(spec, year) {
  const slugCode = `${spec.prefix}-${year}`;
  const isCarbEra = year <= 2017 || (spec.is2T && year <= 2017);
  const baseParts = [
    {
      suffix: 'PIST',
      system_name: 'Motor, Cilindro y Pistón',
      name: spec.is2T
        ? `Pistón Forjado 2T Medida A/B (${spec.brand} ${spec.model} ${year})`
        : `Pistón Forjado Alta Compresión 4T (${spec.brand} ${spec.model} ${year})`,
      description: `Pistón forjado OEM con anillos, bulón DLC y seguros para ${spec.brand} ${spec.model} (${year}).`,
      reference_usd: spec.is2T ? 172.0 : 196.0,
    },
    {
      suffix: 'GASK',
      system_name: 'Motor, Cilindro y Pistón',
      name: `Juego de Empaques Top-End OEM (${spec.brand} ${spec.model} ${year})`,
      description: `Kit de empaques de culata y base cilindro para mantenimiento ${spec.brand} ${spec.model} ${year}.`,
      reference_usd: 54.0,
    },
    {
      suffix: 'CLUTCH',
      system_name: 'Embrague y Transmisión',
      name: `Kit Discos Fricción y Separadores Embrague (${spec.model} ${year})`,
      description: `Conjunto completo de embrague OEM resistente a alta temperatura para ${spec.brand} ${spec.model}.`,
      reference_usd: 118.0,
    },
    {
      suffix: 'CHAIN',
      system_name: 'Embrague y Transmisión',
      name: `Kit Piñón 13T, Catalina 50T y Cadena 520 O-Ring (${spec.brand} ${year})`,
      description: `Transmisión secundaria completa OEM para Motocross/Enduro ${spec.brand} ${spec.model} (${year}).`,
      reference_usd: 146.0,
    },
    {
      suffix: 'FORK',
      system_name: 'Suspensión Delantera',
      name: `Kit Retenes y Guardapolvos Horquilla 48mm (${spec.brand} ${spec.model} ${year})`,
      description: `Retenes SKF/OEM baja fricción y guardapolvos para barras delanteras ${spec.brand} ${year}.`,
      reference_usd: 49.0,
    },
    {
      suffix: 'BRAKE',
      system_name: 'Sistema de Frenos Delantero y Trasero',
      name: `Disco Wave + Pastillas Sinterizadas Delanteras (${spec.model} ${year})`,
      description: `Frenado OEM de alto mordiente en barro para ${spec.brand} ${spec.model} (${year}).`,
      reference_usd: 129.0,
    },
    {
      suffix: 'AIR',
      system_name: 'Admisión e Inyección',
      name: `Filtro de Aire Doble Etapa Racing (${spec.brand} ${spec.model} ${year})`,
      description: `Espuma filtrante bicapa lavable de máximo flujo OEM para ${spec.brand} ${year}.`,
      reference_usd: 29.0,
    },
  ];

  if (isCarbEra) {
    baseParts.push({
      suffix: 'CARB',
      system_name: 'Admisión e Inyección',
      name: `Kit Reconstrucción Carburador Keihin PWK / Mikuni (${spec.model} ${year})`,
      description: `Aguja, chicleres alta/baja, flotador, válvula de aguja y empaque cuba para ${spec.brand} ${spec.model} (${year}).`,
      reference_usd: 64.0,
    });
  } else {
    baseParts.push({
      suffix: 'EFI',
      system_name: 'Admisión e Inyección',
      name: `Kit Microfiltro y Sellos Inyección TPI/TBI/EFI (${spec.model} ${year})`,
      description: `Microfiltro inline, o-rings inyector Viton, manguera acople rápido y sensor presión para ${spec.brand} ${year}.`,
      reference_usd: 78.0,
    });
  }

  return baseParts.map((item) => ({
    ...item,
    oem_code: `${slugCode}-${item.suffix}`,
  }));
}

const ALL_MX_BRANDS = [
  'Yamaha',
  'Honda',
  'KTM',
  'Kayo',
  'GasGas',
  'Husqvarna',
  'Suzuki',
  'Kawasaki',
  'Beta',
  'Sherco',
];

const FOUR_STROKE_BRANDS = [
  'Yamaha',
  'Honda',
  'KTM',
  'Kayo',
  'GasGas',
  'Husqvarna',
  'Suzuki',
  'Kawasaki',
  'Beta',
  'Sherco',
];

const TWO_STROKE_BRANDS = [
  'Yamaha',
  'Honda',
  'KTM',
  'Kayo',
  'GasGas',
  'Husqvarna',
  'Suzuki',
  'Kawasaki',
  'Beta',
  'Sherco',
];

/**
 * Definición canónica de los 18 Kits de Mantenimiento OEM completos para Motocross y Enduro (1990–2027).
 */
export const OEM_MAINTENANCE_KITS_CATALOG = [
  {
    code: 'KIT-OEM-01',
    name: 'Kit Cambio de Aceite y Filtros 4T Racing',
    interval_hours: 10,
    interval_label: 'Cada 10 horas',
    description:
      'Mantenimiento rápido 4T Racing con lubricante Full Synthetic 10W-50, filtro de aceite OEM, o-ring de tapa y arandela magnética.',
    compatible_brands: FOUR_STROKE_BRANDS,
    year_from: 1998,
    year_to: 2027,
    discount_percent: 12,
    anchorBike: { brand: 'Yamaha', model: 'YZ450F' },
    items: [
      { oem_code: 'APEX-K01-OIL1050', part_name: 'Aceite 10W-50 Full Synthetic Racing (1L)', system_name: 'Sistema de Lubricación y Bomba de Aceite', quantity: 2, unit_price_usd: 22.0 },
      { oem_code: 'APEX-K01-FILTRO4T', part_name: 'Filtro de Aceite Cartucho OEM 4T', system_name: 'Sistema de Lubricación y Bomba de Aceite', quantity: 1, unit_price_usd: 14.5 },
      { oem_code: 'APEX-K01-ORINGTAP', part_name: 'O-Ring Tapa Filtro de Aceite Viton', system_name: 'Sistema de Lubricación y Bomba de Aceite', quantity: 1, unit_price_usd: 6.5 },
      { oem_code: 'APEX-K01-ARANDELA', part_name: 'Arandela Magnética Tapón de Drenaje', system_name: 'Sistema de Lubricación y Bomba de Aceite', quantity: 1, unit_price_usd: 7.0 },
    ],
  },
  {
    code: 'KIT-OEM-02',
    name: 'Kit Top-End Pistón Forjado + Empaques 2T (125/250/300cc)',
    interval_hours: 40,
    interval_label: 'Cada 40 horas',
    description:
      'Renovación superior completa para motores 2 tiempos (125/250/300cc) con pistón forjado, juego de anillos, bulón, seguros, jaula y empaques.',
    compatible_brands: TWO_STROKE_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 14,
    anchorBike: { brand: 'KTM', model: '300 EXC TPI' },
    items: [
      { oem_code: 'APEX-K02-PISTON2T', part_name: 'Pistón Forjado 2T Medida A/B OEM', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 178.0 },
      { oem_code: 'APEX-K02-ANILLOS2T', part_name: 'Juego de Anillos de Compresión 2T', system_name: 'Motor, Cilindro y Pistón', quantity: 2, unit_price_usd: 22.0 },
      { oem_code: 'APEX-K02-BULON2T', part_name: 'Bulón (Pasador) de Pistón DLC', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 26.0 },
      { oem_code: 'APEX-K02-SEGUROS2T', part_name: 'Seguros Circlip de Pistón', system_name: 'Motor, Cilindro y Pistón', quantity: 2, unit_price_usd: 4.5 },
      { oem_code: 'APEX-K02-JAULA2T', part_name: 'Jaula de Agujas Pie de Biela Alta Carga', system_name: 'Cigüeñal, Biela y Balanceador', quantity: 1, unit_price_usd: 24.0 },
      { oem_code: 'APEX-K02-EMPAQUES2T', part_name: 'Juego Empaques Cilindro y Culata 2T', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 42.0 },
    ],
  },
  {
    code: 'KIT-OEM-03',
    name: 'Kit Top-End Pistón Alta Compresión + Distribución 4T',
    interval_hours: 50,
    interval_label: 'Cada 50 horas',
    description:
      'Kit Top-End 4 tiempos de competición: pistón forjado de alta compresión, anillos, cadena de distribución OEM, empaque culata multicapa y base.',
    compatible_brands: FOUR_STROKE_BRANDS,
    year_from: 2000,
    year_to: 2027,
    discount_percent: 13,
    anchorBike: { brand: 'Honda', model: 'CRF450R' },
    items: [
      { oem_code: 'APEX-K03-PISTON4T', part_name: 'Pistón Forjado 4T Alta Compresión OEM', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 198.0 },
      { oem_code: 'APEX-K03-ANILLOS4T', part_name: 'Juego Completo Anillos 4T Nitruro', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 46.0 },
      { oem_code: 'APEX-K03-CADENADIST', part_name: 'Cadena de Distribución Silenciosa OEM', system_name: 'Culata, Válvulas y Distribución', quantity: 1, unit_price_usd: 82.0 },
      { oem_code: 'APEX-K03-EMPAQUEMLS', part_name: 'Empaque Culata Multicapa MLS y Base Cilindro', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 58.0 },
    ],
  },
  {
    code: 'KIT-OEM-04',
    name: 'Kit Reconstrucción Completa de Motor (Bottom + Top End)',
    interval_hours: 100,
    interval_label: 'Cada 100 horas',
    description:
      'Overhaul integral de motor MX/Enduro incluyendo cigüeñal/biela OEM, rodamientos principales, retenes completos, kit de empaques y pistón.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 15,
    anchorBike: { brand: 'Yamaha', model: 'YZ250F' },
    items: [
      { oem_code: 'APEX-K04-BIELA', part_name: 'Cigüeñal / Kit Biela Forjada OEM Balanceada', system_name: 'Cigüeñal, Biela y Balanceador', quantity: 1, unit_price_usd: 268.0 },
      { oem_code: 'APEX-K04-RODAMIENTOS', part_name: 'Rodamientos Principales Cigüeñal (Par)', system_name: 'Cigüeñal, Biela y Balanceador', quantity: 2, unit_price_usd: 44.0 },
      { oem_code: 'APEX-K04-RETENESMOT', part_name: 'Kit Retenes Completos de Motor PTFE/Viton', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 54.0 },
      { oem_code: 'APEX-K04-EMPAQFULL', part_name: 'Kit de Empaques Completo Motor Bottom + Top', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 89.0 },
      { oem_code: 'APEX-K04-PISTONFULL', part_name: 'Conjunto Pistón Forjado Std Completo', system_name: 'Motor, Cilindro y Pistón', quantity: 1, unit_price_usd: 185.0 },
    ],
  },
  {
    code: 'KIT-OEM-05',
    name: 'Kit Retenes, Guardapolvos y Aceite Horquilla (48mm WP / KYB / Showa)',
    interval_hours: 40,
    interval_label: 'Cada 40 horas',
    description:
      'Servicio preventivo completo de suspensión delantera 48mm con retenes SKF/OEM, guardapolvos, anillos de retención y 2 litros de aceite 5W.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1995,
    year_to: 2027,
    discount_percent: 12,
    anchorBike: { brand: 'Husqvarna', model: 'FE 350' },
    items: [
      { oem_code: 'APEX-K05-RETENSKF', part_name: 'Retenes Horquilla Baja Fricción 48mm SKF/OEM', system_name: 'Suspensión Delantera', quantity: 2, unit_price_usd: 22.0 },
      { oem_code: 'APEX-K05-GUARDAPOLVO', part_name: 'Guardapolvos Horquilla 48mm Labio Doble', system_name: 'Suspensión Delantera', quantity: 2, unit_price_usd: 16.0 },
      { oem_code: 'APEX-K05-ANILLORET', part_name: 'Anillos de Retención Acero Inox 48mm', system_name: 'Suspensión Delantera', quantity: 2, unit_price_usd: 6.5 },
      { oem_code: 'APEX-K05-ACEITESUSP5W', part_name: 'Aceite Suspensión Sintético 5W (1 Litro)', system_name: 'Suspensión Delantera', quantity: 2, unit_price_usd: 24.0 },
    ],
  },
  {
    code: 'KIT-OEM-06',
    name: 'Kit Reconstrucción Monoamortiguador Trasero',
    interval_hours: 60,
    interval_label: 'Cada 60 horas',
    description:
      'Mantenimiento hidráulico completo del amortiguador trasero con sello cabezal, blader de nitrógeno, bujes teflón antifricción y aceite shock.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1995,
    year_to: 2027,
    discount_percent: 11,
    anchorBike: { brand: 'KTM', model: '350 EXC-F' },
    items: [
      { oem_code: 'APEX-K06-SELLOCAB', part_name: 'Sello Cabezal Completo Amortiguador Trasero', system_name: 'Suspensión Trasera y Basculante', quantity: 1, unit_price_usd: 48.0 },
      { oem_code: 'APEX-K06-BLADER', part_name: 'Blader / Vejiga de Nitrógeno Depósito Shock', system_name: 'Suspensión Trasera y Basculante', quantity: 1, unit_price_usd: 29.0 },
      { oem_code: 'APEX-K06-BUJESTEFLON', part_name: 'Bujes Teflón Guía Vástago Amortiguador', system_name: 'Suspensión Trasera y Basculante', quantity: 2, unit_price_usd: 14.0 },
      { oem_code: 'APEX-K06-ACEITESHOCK', part_name: 'Fluido Hidráulico Shock Alto Índice (1L)', system_name: 'Suspensión Trasera y Basculante', quantity: 1, unit_price_usd: 26.0 },
    ],
  },
  {
    code: 'KIT-OEM-07',
    name: 'Kit Rodamientos de Bieleta y Basculante',
    interval_hours: 60,
    interval_label: 'Cada 60 horas',
    description:
      'Elimina holguras en el tren trasero con rodamientos de agujas OEM, bujes templados de precisión, retenes contra barro y pasadores.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 12,
    anchorBike: { brand: 'Beta', model: 'RR 300 Racing' },
    items: [
      { oem_code: 'APEX-K07-RODAGUJAS', part_name: 'Rodamientos de Agujas Bieleta / Basculante', system_name: 'Suspensión Trasera y Basculante', quantity: 6, unit_price_usd: 11.5 },
      { oem_code: 'APEX-K07-BUJESTEMP', part_name: 'Bujes Templados Rectificados Bieleta', system_name: 'Suspensión Trasera y Basculante', quantity: 4, unit_price_usd: 12.0 },
      { oem_code: 'APEX-K07-RETENBARRO', part_name: 'Retenes Labio Doble Contra Barro', system_name: 'Suspensión Trasera y Basculante', quantity: 8, unit_price_usd: 4.0 },
      { oem_code: 'APEX-K07-PASADORES', part_name: 'Pasadores y Pines de Anclaje Bieleta', system_name: 'Suspensión Trasera y Basculante', quantity: 2, unit_price_usd: 16.0 },
    ],
  },
  {
    code: 'KIT-OEM-08',
    name: 'Kit de Arrastre Completo Enduro/MX (13T/50T + Cadena O-Ring)',
    interval_hours: 45,
    interval_label: 'Cada 45 horas',
    description:
      'Transmisión final reforzada para barro y piedra volcánica en Costa Rica: piñón 13T, catalina bimetálica 50T, cadena 520 O-Ring y candado.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 14,
    anchorBike: { brand: 'Kawasaki', model: 'KX250' },
    items: [
      { oem_code: 'APEX-K08-PINON13T', part_name: 'Piñón de Ataque Acero C45 13 Dientes', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 31.0 },
      { oem_code: 'APEX-K08-CATALINA50T', part_name: 'Catalina Bimetálica / Aluminio 50 Dientes', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 78.0 },
      { oem_code: 'APEX-K08-CADENA520', part_name: 'Cadena Reforzada 520 O-Ring / X-Ring 120L', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 118.0 },
      { oem_code: 'APEX-K08-CANDADO', part_name: 'Candado Maestro Cadena 520 O-Ring', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 9.5 },
    ],
  },
  {
    code: 'KIT-OEM-09',
    name: 'Kit Frenos Delantero y Trasero Completo',
    interval_hours: 50,
    interval_label: 'Cada 50 horas',
    description:
      'Potencia de frenado OEM completa: disco flotante delantero 260/270mm, disco trasero 220/240mm y juego de pastillas sinterizadas adelante y atrás.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 13,
    anchorBike: { brand: 'GasGas', model: 'EC 300' },
    items: [
      { oem_code: 'APEX-K09-DISCODEL', part_name: 'Disco de Freno Delantero 260/270mm Acero SUS420', system_name: 'Sistema de Frenos Delantero y Trasero', quantity: 1, unit_price_usd: 128.0 },
      { oem_code: 'APEX-K09-DISCOTRAS', part_name: 'Disco de Freno Trasero 220/240mm OEM', system_name: 'Sistema de Frenos Delantero y Trasero', quantity: 1, unit_price_usd: 108.0 },
      { oem_code: 'APEX-K09-PASTDEL', part_name: 'Pastillas Sinterizadas Delanteras MX/Enduro', system_name: 'Sistema de Frenos Delantero y Trasero', quantity: 1, unit_price_usd: 46.0 },
      { oem_code: 'APEX-K09-PASTTRAS', part_name: 'Pastillas Sinterizadas Traseras Lodo/Agua', system_name: 'Sistema de Frenos Delantero y Trasero', quantity: 1, unit_price_usd: 44.0 },
    ],
  },
  {
    code: 'KIT-OEM-10',
    name: 'Kit Embrague Completo (Discos Fricción, Separadores y Resortes)',
    interval_hours: 45,
    interval_label: 'Cada 45 horas',
    description:
      'Restaura la modulación y tracción del embrague con discos de fibra OEM, separadores planos de acero, 6 resortes reforzados y empaque de tapa.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 12,
    anchorBike: { brand: 'Suzuki', model: 'RM-Z450' },
    items: [
      { oem_code: 'APEX-K10-FRICCION', part_name: 'Juego Discos de Fibra Embrague OEM', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 112.0 },
      { oem_code: 'APEX-K10-SEPARADORES', part_name: 'Juego Separadores de Acero Templado', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 64.0 },
      { oem_code: 'APEX-K10-RESORTES', part_name: 'Resorte Reforzado de Embrague Competición', system_name: 'Embrague y Transmisión', quantity: 6, unit_price_usd: 4.5 },
      { oem_code: 'APEX-K10-EMPAQEMB', part_name: 'Empaque Tapa Exterior de Embrague', system_name: 'Embrague y Transmisión', quantity: 1, unit_price_usd: 14.0 },
    ],
  },
  {
    code: 'KIT-OEM-11',
    name: 'Kit Bomba de Agua y Sistema de Refrigeración',
    interval_hours: 80,
    interval_label: 'Cada 80 horas',
    description:
      'Protege tu motor contra recalentamientos con propela/impulsor OEM, eje templado, dos retenes mecánicos, rodamiento y empaque.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 10,
    anchorBike: { brand: 'Sherco', model: '300 SE Factory' },
    items: [
      { oem_code: 'APEX-K11-IMPULSOR', part_name: 'Propela / Impulsor Bomba de Agua CNC/OEM', system_name: 'Sistema de Refrigeración', quantity: 1, unit_price_usd: 48.0 },
      { oem_code: 'APEX-K11-EJEBOMBA', part_name: 'Eje Impulsor Bomba de Agua Acero Cementado', system_name: 'Sistema de Refrigeración', quantity: 1, unit_price_usd: 42.0 },
      { oem_code: 'APEX-K11-RETENMEC', part_name: 'Retén Mecánico / Doble Labio Viton Bomba', system_name: 'Sistema de Refrigeración', quantity: 2, unit_price_usd: 16.0 },
      { oem_code: 'APEX-K11-RODBOMBA', part_name: 'Rodamiento Bolas Eje Bomba de Agua', system_name: 'Sistema de Refrigeración', quantity: 1, unit_price_usd: 18.0 },
      { oem_code: 'APEX-K11-EMPBOMBA', part_name: 'Empaque Tapa Bomba de Agua OEM', system_name: 'Sistema de Refrigeración', quantity: 1, unit_price_usd: 11.0 },
    ],
  },
  {
    code: 'KIT-OEM-12',
    name: 'Kit Carburador Keihin PWK / Mikuni (Motos 1990–2017)',
    interval_hours: 60,
    interval_label: 'Cada 60 horas',
    description:
      'Calibración y sellado completo para motos clásicas de carburación (1990–2017): aguja, chicleres de alta y baja, flotador, válvula y empaque cuba.',
    compatible_brands: ['Yamaha', 'Honda', 'KTM', 'GasGas', 'Husqvarna', 'Suzuki', 'Kawasaki', 'Beta'],
    year_from: 1990,
    year_to: 2017,
    discount_percent: 12,
    anchorBike: { brand: 'Yamaha', model: 'YZ125' },
    items: [
      { oem_code: 'APEX-K12-AGUJA', part_name: 'Aguja Cónica Dosificadora Keihin PWK / Mikuni', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 24.0 },
      { oem_code: 'APEX-K12-CHICLERES', part_name: 'Juego Chicleres Calibrados Alta y Baja', system_name: 'Admisión e Inyección', quantity: 2, unit_price_usd: 9.5 },
      { oem_code: 'APEX-K12-FLOTADOR', part_name: 'Flotador de Cuba Doble Cámara OEM', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 34.0 },
      { oem_code: 'APEX-K12-VALVAGUJA', part_name: 'Válvula de Aguja Viton Entrada Gasolina', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 22.0 },
      { oem_code: 'APEX-K12-EMPCUBA', part_name: 'Empaque Cuba de Carburador Viton', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 12.0 },
    ],
  },
  {
    code: 'KIT-OEM-13',
    name: 'Kit Mantenimiento Inyección TPI / TBI / EFI (2018–2027)',
    interval_hours: 40,
    interval_label: 'Cada 40 horas',
    description:
      'Mantenimiento preventivo de sistemas electrónicos TPI, TBI y EFI modernos (2018–2027): microfiltro combustible, o-rings, manguera y sensor cárter.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 2018,
    year_to: 2027,
    discount_percent: 11,
    anchorBike: { brand: 'KTM', model: '300 EXC TPI' },
    items: [
      { oem_code: 'APEX-K13-MICROFILT', part_name: 'Microfiltro Combustible Inline Alta Presión', system_name: 'Admisión e Inyección', quantity: 2, unit_price_usd: 16.0 },
      { oem_code: 'APEX-K13-ORINGSINY', part_name: 'Kit O-Rings Viton Inyector Primario / TPI', system_name: 'Admisión e Inyección', quantity: 2, unit_price_usd: 12.0 },
      { oem_code: 'APEX-K13-MANGUERATPI', part_name: 'Manguera Acople Rápido Combustible EFI', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 46.0 },
      { oem_code: 'APEX-K13-SENSORCCP', part_name: 'Sensor Presión de Cárter (CCP / MAP)', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 82.0 },
    ],
  },
  {
    code: 'KIT-OEM-14',
    name: 'Kit Rodamientos y Retenes de Rueda Delantera + Trasera',
    interval_hours: 60,
    interval_label: 'Cada 60 horas',
    description:
      'Elimina juego lateral en ambos ejes con 4 rodamientos sellados de alta carga, 4 retenes labio doble contra agua y espaciadores CNC.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 12,
    anchorBike: { brand: 'Kayo', model: 'Kayo K6-R 250' },
    items: [
      { oem_code: 'APEX-K14-RODRUEDA', part_name: 'Rodamiento Sellado Alta Carga Rueda 2RS', system_name: 'Ruedas, Bujes, Radios y Neumáticos', quantity: 4, unit_price_usd: 15.0 },
      { oem_code: 'APEX-K14-RETENRUEDA', part_name: 'Retén Labio Doble Maza Delantera/Trasera', system_name: 'Ruedas, Bujes, Radios y Neumáticos', quantity: 4, unit_price_usd: 6.5 },
      { oem_code: 'APEX-K14-ESPACIADOR', part_name: 'Espaciadores Endurecidos Eje de Rueda', system_name: 'Ruedas, Bujes, Radios y Neumáticos', quantity: 2, unit_price_usd: 18.0 },
    ],
  },
  {
    code: 'KIT-OEM-15',
    name: 'Kit Dirección (Cunas y Rodamientos de Tija)',
    interval_hours: 80,
    interval_label: 'Cada 80 horas',
    description:
      'Suavidad y precisión en el manubrio con rodamientos cónicos superior e inferior de acero cromado y guardapolvos sellados.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 10,
    anchorBike: { brand: 'Yamaha', model: 'WR450F' },
    items: [
      { oem_code: 'APEX-K15-CONICOS', part_name: 'Rodamiento Cónico Tija Superior e Inferior', system_name: 'Suspensión Delantera', quantity: 2, unit_price_usd: 29.0 },
      { oem_code: 'APEX-K15-SELLODIR', part_name: 'Guardapolvo Sellado Cuna de Dirección', system_name: 'Suspensión Delantera', quantity: 2, unit_price_usd: 9.5 },
    ],
  },
  {
    code: 'KIT-OEM-16',
    name: 'Kit Filtro de Aire Dual-Stage + Aceite y Limpiador',
    interval_hours: 10,
    interval_label: 'Cada 10 horas',
    description:
      'Máxima protección en polvo o barro volcánico: 2 filtros de espuma doble etapa pre-engrasados listos para cambiar en ruta, aceite y grasa borde.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 12,
    anchorBike: { brand: 'Honda', model: 'CRF250R' },
    items: [
      { oem_code: 'APEX-K16-FILTROAIRE', part_name: 'Filtro de Aire Espuma Doble Etapa OEM', system_name: 'Admisión e Inyección', quantity: 2, unit_price_usd: 26.0 },
      { oem_code: 'APEX-K16-ACEITEFILT', part_name: 'Aceite para Filtro Biodegradable (1L)', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 19.0 },
      { oem_code: 'APEX-K16-GRASABORDE', part_name: 'Grasa Selladora de Borde Caja de Aire', system_name: 'Admisión e Inyección', quantity: 1, unit_price_usd: 11.5 },
    ],
  },
  {
    code: 'KIT-OEM-17',
    name: 'Kit Plásticos y Tornillería OEM Completa',
    interval_hours: 100,
    interval_label: 'Cada 100 horas',
    description:
      'Renovación estética completa con plásticos de alta flexibilidad OEM (guardabarros, tapas de radiador, portanúmeros) y kit completo de pernos.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 14,
    anchorBike: { brand: 'Kawasaki', model: 'KX450' },
    items: [
      { oem_code: 'APEX-K17-GUARDABARRO', part_name: 'Guardabarro Delantero / Trasero Inyectado', system_name: 'Chasis, Subchasis, Plásticos y Asiento', quantity: 2, unit_price_usd: 38.0 },
      { oem_code: 'APEX-K17-TAPASRAD', part_name: 'Tapas Laterales de Radiador Racing (Par)', system_name: 'Chasis, Subchasis, Plásticos y Asiento', quantity: 2, unit_price_usd: 32.0 },
      { oem_code: 'APEX-K17-PORTANUM', part_name: 'Portanúmeros Frontal y Laterales OEM', system_name: 'Chasis, Subchasis, Plásticos y Asiento', quantity: 3, unit_price_usd: 22.0 },
      { oem_code: 'APEX-K17-PERNOSOEM', part_name: 'Estuche Completo Pernos Brida M6/M8 OEM', system_name: 'Chasis, Subchasis, Plásticos y Asiento', quantity: 1, unit_price_usd: 36.0 },
    ],
  },
  {
    code: 'KIT-OEM-18',
    name: 'Kit Rescate Ruta Enduro (Herramienta y Consumibles)',
    interval_hours: 15,
    interval_label: 'Cada 15 horas',
    description:
      'Kit esencial de mochila enduro para emergencias en montaña: bujía Iridium OEM, eslabones rápidos 520, palancas desmontables y cinta autofundente.',
    compatible_brands: ALL_MX_BRANDS,
    year_from: 1990,
    year_to: 2027,
    discount_percent: 10,
    anchorBike: { brand: 'Kayo', model: 'Kayo KT250 2T' },
    items: [
      { oem_code: 'APEX-K18-BUJIAIRID', part_name: 'Bujía Iridium Encendido OEM Resistiva', system_name: 'Sistema Eléctrico, Encendido y Controles', quantity: 1, unit_price_usd: 21.0 },
      { oem_code: 'APEX-K18-ESLABON', part_name: 'Eslabón Rápido Reforzado Cadena 520', system_name: 'Embrague y Transmisión', quantity: 2, unit_price_usd: 9.0 },
      { oem_code: 'APEX-K18-PALANCAS', part_name: 'Palancas Desmontables Llanta Aluminio Forjado', system_name: 'Ruedas, Bujes, Radios y Neumáticos', quantity: 2, unit_price_usd: 18.5 },
      { oem_code: 'APEX-K18-CINTARESC', part_name: 'Cinta Autofundente Alta Presión Mangueras', system_name: 'Sistema de Refrigeración', quantity: 1, unit_price_usd: 14.0 },
    ],
  },
];

async function ensureActiveWorkshops() {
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
        authorized_brands: ['KTM', 'Husqvarna', 'GasGas', 'Yamaha', 'Beta', 'Sherco'],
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
        authorized_brands: ['Honda', 'Kawasaki', 'Suzuki', 'Yamaha', 'Kayo'],
        hacienda_verified: true,
        approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
        rating: 4.7,
      },
    });
  }

  return { motoAsap, enduroEscazu };
}

function selectWorkshopForBrand(brand, workshops) {
  const euroBrands = ['KTM', 'Husqvarna', 'GasGas', 'Beta', 'Sherco'];
  return euroBrands.includes(brand) ? workshops.motoAsap : workshops.enduroEscazu;
}

export async function seedOemCatalog({ sync = false, verbose = true } = {}) {
  await connectDatabase({ sync });
  const workshops = await ensureActiveWorkshops();

  // 1. Sembrado idempotente del catálogo masivo de motocicletas (1988–2027)
  const existingBikes = await MotorcycleCatalog.findAll({ raw: true });
  const bikeMap = new Map();
  for (const row of existingBikes) {
    bikeMap.set(
      `${String(row.brand).toLowerCase()}::${String(row.model).toLowerCase()}::${Number(row.year)}`,
      row
    );
  }

  const missingBikeRows = [];
  for (const lineup of EXPANSION_MOTORCYCLE_LINEUPS) {
    const motoImg = getMotoImageUrl(lineup.brand, lineup.model);
    for (const year of lineup.years) {
      const key = `${lineup.brand.toLowerCase()}::${lineup.model.toLowerCase()}::${year}`;
      if (bikeMap.has(key)) continue;
      missingBikeRows.push({
        brand: lineup.brand,
        model: lineup.model,
        year,
        version: lineup.version,
        engine_cc: lineup.engine_cc,
        category: lineup.category,
        image_url: motoImg,
      });
    }
  }

  for (let i = 0; i < missingBikeRows.length; i += BATCH_SIZE) {
    await MotorcycleCatalog.bulkCreate(missingBikeRows.slice(i, i + BATCH_SIZE), {
      ignoreDuplicates: true,
    });
  }

  const allBikes = await MotorcycleCatalog.findAll({ raw: true });
  const bikesByBrandModelYear = new Map();
  const bikesByBrandModel = new Map();
  for (const row of allBikes) {
    bikesByBrandModelYear.set(
      `${String(row.brand).toLowerCase()}::${String(row.model).toLowerCase()}::${Number(row.year)}`,
      row
    );
    const bmKey = `${String(row.brand).toLowerCase()}::${String(row.model).toLowerCase()}`;
    if (!bikesByBrandModel.has(bmKey)) {
      bikesByBrandModel.set(bmKey, row);
    }
  }

  // 2. Repuestos OEM reales por cada marca/modelo/año (1988–2007 carburación/2T y 2008–2027 EFI/TPI)
  const existingParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code', 'name', 'system_name', 'reference_usd'],
    raw: true,
  });
  const partMapByMotoCode = new Map();
  for (const p of existingParts) {
    partMapByMotoCode.set(`${p.motorcycle_id}::${String(p.oem_code).toLowerCase()}`, p);
  }

  const partsToInsert = [];
  const workshopLookupByPartKey = new Map();

  for (const lineup of EXPANSION_MOTORCYCLE_LINEUPS) {
    for (const year of lineup.years) {
      const bike = bikesByBrandModelYear.get(
        `${lineup.brand.toLowerCase()}::${lineup.model.toLowerCase()}::${year}`
      );
      if (!bike) continue;
      const eraParts = buildEraPartsForBike(lineup, year);
      const assignedWorkshop = selectWorkshopForBrand(lineup.brand, workshops);

      for (const specPart of eraParts) {
        const key = `${bike.id}::${specPart.oem_code.toLowerCase()}`;
        workshopLookupByPartKey.set(key, {
          workshop: assignedWorkshop,
          priceUsd: specPart.reference_usd,
          oemCode: specPart.oem_code,
        });
        if (partMapByMotoCode.has(key)) continue;

        partsToInsert.push({
          motorcycle_id: bike.id,
          model_3d_id: null,
          mesh_node_id: null,
          system_name: specPart.system_name,
          oem_code: specPart.oem_code,
          superseded_by_code: null,
          name: specPart.name,
          description: specPart.description,
          verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
          reference_usd: specPart.reference_usd,
          image_url: getPartImageUrl(specPart.system_name, specPart.name),
        });
        partMapByMotoCode.set(key, { pending: true });
      }
    }
  }

  // Prepara también piezas dedicadas para los 18 Kits de Mantenimiento
  const defaultAnchorBike = allBikes[0];
  for (const kitSpec of OEM_MAINTENANCE_KITS_CATALOG) {
    const anchorKey = `${kitSpec.anchorBike.brand.toLowerCase()}::${kitSpec.anchorBike.model.toLowerCase()}`;
    const anchorBike = bikesByBrandModel.get(anchorKey) || defaultAnchorBike;
    if (!anchorBike) continue;
    const assignedWorkshop = selectWorkshopForBrand(anchorBike.brand, workshops);

    for (const item of kitSpec.items) {
      const pKey = `${anchorBike.id}::${item.oem_code.toLowerCase()}`;
      workshopLookupByPartKey.set(pKey, {
        workshop: assignedWorkshop,
        priceUsd: item.unit_price_usd,
        oemCode: item.oem_code,
      });
      if (partMapByMotoCode.has(pKey)) continue;

      partsToInsert.push({
        motorcycle_id: anchorBike.id,
        model_3d_id: null,
        mesh_node_id: null,
        system_name: item.system_name,
        oem_code: item.oem_code,
        superseded_by_code: null,
        name: item.part_name,
        description: `${item.part_name} incluido en ${kitSpec.name}. Compatible ${kitSpec.year_from}–${kitSpec.year_to}.`,
        verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
        reference_usd: item.unit_price_usd,
        image_url: getPartImageUrl(item.system_name, item.part_name),
      });
      partMapByMotoCode.set(pKey, { pending: true });
    }
  }

  for (let i = 0; i < partsToInsert.length; i += BATCH_SIZE) {
    const batch = partsToInsert.slice(i, i + BATCH_SIZE).map((row) => ({
      ...row,
      // Foto real sincronizada (scripts/syncRealPartPhotos.mjs); si no hay, conserva la imagen local previa.
      image_url:
        resolveExactPartImage({ oem_code: row.oem_code, name: row.name, system: row.system_name }) ??
        row.image_url,
    }));
    await OemPart.bulkCreate(batch, {
      updateOnDuplicate: ['image_url'],
    });
  }

  // Recarga piezas con sus IDs reales en MySQL
  const reloadedParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code', 'name', 'system_name', 'reference_usd'],
    raw: true,
  });
  const persistedByKey = new Map();
  for (const p of reloadedParts) {
    persistedByKey.set(`${p.motorcycle_id}::${String(p.oem_code).toLowerCase()}`, p);
  }

  // 3. Stock activo en talleres de Costa Rica (stock_qty > 0 y aprobado para producción)
  const existingOffers = await WorkshopInventory.findAll({
    attributes: ['workshop_id', 'oem_part_id'],
    raw: true,
  });
  const offerKeys = new Set(
    existingOffers.map((o) => `${o.workshop_id}::${o.oem_part_id}`)
  );

  const offersToInsert = [];
  for (const [key, meta] of workshopLookupByPartKey.entries()) {
    const partRow = persistedByKey.get(key);
    if (!partRow || !meta.workshop) continue;
    const offKey = `${meta.workshop.id}::${partRow.id}`;
    if (offerKeys.has(offKey)) continue;
    offerKeys.add(offKey);

    const usd = Number(meta.priceUsd || partRow.reference_usd || 25);
    offersToInsert.push({
      workshop_id: meta.workshop.id,
      oem_part_id: partRow.id,
      price_usd: usd,
      price_crc: Math.round(usd * SEED_EXCHANGE_RATE * 100) / 100,
      stock_qty: usd > 180 ? 4 : 10,
      availability_type:
        usd > 220 ? AVAILABILITY_TYPES.PEDIDO_LOCAL : AVAILABILITY_TYPES.INMEDIATO_CR,
      delivery_days: usd > 220 ? 3 : 1,
      warranty_days: 90,
      evidence_url: `/uploads/evidences/oem-${String(meta.oemCode).toLowerCase()}.pdf`,
      moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
      moderation_notes: 'Stock CR verificado y aprobado por catálogo oficial.',
    });
  }

  for (let i = 0; i < offersToInsert.length; i += BATCH_SIZE) {
    await WorkshopInventory.bulkCreate(offersToInsert.slice(i, i + BATCH_SIZE), {
      ignoreDuplicates: true,
    });
  }

  // 4. Sembrado idempotente de los 18 Kits de Mantenimiento OEM completos
  let seededKitsCount = 0;
  for (const kitSpec of OEM_MAINTENANCE_KITS_CATALOG) {
    const anchorKey = `${kitSpec.anchorBike.brand.toLowerCase()}::${kitSpec.anchorBike.model.toLowerCase()}`;
    const anchorBike = bikesByBrandModel.get(anchorKey) || defaultAnchorBike;
    if (!anchorBike) continue;

    const resolvedItems = [];
    const oemPartIds = [];

    for (const item of kitSpec.items) {
      const partRow = persistedByKey.get(`${anchorBike.id}::${item.oem_code.toLowerCase()}`);
      if (partRow) {
        oemPartIds.push(Number(partRow.id));
        resolvedItems.push({
          oem_part_id: Number(partRow.id),
          oem_code: partRow.oem_code,
          part_name: item.part_name,
          system_name: item.system_name,
          quantity: Number(item.quantity || 1),
          unit_price_usd: Number(item.unit_price_usd),
        });
      }
    }

    if (oemPartIds.length === 0) continue;

    const existingKit = await MaintenanceKit.findOne({
      where: {
        [Op.or]: [{ code: kitSpec.code }, { name: kitSpec.name }],
      },
    });

    const kitPayload = {
      motorcycle_id: anchorBike.id,
      code: kitSpec.code,
      name: kitSpec.name,
      interval_label: kitSpec.interval_label,
      interval_hours: kitSpec.interval_hours,
      description: kitSpec.description,
      compatible_brands: kitSpec.compatible_brands,
      year_from: kitSpec.year_from,
      year_to: kitSpec.year_to,
      discount_percent: kitSpec.discount_percent,
      oem_part_ids: oemPartIds,
      items_spec: resolvedItems,
      is_active: true,
    };

    if (!existingKit) {
      await MaintenanceKit.create(kitPayload);
    } else {
      await existingKit.update(kitPayload);
    }
    seededKitsCount += 1;
  }

  const totalVehicles = await MotorcycleCatalog.count();
  const totalParts = await OemPart.count();
  const totalOffers = await WorkshopInventory.count();
  const totalKits = await MaintenanceKit.count({ where: { is_active: true } });

  if (verbose) {
    console.log(
      `[Seed:OEMCatalog] Modelos=${totalVehicles} | Piezas=${totalParts} | OfertasCR=${totalOffers} | Kits=${totalKits}`
    );
  }

  return {
    insertedVehicles: missingBikeRows.length,
    insertedParts: partsToInsert.length,
    insertedOffers: offersToInsert.length,
    seededKitsCount,
    totalVehicles,
    totalParts,
    totalOffers,
    totalKits,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  seedOemCatalog({ sync: true, verbose: true })
    .then(async (summary) => {
      console.log('[Seed:OEMCatalog] Completado:', JSON.stringify(summary, null, 2));
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[Seed:OEMCatalog] Error:', error.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar
      }
      process.exit(1);
    });
}
