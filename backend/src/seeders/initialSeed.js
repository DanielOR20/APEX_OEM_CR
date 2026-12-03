import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDatabase, sequelize } from '../config/database.js';
import {
  ACQUISITION_MODES,
  AI_EXECUTION_STATUSES,
  AVAILABILITY_TYPES,
  LEGAL_POLICY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  PART_REQUEST_URGENCIES,
  PART_VERIFICATION_LEVELS,
  QUOTE_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import {
  User,
  LegalPolicy,
  UserConsent,
  Workshop,
  MotorcycleCatalog,
  UserGarage,
  Model3DAsset,
  OemPart,
  WorkshopInventory,
  MaintenanceKit,
  PartRequest,
  WorkshopQuote,
  Order,
  OrderTrackingEvent,
  WarrantyClaim,
  WishlistAlert,
  ExchangeRateLog,
  AiExecutionLog,
  AuditLog,
} from '../models/index.js';

const SALT_ROUNDS = 10;
const SEED_EXCHANGE_RATE = 512.8;

async function seedUsers() {
  const usersSpec = [
    {
      email: 'admin@apexcr.com',
      full_name: 'Administrador APEX OEM CR',
      phone: '+506 2200-1000',
      plainPassword: 'Admin1234!',
      role: USER_ROLES.ADMIN,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'auditor@apexcr.com',
      full_name: 'Auditor Legal y Cumplimiento',
      phone: '+506 2200-2000',
      plainPassword: 'Auditor1234!',
      role: USER_ROLES.AUDITOR,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'taller@motoasap.cr',
      full_name: 'Encargado MotoASAP Performance CR',
      phone: '+506 2272-4500',
      plainPassword: 'Taller1234!',
      role: USER_ROLES.COLABORADOR,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'ventas@endurocr.cr',
      full_name: 'Gerencia Enduro & MX Parts Escazú',
      phone: '+506 2289-7100',
      plainPassword: 'Taller1234!',
      role: USER_ROLES.COLABORADOR,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'solicitud@tallerheredia.cr',
      full_name: 'Representante Precision Moto Heredia',
      phone: '+506 2239-8420',
      plainPassword: 'Taller1234!',
      role: USER_ROLES.COLABORADOR,
      status: USER_STATUSES.PENDIENTE,
    },
    {
      email: 'daniel@apexcr.com',
      full_name: 'Daniel Ortega',
      phone: '+506 8845-2210',
      plainPassword: 'Comprador1234!',
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
    },
  ];

  const seededUsers = {};
  for (const spec of usersSpec) {
    const existing = await User.findOne({ where: { email: spec.email } });
    if (existing) {
      seededUsers[spec.email] = existing;
      continue;
    }

    const passwordHash = await bcrypt.hash(spec.plainPassword, SALT_ROUNDS);
    const [user] = await User.findOrCreate({
      where: { email: spec.email },
      defaults: {
        full_name: spec.full_name,
        email: spec.email,
        phone: spec.phone,
        password_hash: passwordHash,
        role: spec.role,
        status: spec.status,
      },
    });
    seededUsers[spec.email] = user;
  }

  return seededUsers;
}

async function seedLegalPoliciesAndConsents(usersMap) {
  const policiesSpec = [
    {
      policy_type: LEGAL_POLICY_TYPES.PRIVACIDAD,
      version: 'v2.1',
      title: 'Política de Privacidad y Protección de Datos Personales (Ley 8968)',
      content:
        'APEX OEM CR trata los datos personales conforme a la Ley N.º 8968 de Costa Rica y los lineamientos PRODHAB. Los usuarios pueden ejercer sus derechos ARCO (acceso, rectificación, cancelación y oposición) desde su perfil.',
      is_active: true,
    },
    {
      policy_type: LEGAL_POLICY_TYPES.TERMINOS,
      version: 'v2.0',
      title: 'Términos y Condiciones de Uso de la Plataforma APEX OEM CR',
      content:
        'La plataforma conecta compradores de motocicletas especializadas con talleres autorizados y proveedores OEM verificados en Costa Rica, manteniendo trazabilidad de cotizaciones, órdenes y garantías.',
      is_active: true,
    },
    {
      policy_type: LEGAL_POLICY_TYPES.GARANTIA,
      version: 'v1.4',
      title: 'Política de Garantía y Originalidad de Repuestos OEM',
      content:
        'Los repuestos OEM publicados por talleres aprobados cuentan con declaración de originalidad, trazabilidad documental y cobertura mínima según los días de garantía declarados en cada oferta.',
      is_active: true,
    },
    {
      policy_type: LEGAL_POLICY_TYPES.LOGISTICA,
      version: 'v1.2',
      title: 'Política de Logística Integral, Aduanas CR y Tipo de Cambio',
      content:
        'Las órdenes bajo modalidad logística integral incluyen desglose transparente de flete internacional, impuestos aduanales en Costa Rica, entrega local y tipo de cambio oficial de referencia del BCCR.',
      is_active: true,
    },
  ];

  const policies = [];
  for (const spec of policiesSpec) {
    const [policy] = await LegalPolicy.findOrCreate({
      where: {
        policy_type: spec.policy_type,
        version: spec.version,
      },
      defaults: spec,
    });
    policies.push(policy);
  }

  for (const user of Object.values(usersMap)) {
    for (const policy of policies) {
      await UserConsent.findOrCreate({
        where: {
          user_id: user.id,
          policy_id: policy.id,
        },
        defaults: {
          user_id: user.id,
          policy_id: policy.id,
          accepted_at: new Date(),
          ip_address: '127.0.0.1',
          purpose: 'consentimiento_inicial_plataforma_y_cumplimiento_ley_8968',
        },
      });
    }
  }

  return policies;
}

async function seedWorkshops(usersMap) {
  const workshopsSpec = [
    {
      user: usersMap['taller@motoasap.cr'],
      business_name: 'MotoASAP Performance CR',
      legal_id: '3-101-845920',
      province: 'San José',
      canton: 'Curridabat',
      address: '200 metros este de Plaza del Sol, Curridabat, San José',
      authorized_brands: ['KTM', 'Husqvarna', 'GasGas', 'Yamaha'],
      hacienda_verified: true,
      approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
      admin_notes: 'Taller verificado en Hacienda y aprobado para marcas KTM, Husqvarna, GasGas y Yamaha.',
      rating: 4.9,
    },
    {
      user: usersMap['ventas@endurocr.cr'],
      business_name: 'Enduro & MX Parts Escazú',
      legal_id: '3-101-772419',
      province: 'San José',
      canton: 'Escazú',
      address: 'Contiguo a Multiplaza Escazú, Guachipelín, San José',
      authorized_brands: ['Honda', 'Kawasaki', 'Suzuki', 'Yamaha'],
      hacienda_verified: true,
      approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
      admin_notes: 'Distribuidor especializado verificado en Hacienda para marcas japonesas.',
      rating: 4.7,
    },
    {
      user: usersMap['solicitud@tallerheredia.cr'],
      business_name: 'Precision Moto Heredia',
      legal_id: '3-102-910334',
      province: 'Heredia',
      canton: 'Belén',
      address: 'San Antonio de Belén, 150m norte del cruce de la Firestone',
      authorized_brands: ['Triumph', 'Beta', 'KTM'],
      hacienda_verified: false,
      approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE,
      admin_notes: 'Solicitud pendiente de revisión documental y validación Hacienda.',
      rating: 0.0,
    },
  ];

  const seededWorkshops = {};
  for (const spec of workshopsSpec) {
    const { user, ...data } = spec;
    const [workshop] = await Workshop.findOrCreate({
      where: { legal_id: data.legal_id },
      defaults: {
        user_id: user.id,
        ...data,
      },
    });
    seededWorkshops[data.legal_id] = workshop;
  }

  return {
    motoAsap: seededWorkshops['3-101-845920'],
    enduroEscazu: seededWorkshops['3-101-772419'],
    precisionHeredia: seededWorkshops['3-102-910334'],
  };
}

async function seedCatalogGarageAnd3D(buyerUser) {
  const vehiclesSpec = [
    { brand: 'KTM', model: '300 EXC TPI', year: 2024, version: 'Erzbergrodeo', engine_cc: 300, category: 'Enduro' },
    { brand: 'Yamaha', model: 'YZ250F', year: 2023, version: 'Monster Energy Edition', engine_cc: 250, category: 'Motocross' },
    { brand: 'Husqvarna', model: 'FE 350', year: 2024, version: 'Heritage', engine_cc: 350, category: 'Enduro' },
    { brand: 'Honda', model: 'CRF450R', year: 2023, version: 'Works Edition', engine_cc: 450, category: 'Motocross' },
    { brand: 'Kawasaki', model: 'KX250', year: 2024, version: 'Standard', engine_cc: 250, category: 'Motocross' },
    { brand: 'GasGas', model: 'EC 300', year: 2024, version: 'Standard', engine_cc: 300, category: 'Enduro' },
  ];

  const vehicles = {};
  for (const spec of vehiclesSpec) {
    const [moto] = await MotorcycleCatalog.findOrCreate({
      where: {
        brand: spec.brand,
        model: spec.model,
        year: spec.year,
        version: spec.version,
      },
      defaults: spec,
    });
    vehicles[`${spec.brand}_${spec.model}`] = moto;
  }

  const ktmMoto = vehicles['KTM_300 EXC TPI'];
  const yamahaMoto = vehicles['Yamaha_YZ250F'];
  const husqMoto = vehicles['Husqvarna_FE 350'];
  const hondaMoto = vehicles['Honda_CRF450R'];
  const gasgasMoto = vehicles['GasGas_EC 300'];

  // Garaje del comprador Daniel: 2 motos registradas
  await UserGarage.findOrCreate({
    where: { user_id: buyerUser.id, motorcycle_id: ktmMoto.id },
    defaults: {
      user_id: buyerUser.id,
      motorcycle_id: ktmMoto.id,
      nickname: 'KTM 300 Erzberg CR',
      vin_optional: 'VBKXWA207RM300124',
    },
  });

  await UserGarage.findOrCreate({
    where: { user_id: buyerUser.id, motorcycle_id: yamahaMoto.id },
    defaults: {
      user_id: buyerUser.id,
      motorcycle_id: yamahaMoto.id,
      nickname: 'Yamaha YZ250F Pista',
      vin_optional: 'JYACG40C0PA004819',
    },
  });

  // Modelos 3D (.glb) por sistema mecánico
  const assetsSpec = [
    {
      key: 'motor',
      motorcycle_id: ktmMoto.id,
      system_name: 'Motor y Cilindro',
      glb_url: '/models/ktm-300-cylinder.glb',
      version: '1.0.0',
    },
    {
      key: 'frenos',
      motorcycle_id: ktmMoto.id,
      system_name: 'Frenos y Discos',
      glb_url: '/models/ktm-front-brakes.glb',
      version: '1.0.0',
    },
    {
      key: 'suspension',
      motorcycle_id: husqMoto.id,
      system_name: 'Suspensión WP/KYB',
      glb_url: '/models/wp-xplor-fork.glb',
      version: '1.0.0',
    },
    {
      key: 'transmision',
      motorcycle_id: ktmMoto.id,
      system_name: 'Transmisión y Embrague',
      glb_url: '/models/ktm-clutch-assembly.glb',
      version: '1.0.0',
    },
  ];

  const assets = {};
  for (const spec of assetsSpec) {
    const { key, ...assetData } = spec;
    const [asset] = await Model3DAsset.findOrCreate({
      where: {
        motorcycle_id: assetData.motorcycle_id,
        glb_url: assetData.glb_url,
      },
      defaults: { ...assetData, is_active: true },
    });
    assets[key] = asset;
  }

  return { vehicles, ktmMoto, yamahaMoto, husqMoto, hondaMoto, gasgasMoto, assets };
}

async function seedPartsAndInventory(catalogCtx, workshops) {
  const { ktmMoto, yamahaMoto, husqMoto, hondaMoto, gasgasMoto, assets } = catalogCtx;
  const { motoAsap, enduroEscazu } = workshops;

  const partsSpec = [
    {
      motorcycle_id: yamahaMoto.id,
      model_3d_id: null,
      mesh_node_id: 'mesh_yz250f_cylinder_01',
      system_name: 'Motor y Cilindro',
      oem_code: '5TA-11311-00-00',
      superseded_by_code: '5TA-11311-10-00',
      name: 'Cilindro Nikasil',
      description: 'Cilindro OEM Yamaha con recubrimiento cerámico Nikasil de fábrica.',
      reference_usd: 540.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 565.0,
          stock_qty: 2,
          availability_type: AVAILABILITY_TYPES.PEDIDO_LOCAL,
          delivery_days: 5,
          warranty_days: 90,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
        {
          workshop: enduroEscazu,
          price_usd: 548.0,
          stock_qty: 1,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 90,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: ktmMoto.id,
      model_3d_id: assets.motor.id,
      mesh_node_id: 'mesh_ktm300_tps_sensor_01',
      system_name: 'Motor y Cilindro',
      oem_code: '55430038000',
      superseded_by_code: null,
      name: 'Sensor TPS',
      description: 'Sensor de posición del acelerador (TPS) original KTM para inyección TPI.',
      reference_usd: 145.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 158.0,
          stock_qty: 4,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 60,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: yamahaMoto.id,
      model_3d_id: null,
      mesh_node_id: 'mesh_yz250f_oil_filter_01',
      system_name: 'Motor y Cilindro',
      oem_code: '5D3-13440-09-00',
      superseded_by_code: null,
      name: 'Filtro de Aceite',
      description: 'Elemento filtrante original Yamaha OEM para motores 4T de competición.',
      reference_usd: 14.5,
      offers: [
        {
          workshop: enduroEscazu,
          price_usd: 15.5,
          stock_qty: 24,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 30,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
        {
          workshop: motoAsap,
          price_usd: 16.5,
          stock_qty: 18,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 30,
          moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
        },
      ],
    },
    {
      motorcycle_id: ktmMoto.id,
      model_3d_id: assets.frenos.id,
      mesh_node_id: 'mesh_ktm_front_disc_260',
      system_name: 'Frenos y Discos',
      oem_code: '79013060000',
      superseded_by_code: '79013060100',
      name: 'Disco de Freno Delantero 260mm',
      description: 'Disco flotante delantero 260mm OEM KTM Enduro/Motocross.',
      reference_usd: 118.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 124.0,
          stock_qty: 3,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 60,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: yamahaMoto.id,
      model_3d_id: assets.frenos.id,
      mesh_node_id: 'mesh_yz250f_front_caliper',
      system_name: 'Frenos y Discos',
      oem_code: '5XC-2580T-G0-00',
      superseded_by_code: null,
      name: 'Caliper Freno Delantero',
      description: 'Mordaza hidráulica delantera OEM Nissin/Yamaha completa con pistones.',
      reference_usd: 295.0,
      offers: [
        {
          workshop: enduroEscazu,
          price_usd: 305.0,
          stock_qty: 1,
          availability_type: AVAILABILITY_TYPES.IMPORTACION,
          delivery_days: 9,
          warranty_days: 90,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: ktmMoto.id,
      model_3d_id: assets.transmision.id,
      mesh_node_id: 'mesh_ktm_clutch_pack',
      system_name: 'Transmisión y Embrague',
      oem_code: '79632011000',
      superseded_by_code: null,
      name: 'Kit Discos Embrague',
      description: 'Juego completo de discos de fricción y separadores OEM para embrague DDS.',
      reference_usd: 175.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 182.0,
          stock_qty: 5,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 60,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: hondaMoto.id,
      model_3d_id: assets.motor.id,
      mesh_node_id: 'mesh_crf450_intake_valve',
      system_name: 'Motor y Cilindro',
      oem_code: '5TJ-12111-00-00',
      superseded_by_code: '5TJ-12111-01-00',
      name: 'Válvula de Admisión Titanio',
      description: 'Válvula de admisión en aleación de titanio OEM de alta resistencia térmica.',
      reference_usd: 92.0,
      offers: [
        {
          workshop: enduroEscazu,
          price_usd: 98.0,
          stock_qty: 6,
          availability_type: AVAILABILITY_TYPES.PEDIDO_LOCAL,
          delivery_days: 4,
          warranty_days: 60,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: husqMoto.id,
      model_3d_id: assets.suspension.id,
      mesh_node_id: 'mesh_wp_xplor_seal_kit',
      system_name: 'Suspensión WP/KYB',
      oem_code: '77704083010',
      superseded_by_code: null,
      name: 'Kit Sellos Horquilla WP XPLOR 48mm',
      description: 'Kit original SKF/WP de retenes y guardapolvos 48mm para suspensión XPLOR.',
      reference_usd: 64.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 69.0,
          stock_qty: 7,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 45,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: gasgasMoto.id,
      model_3d_id: assets.motor.id,
      mesh_node_id: 'mesh_gasgas_water_pump',
      system_name: 'Motor y Cilindro',
      oem_code: '55435001000',
      superseded_by_code: null,
      name: 'Bomba de Agua Completa',
      description: 'Conjunto impulsor, eje y sellos de bomba de agua OEM GasGas/KTM 300.',
      reference_usd: 132.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 139.0,
          stock_qty: 2,
          availability_type: AVAILABILITY_TYPES.IMPORTACION,
          delivery_days: 8,
          warranty_days: 90,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: yamahaMoto.id,
      model_3d_id: assets.motor.id,
      mesh_node_id: 'mesh_yz250f_piston_std',
      system_name: 'Motor y Cilindro',
      oem_code: '1SL-11631-00-00',
      superseded_by_code: null,
      name: 'Pistón Forjado Std',
      description: 'Pistón forjado medida estándar OEM Yamaha YZ250F con pasador DLC.',
      reference_usd: 168.0,
      offers: [
        {
          workshop: enduroEscazu,
          price_usd: 174.0,
          stock_qty: 3,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 90,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        },
      ],
    },
    {
      motorcycle_id: husqMoto.id,
      model_3d_id: assets.transmision.id,
      mesh_node_id: 'mesh_husq_rear_sprocket_50t',
      system_name: 'Transmisión y Embrague',
      oem_code: '79010051000',
      superseded_by_code: null,
      name: 'Corona Trasera 50T Aluminio/Acero',
      description: 'Sprocket trasero bimodal 50 dientes OEM Husqvarna/KTM anodizado.',
      reference_usd: 78.0,
      offers: [
        {
          workshop: motoAsap,
          price_usd: 82.0,
          stock_qty: 4,
          availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
          delivery_days: 1,
          warranty_days: 60,
          moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
        },
      ],
    },
    {
      motorcycle_id: ktmMoto.id,
      model_3d_id: assets.motor.id,
      mesh_node_id: 'mesh_ktm300_tpi_injector',
      system_name: 'Motor y Cilindro',
      oem_code: '55407088000',
      superseded_by_code: null,
      name: 'Inyector TPI Transfer Port',
      description: 'Inyector electrónico original KTM para puertos de transferencia TPI.',
      reference_usd: 185.0,
      offers: [
        {
          workshop: enduroEscazu,
          price_usd: 199.0,
          stock_qty: 2,
          availability_type: AVAILABILITY_TYPES.IMPORTACION,
          delivery_days: 10,
          warranty_days: 90,
          moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
        },
      ],
    },
  ];

  const partsMap = {};
  let offersCount = 0;

  for (const spec of partsSpec) {
    const { offers, ...partData } = spec;
    const [part] = await OemPart.findOrCreate({
      where: {
        motorcycle_id: partData.motorcycle_id,
        oem_code: partData.oem_code,
      },
      defaults: {
        ...partData,
        verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
      },
    });
    partsMap[partData.oem_code] = part;

    for (const offer of offers) {
      await WorkshopInventory.findOrCreate({
        where: {
          workshop_id: offer.workshop.id,
          oem_part_id: part.id,
        },
        defaults: {
          workshop_id: offer.workshop.id,
          oem_part_id: part.id,
          price_usd: offer.price_usd,
          price_crc: Math.round(offer.price_usd * SEED_EXCHANGE_RATE * 100) / 100,
          stock_qty: offer.stock_qty,
          availability_type: offer.availability_type,
          delivery_days: offer.delivery_days,
          warranty_days: offer.warranty_days,
          evidence_url: `/uploads/evidences/seed-${partData.oem_code.toLowerCase()}.pdf`,
          moderation_status: offer.moderation_status,
          moderation_notes:
            offer.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION
              ? 'Verificado en producción con respaldo de distribuidor oficial.'
              : 'Pendiente de moderación administrativa para salida a producción.',
        },
      });
      offersCount += 1;
    }
  }

  return { partsMap, offersCount };
}

async function seedMaintenanceKits(catalogCtx, partsMap) {
  const { ktmMoto, yamahaMoto, husqMoto } = catalogCtx;

  const kitsSpec = [
    {
      motorcycle_id: ktmMoto.id,
      name: 'Kit Servicio Top-End KTM 300',
      interval_label: 'Cada 60-80 horas',
      description: 'Incluye Sensor TPS, Inyector TPI Transfer Port y Kit Discos Embrague OEM.',
      oem_part_ids: [
        partsMap['55430038000'].id,
        partsMap['55407088000'].id,
        partsMap['79632011000'].id,
      ],
    },
    {
      motorcycle_id: yamahaMoto.id,
      name: 'Kit Cambio Aceite y Filtros YZ250F',
      interval_label: 'Cada 5-10 horas',
      description: 'Mantenimiento preventivo de motor 4T con Filtro de Aceite, Pistón Forjado Std y Cilindro Nikasil.',
      oem_part_ids: [
        partsMap['5D3-13440-09-00'].id,
        partsMap['1SL-11631-00-00'].id,
        partsMap['5TA-11311-00-00'].id,
      ],
    },
    {
      motorcycle_id: husqMoto.id,
      name: 'Kit Mantenimiento Suspensión y Frenos',
      interval_label: 'Cada 40 horas Enduro',
      description: 'Kit combinado de sellos WP XPLOR 48mm y Disco de Freno Delantero 260mm.',
      oem_part_ids: [
        partsMap['77704083010'].id,
        partsMap['79013060000'].id,
      ],
    },
  ];

  for (const spec of kitsSpec) {
    await MaintenanceKit.findOrCreate({
      where: {
        motorcycle_id: spec.motorcycle_id,
        name: spec.name,
      },
      defaults: { ...spec, is_active: true },
    });
  }
}

async function seedHistoricalOperations(usersMap, workshops, catalogCtx, partsMap) {
  const buyer = usersMap['daniel@apexcr.com'];
  const admin = usersMap['admin@apexcr.com'];
  const { motoAsap, enduroEscazu } = workshops;
  const { ktmMoto } = catalogCtx;

  // 1 Solicitud de pieza no publicada con 2 cotizaciones competitivas
  const [partRequest] = await PartRequest.findOrCreate({
    where: {
      buyer_id: buyer.id,
      motorcycle_id: ktmMoto.id,
      part_name: 'Kit Orings y Mangueras Bomba Combustible TPI',
    },
    defaults: {
      buyer_id: buyer.id,
      motorcycle_id: ktmMoto.id,
      requested_oem_code: '79707088050',
      part_name: 'Kit Orings y Mangueras Bomba Combustible TPI',
      description: 'Reemplazo preventivo de conectores rápidos y sellos del tanque TPI.',
      urgency: PART_REQUEST_URGENCIES.IMPORTACION,
      evidence_url: '/uploads/evidences/seed-tpi-fuel-hose.jpg',
      status: PART_REQUEST_STATUSES.COTIZADA,
    },
  });

  await WorkshopQuote.findOrCreate({
    where: { request_id: partRequest.id, workshop_id: motoAsap.id },
    defaults: {
      request_id: partRequest.id,
      workshop_id: motoAsap.id,
      price_usd: 74.0,
      price_crc: Math.round(74.0 * SEED_EXCHANGE_RATE * 100) / 100,
      delivery_days: 7,
      warranty_days: 60,
      originality_declared: true,
      status: QUOTE_STATUSES.ENVIADA,
    },
  });

  await WorkshopQuote.findOrCreate({
    where: { request_id: partRequest.id, workshop_id: enduroEscazu.id },
    defaults: {
      request_id: partRequest.id,
      workshop_id: enduroEscazu.id,
      price_usd: 79.5,
      price_crc: Math.round(79.5 * SEED_EXCHANGE_RATE * 100) / 100,
      delivery_days: 5,
      warranty_days: 90,
      originality_declared: true,
      status: QUOTE_STATUSES.ENVIADA,
    },
  });

  // Orden 1: Completada por contacto_directo
  const [directOrder] = await Order.findOrCreate({
    where: { order_code: 'APEX-SEED-2026-0001' },
    defaults: {
      order_code: 'APEX-SEED-2026-0001',
      buyer_id: buyer.id,
      workshop_id: motoAsap.id,
      oem_part_id: partsMap['55430038000'].id,
      quote_id: null,
      acquisition_mode: ACQUISITION_MODES.CONTACTO_DIRECTO,
      part_price_usd: 158.0,
      freight_usd: 0.0,
      customs_usd: 0.0,
      delivery_usd: 0.0,
      total_usd: 158.0,
      total_crc: 81022.4,
      exchange_rate_used: SEED_EXCHANGE_RATE,
      status: ORDER_STATUSES.ENTREGADA,
    },
  });

  await OrderTrackingEvent.findOrCreate({
    where: { order_id: directOrder.id, milestone: ORDER_STATUSES.ENTREGADA },
    defaults: {
      order_id: directOrder.id,
      milestone: ORDER_STATUSES.ENTREGADA,
      description: 'Repuesto retirado en sede MotoASAP Curridabat con factura OEM.',
      location: 'Curridabat, San José, CR',
      updated_by: usersMap['taller@motoasap.cr'].id,
      event_date: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    },
  });

  // Orden 2: Activa en logistica_integral con 4 hitos
  const [logisticsOrder] = await Order.findOrCreate({
    where: { order_code: 'APEX-SEED-2026-0002' },
    defaults: {
      order_code: 'APEX-SEED-2026-0002',
      buyer_id: buyer.id,
      workshop_id: enduroEscazu.id,
      oem_part_id: partsMap['5XC-2580T-G0-00'].id,
      quote_id: null,
      acquisition_mode: ACQUISITION_MODES.LOGISTICA_INTEGRAL,
      part_price_usd: 305.0,
      freight_usd: 28.0,
      customs_usd: 92.6,
      delivery_usd: 8.0,
      total_usd: 433.6,
      total_crc: 222350.08,
      exchange_rate_used: SEED_EXCHANGE_RATE,
      status: ORDER_STATUSES.ADUANA_CR,
    },
  });

  const milestonesSpec = [
    {
      milestone: ORDER_STATUSES.CONFIRMADA,
      description: 'Orden confirmada bajo Logística Integral Puerta a Puerta.',
      location: 'Plataforma APEX OEM CR',
      offsetDays: 4,
    },
    {
      milestone: ORDER_STATUSES.DESPACHO_ORIGEN,
      description: 'Despacho desde centro OEM autorizado en Miami, FL.',
      location: 'Miami, FL, USA',
      offsetDays: 3,
    },
    {
      milestone: ORDER_STATUSES.TRANSITO_AEREO,
      description: 'Carga aérea en ruta hacia Aeropuerto Juan Santamaría (SJO).',
      location: 'Tránsito Aéreo Internacional',
      offsetDays: 2,
    },
    {
      milestone: ORDER_STATUSES.ADUANA_CR,
      description: 'Arribo a almacén fiscal en Costa Rica para gestión DUA aduanal.',
      location: 'Aduana Santamaría, Alajuela, CR',
      offsetDays: 1,
    },
  ];

  for (const m of milestonesSpec) {
    await OrderTrackingEvent.findOrCreate({
      where: { order_id: logisticsOrder.id, milestone: m.milestone },
      defaults: {
        order_id: logisticsOrder.id,
        milestone: m.milestone,
        description: m.description,
        location: m.location,
        updated_by: admin.id,
        event_date: new Date(Date.now() - m.offsetDays * 24 * 60 * 60 * 1000),
      },
    });
  }

  // 1 Reclamo de garantía abierto
  await WarrantyClaim.findOrCreate({
    where: {
      order_id: directOrder.id,
      reason: 'Lectura intermitente de voltaje TPS en ralentí',
    },
    defaults: {
      order_id: directOrder.id,
      buyer_id: buyer.id,
      workshop_id: motoAsap.id,
      reason: 'Lectura intermitente de voltaje TPS en ralentí',
      description:
        'Tras instalación y calibración en cuerpo de aceleración, el escáner presenta variación de 0.12V en frío.',
      evidence_url: '/uploads/evidences/seed-tps-diagnostic.png',
      status: WARRANTY_STATUSES.ABIERTO,
      resolution_notes: null,
    },
  });

  // Wishlist inicial
  await WishlistAlert.findOrCreate({
    where: { user_id: buyer.id, oem_part_id: partsMap['79013060000'].id },
    defaults: {
      user_id: buyer.id,
      oem_part_id: partsMap['79013060000'].id,
      target_price_usd: 120.0,
      notify_local_stock: true,
      is_triggered: false,
    },
  });

  await WishlistAlert.findOrCreate({
    where: { user_id: buyer.id, oem_part_id: partsMap['5TA-11311-00-00'].id },
    defaults: {
      user_id: buyer.id,
      oem_part_id: partsMap['5TA-11311-00-00'].id,
      target_price_usd: 550.0,
      notify_local_stock: true,
      is_triggered: true,
      last_notified_at: new Date(),
    },
  });

  // Registros iniciales de IA y Auditoría
  const existingAiCount = await AiExecutionLog.count();
  if (existingAiCount === 0) {
    await AiExecutionLog.create({
      agent_number: 8,
      agent_name: 'Asistente Conversacional con RAG Técnico y de Políticas',
      user_id: buyer.id,
      user_role: USER_ROLES.COMPRADOR,
      sanitized_input: JSON.stringify({ question: 'Política de garantía OEM vigente' }),
      output_summary: 'Respuesta fundamentada con [Fuente: Política de Garantía OEM v1.4].',
      sources_cited: ['[Fuente: Política de Garantía OEM v1.4]'],
      latency_ms: 14,
      status: AI_EXECUTION_STATUSES.EXITOSO,
    });
  }

  const existingSeedAudit = await AuditLog.findOne({
    where: { action: 'SEED_INITIAL_ECOSYSTEM_LOADED', entity_type: 'System' },
  });
  if (!existingSeedAudit) {
    await AuditLog.create({
      actor_id: admin.id,
      actor_role: USER_ROLES.ADMIN,
      action: 'SEED_INITIAL_ECOSYSTEM_LOADED',
      entity_type: 'System',
      entity_id: 'apex_oem_cr',
      details: { environment: 'seed', country: 'CR' },
    });
  }
}

async function seedInitialExchangeRate() {
  const today = new Date().toISOString().slice(0, 10);
  const [rate] = await ExchangeRateLog.findOrCreate({
    where: {
      currency: 'USD',
      effective_date: today,
      source: 'BCCR',
    },
    defaults: {
      currency: 'USD',
      buy_rate: 506.4,
      sell_rate: SEED_EXCHANGE_RATE,
      effective_date: today,
      source: 'BCCR',
      status: 'seed',
    },
  });

  return rate;
}

export async function runInitialSeed({ sync = true } = {}) {
  await connectDatabase({ sync });

  const usersMap = await seedUsers();
  const policies = await seedLegalPoliciesAndConsents(usersMap);
  const workshops = await seedWorkshops(usersMap);
  const catalogCtx = await seedCatalogGarageAnd3D(usersMap['daniel@apexcr.com']);
  const { partsMap, offersCount } = await seedPartsAndInventory(catalogCtx, workshops);
  await seedMaintenanceKits(catalogCtx, partsMap);
  const exchangeRate = await seedInitialExchangeRate();
  await seedHistoricalOperations(usersMap, workshops, catalogCtx, partsMap);

  return {
    usersCount: Object.keys(usersMap).length,
    policiesCount: policies.length,
    workshopsCount: 3,
    motorcyclesCount: Object.keys(catalogCtx.vehicles).length,
    partsCount: Object.keys(partsMap).length,
    inventoryOffersCount: offersCount,
    maintenanceKitsCount: 3,
    exchangeRate: {
      buy: Number(exchangeRate.buy_rate),
      sell: Number(exchangeRate.sell_rate),
      effective_date: exchangeRate.effective_date,
    },
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  runInitialSeed({ sync: true })
    .then((summary) => {
      console.log('[Seed] Carga inicial completada exitosamente:', JSON.stringify(summary, null, 2));
      return sequelize.close();
    })
    .then(() => {
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[Seed] Error ejecutando el seeder inicial:', error.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar cierre si nunca abrió
      }
      process.exit(1);
    });
}
