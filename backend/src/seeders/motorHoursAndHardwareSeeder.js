import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, sequelize } from '../config/database.js';
import {
  CompatibleHardwareItem,
  HourMeterDevice,
  MotorcycleCatalog,
  MotorcycleMaintenancePlan,
  MotorHourReading,
  User,
  UserGarage,
} from '../models/index.js';

const HARDWARE_SPECS = [
  {
    sku: 'HW-APEX-ESP32-01',
    name: 'APEX Inductive Link ESP32',
    category: 'Adaptador Telemetría IoT',
    brand: 'APEX Telemetry CR',
    manufacturer: 'APEX Telemetry CR',
    protocol: 'Pulso Inductivo + BLE 5.0 / WiFi',
    certification_level: 'Certificado en Laboratorio',
    supported_os: [
      'Windows / macOS Chrome (Web Bluetooth)',
      'Android Chrome 80+',
      'iOS / Safari (vía Sync Hub HTTP)',
    ],
    price_usd: 48.0,
    price_crc: 24614.0,
    compatible_brands: ['Yamaha', 'Honda', 'KTM', 'Kawasaki', 'Husqvarna', 'GasGas'],
    specs: {
      protection: 'IP67 Resina Epóxica Automotriz',
      capture_method: 'adapter_esp32',
      battery_life: 'Alimentado por pulso/batería 12V o CR2450 respaldo',
      sampling_hz: '1000 Hz detección chispa',
    },
    test_report:
      'Ensayo de banco 500 h en dinamómetro monocilíndrico (0–14,000 RPM) sin pérdida de pulsos ni deriva mayor al 0.08 %.',
    image_url: '/images/parts/stator-spark.jpg',
    is_active: true,
  },
  {
    sku: 'HW-RUUVI-PRO-MX',
    name: 'RuuviTag Pro MX Vibration Beacon',
    category: 'Sensor Vibración BLE',
    brand: 'Ruuvi Innovations',
    manufacturer: 'Ruuvi Innovations',
    protocol: 'BLE 5.0 Protocolo Abierto (Data Format 5)',
    certification_level: 'Protocolo Abierto',
    supported_os: [
      'Android Chrome / Edge (Web Bluetooth)',
      'Windows / macOS / Linux Chrome',
      'iOS mediante Gateway BLE',
    ],
    price_usd: 59.0,
    price_crc: 30255.0,
    compatible_brands: ['Yamaha', 'Honda', 'KTM', 'Kawasaki', 'Husqvarna', 'GasGas'],
    specs: {
      protection: 'IP68 / IP69K Alta Temperatura (-40°C a +85°C)',
      capture_method: 'automatic_ble',
      battery_life: 'CR2477T hasta 24 meses de telemetría',
      sensor: 'Acelerómetro triaxial MEMS de umbral vibratorio',
    },
    test_report:
      'Validado bajo protocolo abierto Ruuvi RAWv2 con filtro pasa-banda para distinguir marcha de motor vs transporte en remolque.',
    image_url: '/images/parts/stator-spark.svg',
    is_active: true,
  },
  {
    sku: 'HW-KIT-IND-IP68',
    name: 'Kit Sensor Inductivo + Carcasa IP68',
    category: 'Sensor Cableado Inductivo',
    brand: 'APEX Telemetry CR',
    manufacturer: 'APEX Telemetry CR',
    protocol: 'Señal Inductiva Encapsulada (2 hilos)',
    certification_level: 'Requiere Adaptador',
    supported_os: [
      'Compatible con APEX Inductive Link ESP32',
      'Horómetros cableados 2T / 4T universales',
    ],
    price_usd: 34.5,
    price_crc: 17692.0,
    compatible_brands: ['Yamaha', 'Honda', 'KTM', 'Kawasaki', 'Husqvarna', 'GasGas'],
    specs: {
      protection: 'IP68 sumergible + camisa térmica siliconada 220°C',
      capture_method: 'adapter_esp32',
      cable_length: '1.35 m blindado contra interferencia CDI/ECU',
    },
    test_report:
      'Prueba de inmersión 2 m por 4 horas y blindaje EMI frente a bobinas de encendido de alta tensión en motocrós.',
    image_url: '/images/parts/oil-filter-pump.jpg',
    is_active: true,
  },
];

function buildPlansForMotorcycle(moto) {
  const brandLower = String(moto.brand || '').toLowerCase();
  const modelLower = String(moto.model || '').toLowerCase();
  const is2T =
    brandLower.includes('ktm') ||
    brandLower.includes('gasgas') ||
    modelLower.includes('exc') ||
    modelLower.includes('ec ');

  if (is2T) {
    return [
      {
        service_key: 'filtro_aire',
        task_title: 'Limpieza y Engrase Filtro de Aire',
        system_name: 'Admisión e Inyección',
        interval_hours: 8.0,
        warning_threshold_pct: 75,
        recommended_oem_codes: [],
        priority: 'preventiva',
        description: 'Lavado y aceitado de espuma Twin-Air para máxima protección en barro y polvo.',
      },
      {
        service_key: 'cambio_aceite',
        task_title: 'Cambio de Aceite Transmisión 2T',
        system_name: 'Embrague y Transmisión',
        interval_hours: 20.0,
        warning_threshold_pct: 80,
        recommended_oem_codes: [],
        priority: 'media',
        description: 'Drenado y relleno con aceite 15W-50 sintético para caja y embrague húmedo.',
      },
      {
        service_key: 'valvulas',
        task_title: 'Servicio Válvula de Escape y Bujía',
        system_name: 'Culata, Válvulas y Distribución',
        interval_hours: 40.0,
        warning_threshold_pct: 85,
        recommended_oem_codes: [],
        priority: 'media',
        description: 'Descarbonización de válvula de potencia y reemplazo de bujía Iridium.',
      },
      {
        service_key: 'suspension',
        task_title: 'Servicio Horquilla WP XPLOR y Amortiguador',
        system_name: 'Suspensión Delantera',
        interval_hours: 50.0,
        warning_threshold_pct: 85,
        recommended_oem_codes: [],
        priority: 'media',
        description: 'Cambio de fluido de horquilla 4W, retenes de baja fricción y revisión de bieletas.',
      },
      {
        service_key: 'piston_anillos',
        task_title: 'Refrescamiento 2T: Kit Pistón y Anillos',
        system_name: 'Motor, Cilindro y Pistón',
        interval_hours: 70.0,
        warning_threshold_pct: 88,
        recommended_oem_codes: [],
        priority: 'alta',
        description: 'Medición de tolerancia de cilindro Nikasil y reemplazo de pistón, anillos y canastilla.',
      },
    ];
  }

  const is450 = Number(moto.engine_cc) >= 400;
  return [
    {
      service_key: 'filtro_aire',
      task_title: 'Limpieza Filtro de Aire OEM',
      system_name: 'Admisión e Inyección',
      interval_hours: 5.0,
      warning_threshold_pct: 80,
      recommended_oem_codes: [],
      priority: 'preventiva',
      description: 'Inspección tras cada rodada intensa para evitar ingreso de polvo a la admisión.',
    },
    {
      service_key: 'cambio_aceite',
      task_title: 'Cambio de Aceite y Filtro OEM',
      system_name: 'Sistema de Lubricación y Bomba de Aceite',
      interval_hours: is450 ? 10.0 : 12.0,
      warning_threshold_pct: 80,
      recommended_oem_codes: brandLower.includes('yamaha') ? ['B2W-13440-00-00'] : [],
      priority: 'alta',
      description: 'Reemplazo de aceite sintético 10W-40, filtro de papel OEM y revisión de imán de drenaje.',
    },
    {
      service_key: 'refrescamiento_motor',
      task_title: 'Refrescamiento de Motor y Válvulas DOHC',
      system_name: 'Culata, Válvulas y Distribución',
      interval_hours: 30.0,
      warning_threshold_pct: 85,
      recommended_oem_codes: brandLower.includes('yamaha') ? ['B2W-11101-00-00'] : [],
      priority: 'alta',
      description: 'Medición de holgura en 4 válvulas de titanio, revisión de cadena de distribución y sellos.',
    },
    {
      service_key: 'suspension',
      task_title: 'Servicio Horquilla y Monoshock',
      system_name: 'Suspensión Delantera',
      interval_hours: 40.0,
      warning_threshold_pct: 85,
      recommended_oem_codes: brandLower.includes('yamaha') ? ['B2W-23102-00-00'] : [],
      priority: 'media',
      description: 'Renovación de aceite de cartucho KYB/Showa, retenes SKF y presión de nitrógeno.',
    },
    {
      service_key: 'piston_anillos',
      task_title: 'Pistón Forjado, Anillos y Biela',
      system_name: 'Motor, Cilindro y Pistón',
      interval_hours: is450 ? 50.0 : 45.0,
      warning_threshold_pct: 88,
      recommended_oem_codes: brandLower.includes('yamaha') ? ['B2W-15100-00-00'] : [],
      priority: 'alta',
      description: 'Cambio preventivo de conjunto de pistón forjado, anillos, pasador DLC y empaques de culata.',
    },
  ];
}

export async function seedMotorHoursAndHardware({ sync = false } = {}) {
  if (sync) {
    await connectDatabase({ sync: false });
  }

  let hardwareCount = 0;
  for (const spec of HARDWARE_SPECS) {
    const existing = await CompatibleHardwareItem.findOne({ where: { sku: spec.sku } });
    if (existing) {
      await existing.update(spec);
    } else {
      await CompatibleHardwareItem.create(spec);
    }
    hardwareCount += 1;
  }

  const allMotos = await MotorcycleCatalog.findAll();
  let templatePlansCount = 0;
  for (const moto of allMotos) {
    const plans = buildPlansForMotorcycle(moto);
    for (const p of plans) {
      const existing = await MotorcycleMaintenancePlan.findOne({
        where: {
          motorcycle_id: moto.id,
          user_id: null,
          service_key: p.service_key,
        },
      });
      if (!existing) {
        await MotorcycleMaintenancePlan.create({
          motorcycle_id: moto.id,
          user_id: null,
          ...p,
          is_active: true,
        });
      }
      templatePlansCount += 1;
    }
  }

  // Inicializa demo realista para el comprador principal Daniel Ortega (28.6 h en su Yamaha)
  const demoBuyer = await User.findOne({ where: { email: 'daniel@apexcr.com' } });
  let demoGarageInitialized = false;

  if (demoBuyer) {
    const garageList = await UserGarage.findAll({
      where: { user_id: demoBuyer.id },
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
    });

    const primaryGarage =
      garageList.find((g) => String(g.motorcycle?.brand || '').toLowerCase().includes('yamaha')) ||
      garageList[0];

    if (primaryGarage) {
      const motoId = primaryGarage.motorcycle_id;
      if (Number(primaryGarage.total_engine_hours || 0) === 0) {
        await primaryGarage.update({ total_engine_hours: 28.6, hours_offset: 0 });
      }

      const currentHours = Number(primaryGarage.total_engine_hours || 28.6);
      const demoSerial = 'ESP32-APEX-9042';
      let device = await HourMeterDevice.findOne({ where: { serial_number: demoSerial } });
      if (!device) {
        device = await HourMeterDevice.create({
          user_id: demoBuyer.id,
          motorcycle_id: motoId,
          serial_number: demoSerial,
          device_type: 'inductive_esp32',
          brand: 'APEX Telemetry CR',
          manufacturer: 'APEX Telemetry CR',
          model: 'APEX Inductive Link ESP32',
          connection_type: 'inductive_esp32_ble',
          current_hours: currentHours,
          hours_offset: 0,
          is_active: true,
        });
      }

      const seedReadingKey = `seed_esp32_demo_${demoBuyer.id}_${motoId}`;
      const existingReading = await MotorHourReading.findOne({
        where: { idempotency_key: seedReadingKey },
      });
      if (!existingReading) {
        await MotorHourReading.create({
          device_id: device.id,
          user_id: demoBuyer.id,
          motorcycle_id: motoId,
          device_serial: demoSerial,
          manufacturer: 'APEX Telemetry CR',
          model: 'APEX Inductive Link ESP32',
          hours_recorded: currentHours,
          raw_reading_hours: currentHours,
          hours_offset_applied: 0,
          capture_method: 'adapter_esp32',
          connection_type: 'inductive_esp32_ble',
          idempotency_key: seedReadingKey,
          status: 'verified',
          source: 'bluetooth_sync',
          recorded_at: new Date(),
          notes: 'Sincronización inicial en pista La Olla (ESP32 Inductivo).',
        });
      }

      // Clona planes del usuario y simula último cambio de aceite a las 20.0 h (8.6/10h -> 86% ámbar)
      const templates = await MotorcycleMaintenancePlan.findAll({
        where: { motorcycle_id: motoId, user_id: null, is_active: true },
      });
      for (const tpl of templates) {
        const existingUserPlan = await MotorcycleMaintenancePlan.findOne({
          where: {
            motorcycle_id: motoId,
            user_id: demoBuyer.id,
            service_key: tpl.service_key,
          },
        });
        if (!existingUserPlan) {
          let lastServiceHours = 0;
          if (tpl.service_key === 'cambio_aceite') lastServiceHours = 20.0;
          else if (tpl.service_key === 'filtro_aire') lastServiceHours = 25.5;
          await MotorcycleMaintenancePlan.create({
            motorcycle_id: motoId,
            user_id: demoBuyer.id,
            service_key: tpl.service_key,
            interval_hours: tpl.interval_hours,
            last_service_hours: lastServiceHours,
            warning_threshold_pct: tpl.warning_threshold_pct,
            task_title: tpl.task_title,
            system_name: tpl.system_name,
            recommended_oem_codes: tpl.recommended_oem_codes,
            description: tpl.description,
            priority: tpl.priority,
            is_active: true,
          });
        }
      }
      demoGarageInitialized = true;
    }
  }

  return {
    hardwareCount,
    templatePlansCount,
    demoGarageInitialized,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  seedMotorHoursAndHardware({ sync: true })
    .then(async (summary) => {
      console.log('[TelemetrySeed] Hardware y planes cargados:', JSON.stringify(summary, null, 2));
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[TelemetrySeed] Error:', err.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar
      }
      process.exit(1);
    });
}
