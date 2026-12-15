import crypto from 'node:crypto';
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
  Role,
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
  CrmLead,
} from '../models/index.js';
import { ROLE_DEFINITIONS } from '../models/Role.js';
import { seedMassiveOemCatalog } from './massiveOemCatalogSeeder.js';
import { seedSealAndOringCatalog } from './sealAndOringCatalogSeeder.js';
import { seedMotorHoursAndHardware } from './motorHoursAndHardwareSeeder.js';
import { seedLoyaltyAndAgreements } from './loyaltyAndAgreementsSeeder.js';
import { seedOemCatalog } from './seedOemCatalog.js';
import { getMotoImageUrl, getPartImageUrl } from './imageManifest.js';

const SALT_ROUNDS = 10;
const SEED_EXCHANGE_RATE = 512.8;

function resolveSeedPassword(explicitPassword, envKey, devFallback) {
  const fromArg = String(explicitPassword || '').trim();
  if (fromArg) return fromArg;
  const fromEnv = String(process.env[envKey] || '').trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === 'production') {
    // En producción genera clave aleatoria fuerte si no fue definida por variable de entorno
    return crypto.randomBytes(24).toString('hex');
  }
  return devFallback;
}

async function seedRoles() {
  const rolesMap = {};
  for (const def of ROLE_DEFINITIONS) {
    const [roleRow] = await Role.findOrCreate({
      where: { code: def.code },
      defaults: def,
    });
    rolesMap[def.code] = roleRow;
  }
  return rolesMap;
}

async function seedUsers(seedPasswords = {}, rolesMap = {}) {
  const adminPassword = resolveSeedPassword(seedPasswords.admin, 'SEED_ADMIN_PASSWORD', 'Admin1234!');
  const auditorPassword = resolveSeedPassword(
    seedPasswords.auditor,
    'SEED_AUDITOR_PASSWORD',
    'Auditor1234!'
  );
  const workshopPassword = resolveSeedPassword(
    seedPasswords.workshop,
    'SEED_WORKSHOP_PASSWORD',
    'Taller1234!'
  );
  const buyerPassword = resolveSeedPassword(
    seedPasswords.buyer,
    'SEED_BUYER_PASSWORD',
    'Comprador1234!'
  );

  const usersSpec = [
    {
      email: 'admin@apexcr.com',
      full_name: 'Administrador APEX OEM CR',
      phone: '+506 2200-1000',
      plainPassword: adminPassword,
      role: USER_ROLES.ADMIN,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'auditor@apexcr.com',
      full_name: 'Auditor Legal y Cumplimiento',
      phone: '+506 2200-2000',
      plainPassword: auditorPassword,
      role: USER_ROLES.AUDITOR,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'taller@motoasap.cr',
      full_name: 'Encargado MotoASAP Performance CR',
      phone: '+506 2272-4500',
      plainPassword: workshopPassword,
      role: USER_ROLES.COLABORADOR,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'ventas@endurocr.cr',
      full_name: 'Gerencia Enduro & MX Parts Escazú',
      phone: '+506 2289-7100',
      plainPassword: workshopPassword,
      role: USER_ROLES.COLABORADOR,
      status: USER_STATUSES.ACTIVO,
    },
    {
      email: 'solicitud@tallerheredia.cr',
      full_name: 'Representante Precision Moto Heredia',
      phone: '+506 2239-8420',
      plainPassword: workshopPassword,
      role: USER_ROLES.COLABORADOR,
      status: USER_STATUSES.PENDIENTE,
    },
    {
      email: 'daniel@apexcr.com',
      full_name: 'Daniel Ortega',
      phone: '+506 8845-2210',
      plainPassword: buyerPassword,
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
    },
  ];

  const seededUsers = {};
  for (const spec of usersSpec) {
    const roleId = rolesMap[spec.role]?.id ?? null;
    const existing = await User.findOne({ where: { email: spec.email } });
    if (existing) {
      if (roleId && !existing.role_id) {
        await existing.update({ role_id: roleId });
      }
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
        role_id: roleId,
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
        'APEX OEM CR cumple la Ley N.° 8968 de Costa Rica y el Decreto N.° 37554-JP (PRODHAB). ' +
        '1) Categorías de datos recopilados: identidad (nombre completo, correo, hash contraseña bcrypt, google_id opcional), contacto y entrega (+506, provincia, cantón, distrito, notas, además de cédula national_id y señas exactas exact_address cifradas en reposo con AES-256-GCM y llave HKDF-SHA256 derivada de DATA_ENCRYPTION_KEY), garaje (UserGarage con VIN opcional) y telemetría de horómetro (HourMeterDevice y MotorHourReading). ' +
        '2) Transferencia y procesamiento con terceros: las consultas analíticas hacia proveedores externos de IA (OpenRouter, DeepSeek y OpenAI) aplican redacción previa de PII eliminando correos, teléfonos +506, cédulas y direcciones exactas; se integran APIs oficiales sin compartir PII de compra (BCCR para tasa USD/CRC, NHTSA vPIC para catálogo de motos, Ministerio de Hacienda y Registro Civil TSE bajo sesión JWT autenticada). ' +
        '3) Plazos de conservación y retención legal tributaria: los registros de cuenta se conservan mientras permanezca activa o hasta solicitud de supresión; las órdenes y transacciones tributarias se preservan por el plazo mínimo legal (5 años) manteniendo integridad referencial contable sin datos personales. Si existen órdenes en tránsito o reclamos de garantía abiertos, aplica estado retenido_legal temporal. ' +
        '4) Derechos ARCO: los titulares ejercen Acceso, Rectificación, Cancelación (verificando contraseña actual con bcrypt.compare y notificación al correo original previo a la anonimización) y Oposición desde Mi Perfil y Privacidad.',
      is_active: true,
    },
    {
      policy_type: LEGAL_POLICY_TYPES.TERMINOS,
      version: 'v2.0',
      title: 'Términos y Condiciones de Uso, IA y Supervisión Humana APEX OEM CR',
      content:
        'APEX OEM CR conecta compradores de motocicletas especializadas MX/Enduro con talleres autorizados y proveedores OEM verificados en Costa Rica bajo modalidad Contacto Directo o Logística Integral con cálculo determinista en USD/CRC (tasa oficial BCCR, IVA 13% y arancel). ' +
        'Uso de los 17 agentes de IA: los 17 módulos especializados operan bajo arquitectura determinista_con_llm (proveedor por defecto OpenRouter sobre datos estructurados reales de MySQL) para búsqueda OEM, compatibilidad de garaje, visor 3D, comparativa de ofertas, kits, moderación, RAG normativo, garantías, reportes ejecutivos, conciliación BCCR, cumplimiento Ley 8968, precios y compras complementarias (12% cliente frecuente con 3+ pedidos). ' +
        'Límites de responsabilidad y supervisión humana obligatoria (human-in-the-loop): ningún agente de IA sustituye el criterio mecánico profesional ni ejecuta unilateralmente decisiones de alto impacto; la aprobación de talleres e inventario exige decisión de Administrador humano, los reclamos WarrantyClaim devuelven siempre auto_closed=false para resolución administrativa, las anomalías de horómetro bloquean sobrescritura (HTTP 409) hasta confirmación humana y toda baja ARCO valida retención legal.',
      is_active: true,
    },
    {
      policy_type: LEGAL_POLICY_TYPES.GARANTIA,
      version: 'v1.4',
      title: 'Política de Garantía y Originalidad de Repuestos OEM',
      content:
        'Los repuestos OEM publicados por talleres aprobados cuentan con declaración de originalidad, trazabilidad documental y cobertura mínima según los días de garantía declarados en cada oferta (resolución final aprobada siempre por Administrador humano).',
      is_active: true,
    },
    {
      policy_type: LEGAL_POLICY_TYPES.LOGISTICA,
      version: 'v1.2',
      title: 'Política de Logística Integral, Aduanas CR y Tipo de Cambio',
      content:
        'Las órdenes bajo modalidad logística integral incluyen desglose transparente de flete internacional, impuestos aduanales en Costa Rica (IVA 13% y arancel), entrega local y tipo de cambio oficial de referencia del BCCR con trazabilidad de hitos inmutable.',
      is_active: true,
    },
  ];

  const policies = [];
  for (const spec of policiesSpec) {
    const [policy, created] = await LegalPolicy.findOrCreate({
      where: {
        policy_type: spec.policy_type,
        version: spec.version,
      },
      defaults: spec,
    });
    if (!created && (policy.content !== spec.content || policy.title !== spec.title || !policy.is_active)) {
      await policy.update({
        title: spec.title,
        content: spec.content,
        is_active: true,
      });
    }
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
    { brand: 'Yamaha', model: 'YZ450F', year: 2024, version: 'Monster Energy Edition', engine_cc: 450, category: 'Motocross' },
    { brand: 'Suzuki', model: 'RM-Z450', year: 2024, version: 'Doble Viga Aluminio', engine_cc: 450, category: 'Motocross' },
    { brand: 'Beta', model: 'RR 300 Racing', year: 2024, version: 'Suspensión Kayaba AOS', engine_cc: 300, category: 'Enduro' },
    { brand: 'Sherco', model: '300 SE Factory', year: 2024, version: 'Válvula Electrónica + Brembo', engine_cc: 300, category: 'Enduro' },
  ];

  const vehicles = {};
  for (const spec of vehiclesSpec) {
    const imageUrl = getMotoImageUrl(spec.brand, spec.model);
    let moto = await MotorcycleCatalog.findOne({
      where: {
        brand: spec.brand,
        model: spec.model,
      },
    });
    if (!moto) {
      [moto] = await MotorcycleCatalog.findOrCreate({
        where: {
          brand: spec.brand,
          model: spec.model,
          year: spec.year,
          version: spec.version,
        },
        defaults: {
          ...spec,
          image_url: imageUrl,
        },
      });
    } else if (!moto.image_url) {
      await moto.update({ image_url: imageUrl });
    }
    vehicles[`${spec.brand}_${spec.model}`] = moto;
  }

  const ktmMoto = vehicles['KTM_300 EXC TPI'];
  const yamahaMoto = vehicles['Yamaha_YZ250F'];
  const yamaha450Moto = vehicles['Yamaha_YZ450F'];
  const husqMoto = vehicles['Husqvarna_FE 350'];
  const hondaMoto = vehicles['Honda_CRF450R'];
  const kawasakiMoto = vehicles['Kawasaki_KX250'];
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

  // Modelos 3D (.glb) por sistema mecánico y vehículo principal
  const assetsSpec = [
    ...(yamaha450Moto
      ? [
          {
            key: 'yamaha_yz450f_full',
            motorcycle_id: yamaha450Moto.id,
            system_name: 'Motocicleta Completa OEM',
            glb_url: '/models/Yamaha_YZ_450F.glb',
            version: '2.0.0',
          },
        ]
      : []),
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

  return { vehicles, ktmMoto, yamahaMoto, husqMoto, hondaMoto, kawasakiMoto, gasgasMoto, assets };
}

async function seedPartsAndInventory(catalogCtx, workshops) {
  const { ktmMoto, yamahaMoto, husqMoto, hondaMoto, kawasakiMoto, gasgasMoto, assets } = catalogCtx;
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
    const partImageUrl = getPartImageUrl(partData.system_name, partData.name);
    const [part] = await OemPart.findOrCreate({
      where: {
        motorcycle_id: partData.motorcycle_id,
        oem_code: partData.oem_code,
      },
      defaults: {
        ...partData,
        verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
        image_url: partImageUrl,
      },
    });
    if (!part.image_url) {
      await part.update({ image_url: partImageUrl });
    }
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

  // Enriquecimiento del catálogo maestro con repuestos OEM reales (total >= 35 registros)
  const enrichedOemPartsSpec = [
    // Yamaha YZ250F / WR
    {
      motorcycle_id: yamahaMoto.id,
      system_name: 'Motor',
      oem_code: 'B2W-11311-00-00',
      name: 'Cilindro Oficial Culata Invertida YZ250F',
      description: 'Cilindro de aleación de aluminio con tratamiento Nikasil OEM Yamaha serie B2W.',
      reference_usd: 575.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 8,
    },
    {
      motorcycle_id: yamahaMoto.id,
      system_name: 'Motor',
      oem_code: '5XC-14451-00-00',
      name: 'Elemento Filtro de Aire Espuma Doble Etapa',
      description: 'Elemento filtrante OEM Yamaha diseñado para admisión superior sin restricción.',
      reference_usd: 28.5,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: yamahaMoto.id,
      system_name: 'Transmisión',
      oem_code: 'B7B-16321-00-00',
      name: 'Juego Discos de Fricción Embrague YZ250F',
      description: 'Discos de fricción OEM Yamaha tratados térmicamente para motocross.',
      reference_usd: 112.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: yamahaMoto.id,
      system_name: 'Suspensión',
      oem_code: 'B7B-23145-00-00',
      name: 'Kit Retenes de Horquilla KYB SSS 48mm',
      description: 'Sellos de aceite y guardapolvos originales KYB/Yamaha para horquilla invertida.',
      reference_usd: 46.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: yamahaMoto.id,
      system_name: 'Eléctrico',
      oem_code: 'B7B-85510-00-00',
      name: 'Estator Magneto de Encendido YZ250F',
      description: 'Conjunto estator OEM Yamaha para generación eléctrica e inyección EFI.',
      reference_usd: 235.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 7,
    },
    {
      motorcycle_id: yamahaMoto.id,
      system_name: 'Frenos',
      oem_code: '5XC-2582W-00-00',
      name: 'Disco Freno Trasero 245mm Yamaha OEM',
      description: 'Disco sólido trasero acero inoxidable OEM Yamaha YZ/WR.',
      reference_usd: 110.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    // Honda CRF450R
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Motor',
      oem_code: '15410-MEN-A01',
      name: 'Filtro de Aceite OEM Honda CRF450R',
      description: 'Elemento filtrante original Honda HRC para lubricación de alta presión.',
      reference_usd: 11.5,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Motor',
      oem_code: '13101-MKE-A70',
      name: 'Pistón OEM Std Honda CRF450R',
      description: 'Pistón forjado original Honda 96mm para cámara de combustión Unicam.',
      reference_usd: 179.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 4,
    },
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Frenos',
      oem_code: '06455-KRN-405',
      name: 'Pastillas Freno Delantero Honda CRF',
      description: 'Juego de pastillas sinterizadas OEM Honda/Nissin de alto mordiente.',
      reference_usd: 48.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Frenos',
      oem_code: '45120-MKE-A01',
      name: 'Disco Freno Delantero 260mm CRF450R',
      description: 'Disco flotante delantero OEM Honda Wave de disipación rápida.',
      reference_usd: 138.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 7,
    },
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Suspensión',
      oem_code: '51490-MKE-A01',
      name: 'Kit Sellos y Guardapolvos Horquilla Showa 49mm',
      description: 'Juego completo de retenes originales Showa para suspensión delantera CRF.',
      reference_usd: 54.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Transmisión',
      oem_code: '22201-MKE-A00',
      name: 'Discos Fricción Embrague CRF450R',
      description: 'Placas de fricción originales Honda para embrague hidráulico.',
      reference_usd: 118.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 3,
    },
    {
      motorcycle_id: hondaMoto.id,
      system_name: 'Eléctrico',
      oem_code: '31120-MKE-A71',
      name: 'Estator Alternador OEM Honda CRF450R',
      description: 'Bobinado estator de encendido original Honda PGM-FI.',
      reference_usd: 248.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 8,
    },
    // KTM 300 EXC TPI
    {
      motorcycle_id: ktmMoto.id,
      system_name: 'Motor',
      oem_code: '55430007000I',
      name: 'Kit Pistón Grado I KTM 300 EXC TPI',
      description: 'Kit completo con pistón Elko/OEM KTM, dos anillos, bulón y circlips.',
      reference_usd: 245.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: ktmMoto.id,
      system_name: 'Frenos',
      oem_code: '79013030000',
      name: 'Pastillas Freno Delantero Brembo Sinterizadas',
      description: 'Pastillas delanteras originales Brembo/KTM para enduro húmedo y barro.',
      reference_usd: 52.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: ktmMoto.id,
      system_name: 'Suspensión',
      oem_code: '48601799S1',
      name: 'Resorte Horquilla WP XPLOR 4.4 N/mm',
      description: 'Par de resortes calibrados WP Suspension OEM para terreno técnico enduro.',
      reference_usd: 142.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 4,
    },
    {
      motorcycle_id: ktmMoto.id,
      system_name: 'Eléctrico',
      oem_code: '55440001000',
      name: 'Motor de Arranque Eléctrico KTM 300',
      description: 'Motor de arranque original Mitsuba/KTM de alto torque para 250/300 2T.',
      reference_usd: 289.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    // Kawasaki KX250
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Motor',
      oem_code: '11005-0688',
      name: 'Cilindro Electrofusionado Kawasaki KX250',
      description: 'Cilindro OEM Kawasaki KX250 con revestimiento compuesto de níquel.',
      reference_usd: 590.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 9,
    },
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Motor',
      oem_code: '13001-0798',
      name: 'Pistón Std OEM Kawasaki KX250',
      description: 'Pistón bridged-box original Kawasaki de competición 4 tiempos.',
      reference_usd: 164.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 4,
    },
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Motor',
      oem_code: '52010-1053',
      name: 'Filtro de Aceite OEM Kawasaki KX250',
      description: 'Cartucho filtrante de aceite genuino Kawasaki Heavy Industries.',
      reference_usd: 12.8,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Frenos',
      oem_code: '41080-0687',
      name: 'Disco Freno Delantero Pétalo 270mm KX250',
      description: 'Disco sobredimensionado Braking OEM Kawasaki de 270 mm.',
      reference_usd: 149.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Suspensión',
      oem_code: '92049-0797',
      name: 'Kit Retenes Horquilla KYB 48mm KX250',
      description: 'Juego de retenes OEM Kawasaki/KYB resistentes a fricción y polvo.',
      reference_usd: 49.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Transmisión',
      oem_code: '13088-0591',
      name: 'Placas de Fricción Embrague KX250',
      description: 'Juego de discos de embrague OEM Kawasaki con especificación de fábrica.',
      reference_usd: 108.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 3,
    },
    {
      motorcycle_id: kawasakiMoto.id,
      system_name: 'Eléctrico',
      oem_code: '21003-0185',
      name: 'Estator de Encendido KX250 EFI',
      description: 'Generador estator original Kawasaki para sistema dual injector.',
      reference_usd: 228.0,
      defaultWorkshop: enduroEscazu,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 8,
    },
    // Husqvarna FE 350
    {
      motorcycle_id: husqMoto.id,
      system_name: 'Motor',
      oem_code: '79236034000',
      name: 'Cadena Distribución Motor FE 350',
      description: 'Cadena de distribución silenciosa OEM Husqvarna DOHC 350cc.',
      reference_usd: 84.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: husqMoto.id,
      system_name: 'Motor',
      oem_code: '79238015000',
      name: 'Filtro de Aceite OEM Husqvarna 350',
      description: 'Elemento filtrante original con malla sintética para servicio de 15 horas.',
      reference_usd: 13.5,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: husqMoto.id,
      system_name: 'Frenos',
      oem_code: '79013090000',
      name: 'Pastillas Freno Trasero Brembo Husqvarna',
      description: 'Juego trasero OEM Brembo/Husqvarna para pinza flotante.',
      reference_usd: 46.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: husqMoto.id,
      system_name: 'Eléctrico',
      oem_code: '79240001000',
      name: 'Regulador de Voltaje / Rectificador OEM',
      description: 'Módulo regulador-rectificador OEM Husqvarna FE para carga de batería.',
      reference_usd: 126.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 4,
    },
    {
      motorcycle_id: husqMoto.id,
      system_name: 'Transmisión',
      oem_code: '79232016000',
      name: 'Cilindro Esclavo Embrague Hidráulico',
      description: 'Actuador hidráulico Brembo OEM para sistema de embrague FE 350.',
      reference_usd: 156.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 7,
    },
    // GasGas EC 300
    {
      motorcycle_id: gasgasMoto.id,
      system_name: 'Motor',
      oem_code: '55430030000',
      name: 'Kit Empaques Top-End GasGas EC 300',
      description: 'Juego completo de empaques y o-rings de culata y cilindro OEM GasGas.',
      reference_usd: 68.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: gasgasMoto.id,
      system_name: 'Frenos',
      oem_code: 'A54013060000',
      name: 'Disco Freno Delantero Braktec 260mm EC 300',
      description: 'Rotor de freno delantero OEM GasGas Enduro de acero templado.',
      reference_usd: 122.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: gasgasMoto.id,
      system_name: 'Transmisión',
      oem_code: '50310051048',
      name: 'Piñón de Ataque Delantero 13T CNC',
      description: 'Piñón de salida 13 dientes acero endurecido OEM GasGas EC 300.',
      reference_usd: 32.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.INMEDIATO_CR,
      deliveryDays: 1,
    },
    {
      motorcycle_id: gasgasMoto.id,
      system_name: 'Suspensión',
      oem_code: '50181503000',
      name: 'Kit Reparación Bieleta y Basculante EC 300',
      description: 'Rodamientos de agujas, bujes y retenes originales para bieleta GasGas.',
      reference_usd: 114.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.PEDIDO_LOCAL,
      deliveryDays: 5,
    },
    {
      motorcycle_id: gasgasMoto.id,
      system_name: 'Eléctrico',
      oem_code: '55439004000',
      name: 'Estator Encendido Inyección 2T GasGas EC 300',
      description: 'Conjunto bobina estator 12V OEM GasGas para arranque e inyección.',
      reference_usd: 219.0,
      defaultWorkshop: motoAsap,
      availability: AVAILABILITY_TYPES.IMPORTACION,
      deliveryDays: 8,
    },
  ];

  const bulkPartRows = enrichedOemPartsSpec.map((item) => ({
    motorcycle_id: item.motorcycle_id,
    model_3d_id: null,
    mesh_node_id: null,
    system_name: item.system_name,
    oem_code: item.oem_code,
    superseded_by_code: null,
    name: item.name,
    description: item.description,
    verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
    reference_usd: item.reference_usd,
    image_url: getPartImageUrl(item.system_name, item.name),
  }));

  await OemPart.bulkCreate(bulkPartRows, { ignoreDuplicates: true });

  const allParts = await OemPart.findAll();
  for (const part of allParts) {
    partsMap[part.oem_code] = part;
  }

  const existingOffers = await WorkshopInventory.findAll({
    attributes: ['workshop_id', 'oem_part_id'],
  });
  const existingOfferKeys = new Set(
    existingOffers.map((row) => `${row.workshop_id}::${row.oem_part_id}`)
  );

  const missingInventoryRows = [];
  for (const spec of enrichedOemPartsSpec) {
    const partRecord = partsMap[spec.oem_code];
    if (!partRecord || !spec.defaultWorkshop) continue;
    const key = `${spec.defaultWorkshop.id}::${partRecord.id}`;
    if (existingOfferKeys.has(key)) continue;

    existingOfferKeys.add(key);
    const offerUsd = Math.round(spec.reference_usd * 1.04 * 100) / 100;
    missingInventoryRows.push({
      workshop_id: spec.defaultWorkshop.id,
      oem_part_id: partRecord.id,
      price_usd: offerUsd,
      price_crc: Math.round(offerUsd * SEED_EXCHANGE_RATE * 100) / 100,
      stock_qty: spec.availability === AVAILABILITY_TYPES.INMEDIATO_CR ? 6 : 2,
      availability_type: spec.availability,
      delivery_days: spec.deliveryDays,
      warranty_days: 90,
      evidence_url: `/uploads/evidences/seed-${spec.oem_code.toLowerCase()}.pdf`,
      moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
      moderation_notes: 'Verificado en producción con respaldo de distribuidor oficial.',
    });
  }

  if (missingInventoryRows.length > 0) {
    await WorkshopInventory.bulkCreate(missingInventoryRows);
    offersCount += missingInventoryRows.length;
  }

  const expansionRes = await seedExpansionMotorcyclesAndParts(workshops);
  offersCount += expansionRes.insertedOffers || 0;
  for (const [oemCode, partRow] of Object.entries(expansionRes.partsByCode || {})) {
    partsMap[oemCode] = partRow;
  }

  return { partsMap, offersCount };
}

export async function seedExpansionMotorcyclesAndParts(workshopsInput = null) {
  let motoAsap = workshopsInput?.motoAsap || (await Workshop.findOne({ where: { legal_id: '3-101-845920' } }));
  let enduroEscazu = workshopsInput?.enduroEscazu || (await Workshop.findOne({ where: { legal_id: '3-101-772419' } }));

  if (!motoAsap || !enduroEscazu) {
    const usersMap = await seedUsers();
    const ws = await seedWorkshops(usersMap);
    motoAsap = ws.motoAsap;
    enduroEscazu = ws.enduroEscazu;
  }

  const expansionSpecs = [
    {
      brand: 'Suzuki',
      model: 'RM-Z450',
      year: 2024,
      version: 'Doble Viga Aluminio',
      engine_cc: 450,
      category: 'Motocross',
      defaultWorkshop: enduroEscazu,
      parts: [
        ['12111-28H30-0F0', 'Motor, Cilindro y Pistón', 'Kit Pistón Forjado Estándar RM-Z450', 'Pistón forjado de alta compresión 4T DOHC medida estándar OEM Suzuki RM-Z450.', 184.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['11211-28H00-0F0', 'Motor, Cilindro y Pistón', 'Cilindro Aluminio Recubrimiento SCEM', 'Bloque cilindro en aleación SCEM OEM Suzuki RM-Z450 (449cc).', 540.0, AVAILABILITY_TYPES.IMPORTACION, 8],
        ['12911-28H00', 'Culata, Válvulas y Distribución', 'Válvula de Admisión Titanio RM-Z450', 'Válvula de admisión ligera en titanio original Suzuki Racing.', 112.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['12760-28H00', 'Culata, Válvulas y Distribución', 'Cadena de Distribución OEM 126 eslabones', 'Cadena silenciosa de árbol de levas DOHC original Suzuki RM-Z450.', 68.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['12161-28H00-0B0', 'Cigüeñal, Biela y Balanceador', 'Biela Forjada y Kit Muñón Cigüeñal', 'Conjunto biela forjada OEM con rodamiento de aguja inferior RM-Z450.', 265.0, AVAILABILITY_TYPES.IMPORTACION, 9],
        ['21441-29F30', 'Embrague y Transmisión', 'Juego Discos de Fricción Embrague (8 pzas)', 'Set completo de discos de fibra OEM Suzuki resistentes a alta temperatura.', 118.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['13780-28H00', 'Admisión e Inyección', 'Elemento Filtro de Aire Doble Espuma', 'Filtro de aire OEM pre-engrasado Suzuki RM-Z450.', 29.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['16510-35G00', 'Sistema de Lubricación y Bomba de Aceite', 'Filtro de Aceite OEM Suzuki Cartucho', 'Cartucho filtrante de lubricación de alta presión Suzuki RM-Z450.', 12.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['09280-24011', 'Sistema de Lubricación y Bomba de Aceite', 'O-ring Tapa Filtro de Aceite 24x2.5mm NBR', 'Anillo tórico Viton/NBR 24x2.5 mm para tapa lateral de filtro Suzuki.', 4.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['17710-28H00', 'Sistema de Refrigeración', 'Radiador Derecho Aluminio Soldado OEM', 'Radiador de aluminio de alto flujo OEM Suzuki RM-Z450.', 248.0, AVAILABILITY_TYPES.PEDIDO_LOCAL, 4],
        ['14771-28H00', 'Sistema de Escape', 'Empaque y Sello Colector Escape Titanio', 'Sello grafitado OEM entre culata y cabezal de escape RM-Z450.', 19.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['51153-28H00', 'Suspensión Delantera', 'Kit Retenes Horquilla Showa 49mm OEM', 'Juego de retenes y guardapolvos Showa BFRC 49 mm.', 42.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['59300-28810', 'Sistema de Frenos Delantero y Trasero', 'Pastillas de Freno Sinterizadas Delanteras', 'Juego de pastillas sinterizadas Nissin OEM para disco 270 mm.', 46.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['32101-28H00', 'Sistema Eléctrico, Encendido y Controles', 'Estator Magneto Inyección Electrónica FI', 'Bobina generadora OEM para encendido e inyector Suzuki RM-Z450.', 235.0, AVAILABILITY_TYPES.IMPORTACION, 8],
      ],
    },
    {
      brand: 'Beta',
      model: 'RR 300 Racing',
      year: 2024,
      version: 'Suspensión Kayaba AOS',
      engine_cc: 300,
      category: 'Enduro',
      defaultWorkshop: motoAsap,
      parts: [
        ['026.01.001.00.00', 'Motor, Cilindro y Pistón', 'Cilindro 300cc 2T Nikasil OEM Beta', 'Cilindro original Beta Motor Italia 300cc 2T con recubrimiento cerámico Nikasil.', 595.0, AVAILABILITY_TYPES.IMPORTACION, 9],
        ['026.01.030.00.00', 'Motor, Cilindro y Pistón', 'Kit Pistón Forjado Vertex/OEM 72mm (A/B)', 'Kit pistón completo con anillos cromados, bulón y circlips para Beta RR 300.', 192.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.02.008.00.00', 'Cigüeñal, Biela y Balanceador', 'Kit Biela y Jaula Cigüeñal Beta 300 2T', 'Biela forjada Beta Italia para cigüeñal contrabalanceado.', 242.0, AVAILABILITY_TYPES.IMPORTACION, 9],
        ['026.03.010.00.00', 'Admisión e Inyección', 'Caja de Láminas VForce4 Racing Beta 2T', 'Bloque de láminas de carbono OEM para respuesta en bajos Beta RR 300.', 145.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.06.012.00.00', 'Embrague y Transmisión', 'Kit Discos Embrague Hidráulico Brembo', 'Juego de discos fricción y separadores acero con resortes DDS OEM Beta.', 124.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.38.015.00.00', 'Admisión e Inyección', 'Filtro de Aire Doble Etapa Racing Beta', 'Elemento espuma filtrante de acceso rápido sin herramientas Beta RR.', 27.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.07.018.00.00', 'Sistema de Lubricación y Bomba de Aceite', 'Retén Eje Bomba de Agua y Transmisión 10x22x6mm', 'Retén doble labio Viton OEM Beta RR 300 2T.', 14.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.40.005.00.00', 'Sistema de Refrigeración', 'Kit Mangueras Silicona Refrigeración Rojo', 'Mangueras reforzadas 4 capas térmicas OEM Beta Racing.', 69.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.37.011.00.00', 'Sistema de Escape', 'O-rings Doble Viton Bufanda Escape 44x3mm', 'Par de sellos tóricos de alta temperatura para unión cilindro-bufanda 2T.', 9.8, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.35.020.00.00', 'Suspensión Delantera', 'Kit Retenes Horquilla Kayaba AOS 48mm', 'Juego original KYB AOS de retenes y guardapolvos baja fricción Beta Racing.', 48.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.34.014.00.00', 'Suspensión Trasera y Basculante', 'Kit Rodamientos Bieleta y Amortiguador', 'Rodamientos, retenes y pines completos para bieleta trasera Beta RR.', 88.0, AVAILABILITY_TYPES.PEDIDO_LOCAL, 3],
        ['026.36.010.00.00', 'Sistema de Frenos Delantero y Trasero', 'Pastillas Freno Sinterizadas Delanteras Nissin', 'Pastillas originales Enduro Racing de mordida progresiva en barro.', 44.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['026.41.002.00.00', 'Ruedas, Bujes, Radios y Neumáticos', 'Juego Rayos y Niples Acero Inox 18" Trasero', 'Set de rayos reforzados con cabeza recta anodizada roja Beta Racing.', 76.0, AVAILABILITY_TYPES.PEDIDO_LOCAL, 5],
        ['026.39.004.00.00', 'Sistema Eléctrico, Encendido y Controles', 'Estator Encendido Dual-Map Beta Racing', 'Estator 12V compatible con selector de mapa Sol/Lluvia en manillar.', 228.0, AVAILABILITY_TYPES.IMPORTACION, 8],
      ],
    },
    {
      brand: 'Sherco',
      model: '300 SE Factory',
      year: 2024,
      version: 'Válvula Electrónica + Brembo',
      engine_cc: 300,
      category: 'Enduro',
      defaultWorkshop: motoAsap,
      parts: [
        ['6894', 'Motor, Cilindro y Pistón', 'Kit Pistón Forjado 72mm Sherco 300 SE', 'Pistón forjado OEM Sherco Francia con 2 anillos, bulón y seguros para 300 SE 2T.', 198.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['6895', 'Motor, Cilindro y Pistón', 'Cilindro 300cc Nikasil Válvula Electrónica', 'Cilindro completo OEM Sherco 300 SE Factory con alojamientos para guillotina.', 615.0, AVAILABILITY_TYPES.IMPORTACION, 10],
        ['7412', 'Culata, Válvulas y Distribución', 'Actuador Motorizado Válvula Escape Electrónica', 'Servomotor electrónico original Sherco de control progresivo de válvula de escape.', 245.0, AVAILABILITY_TYPES.IMPORTACION, 8],
        ['6821', 'Cigüeñal, Biela y Balanceador', 'Cigüeñal Completo Balanceado 300 SE Factory', 'Conjunto cigüeñal y biela ensamblados de fábrica Sherco 300 2T.', 520.0, AVAILABILITY_TYPES.IMPORTACION, 10],
        ['5912', 'Embrague y Transmisión', 'Kit Discos Embrague Hidráulico Brembo Factory', 'Juego completo de discos de fricción y acero OEM Sherco 300 SE.', 129.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['7104', 'Admisión e Inyección', 'Caja de Láminas VForce4R Admisión Directa', 'Bloque VForce4R OEM Sherco para respuesta inmediata del acelerador.', 152.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['6215', 'Sistema de Lubricación y Bomba de Aceite', 'Kit Retén Bomba de Agua y Empaque Tapa', 'Sello mecánico doble labio + junta cárter derecho Sherco 300 SE.', 18.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['7830', 'Sistema de Refrigeración', 'Radiador Aluminio Reforzado Sherco Factory', 'Radiador de alta disipación térmica para trialeras y enduro extremo.', 239.0, AVAILABILITY_TYPES.PEDIDO_LOCAL, 4],
        ['8109', 'Sistema de Escape', 'O-rings Viton Bufanda Akrapovic / FMF 44mm', 'Kit de juntas tóricas alta temperatura + resortes escape Sherco Factory.', 11.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['8421', 'Suspensión Delantera', 'Kit Retenes Horquilla KYB Closed Cartridge 48mm', 'Retenes originales Kayaba cartucho cerrado montada en Sherco Factory.', 49.5, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['8602', 'Suspensión Trasera y Basculante', 'Kit Rodamientos Bieleta y Basculante Factory', 'Rodamientos cónicos y retenes OEM para suspensión progresiva Sherco.', 92.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['4418', 'Sistema de Frenos Delantero y Trasero', 'Pastillas Freno Brembo Sinterizadas Serie Factory', 'Compuesto racing sinterizado original Brembo para pinza delantera Sherco.', 48.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['5109', 'Ruedas, Bujes, Radios y Neumáticos', 'Corona Trasera Bimetal 50T Azul Anodizada', 'Sprocket trasero aluminio/acero anodizado Sherco Factory.', 84.0, AVAILABILITY_TYPES.INMEDIATO_CR, 1],
        ['9204', 'Sistema Eléctrico, Encendido y Controles', 'CDI / ECU Doble Curva Hard-Soft Sherco', 'Centralita electrónica OEM con interruptor de mapa Hard/Soft en manillar.', 289.0, AVAILABILITY_TYPES.IMPORTACION, 9],
      ],
    },
  ];

  const seededBikes = [];
  const rawPartRows = [];
  const partOfferMeta = new Map();

  for (const bikeSpec of expansionSpecs) {
    const motoImg = getMotoImageUrl(bikeSpec.brand, bikeSpec.model);
    let bike = await MotorcycleCatalog.findOne({
      where: { brand: bikeSpec.brand, model: bikeSpec.model },
    });
    if (!bike) {
      bike = await MotorcycleCatalog.create({
        brand: bikeSpec.brand,
        model: bikeSpec.model,
        year: bikeSpec.year,
        version: bikeSpec.version,
        engine_cc: bikeSpec.engine_cc,
        category: bikeSpec.category,
        image_url: motoImg,
      });
    } else if (!bike.image_url || bike.image_url !== motoImg) {
      await bike.update({ image_url: motoImg });
    }
    seededBikes.push(bike);

    for (const [oemCode, sysName, partName, desc, refUsd, availability, deliveryDays] of bikeSpec.parts) {
      partOfferMeta.set(`${bike.id}::${oemCode}`, {
        workshop: bikeSpec.defaultWorkshop,
        refUsd,
        availability,
        deliveryDays,
        oemCode,
      });
      rawPartRows.push({
        motorcycle_id: bike.id,
        model_3d_id: null,
        mesh_node_id: null,
        system_name: sysName,
        oem_code: oemCode,
        superseded_by_code: null,
        name: partName,
        description: desc,
        verification_level: PART_VERIFICATION_LEVELS.VERIFICADO,
        reference_usd: refUsd,
        image_url: getPartImageUrl(sysName, partName),
      });
    }
  }

  const existingParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code'],
    raw: true,
  });
  const existingPartKeys = new Set(
    existingParts.map((p) => `${p.motorcycle_id}::${String(p.oem_code).trim()}`)
  );

  const missingParts = rawPartRows.filter(
    (row) => !existingPartKeys.has(`${row.motorcycle_id}::${row.oem_code}`)
  );
  if (missingParts.length > 0) {
    await OemPart.bulkCreate(missingParts, { ignoreDuplicates: true });
  }

  const allDbParts = await OemPart.findAll({
    attributes: ['id', 'motorcycle_id', 'oem_code', 'name', 'system_name', 'reference_usd'],
  });
  const partsByCode = {};
  const bikeIdSet = new Set(seededBikes.map((b) => Number(b.id)));
  const expansionDbParts = allDbParts.filter((p) => bikeIdSet.has(Number(p.motorcycle_id)));

  const existingOffers = await WorkshopInventory.findAll({
    attributes: ['workshop_id', 'oem_part_id'],
    raw: true,
  });
  const existingOfferKeys = new Set(
    existingOffers.map((o) => `${o.workshop_id}::${o.oem_part_id}`)
  );

  const offersToCreate = [];
  for (const partRow of expansionDbParts) {
    partsByCode[partRow.oem_code] = partRow;
    const meta = partOfferMeta.get(`${partRow.motorcycle_id}::${partRow.oem_code}`);
    if (!meta || !meta.workshop) continue;
    const offerKey = `${meta.workshop.id}::${partRow.id}`;
    if (existingOfferKeys.has(offerKey)) continue;
    existingOfferKeys.add(offerKey);

    const priceUsd = Math.round(meta.refUsd * 1.03 * 100) / 100;
    offersToCreate.push({
      workshop_id: meta.workshop.id,
      oem_part_id: partRow.id,
      price_usd: priceUsd,
      price_crc: Math.round(priceUsd * SEED_EXCHANGE_RATE * 100) / 100,
      stock_qty: meta.availability === AVAILABILITY_TYPES.INMEDIATO_CR ? 6 : 2,
      availability_type: meta.availability,
      delivery_days: meta.deliveryDays,
      warranty_days: 90,
      evidence_url: `/uploads/evidences/seed-${String(partRow.oem_code).toLowerCase().replace(/[^a-z0-9.-]/g, '-')}.pdf`,
      moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
      moderation_notes: 'Inventario inicial verificado para catálogo OEM CR.',
    });
  }

  if (offersToCreate.length > 0) {
    await WorkshopInventory.bulkCreate(offersToCreate, { ignoreDuplicates: true });
  }

  return {
    motorcyclesCount: seededBikes.length,
    insertedParts: missingParts.length,
    insertedOffers: offersToCreate.length,
    partsByCode,
  };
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

export async function seedCrmLeads(existingUsersMap = null) {
  const existingCount = await CrmLead.count();
  if (existingCount > 0) {
    return {
      seeded: false,
      totalCrmLeads: existingCount,
    };
  }

  let usersByEmail = existingUsersMap;
  if (!usersByEmail) {
    const dbUsers = await User.findAll({
      attributes: ['id', 'email', 'full_name', 'phone', 'role'],
    });
    usersByEmail = dbUsers.reduce((acc, u) => {
      acc[u.email] = u;
      return acc;
    }, {});
  }

  const daniel = usersByEmail['daniel@apexcr.com'] || null;
  const motoAsap = usersByEmail['taller@motoasap.cr'] || null;
  const enduroEscazu = usersByEmail['ventas@endurocr.cr'] || null;
  const herediaWorkshop = usersByEmail['solicitud@tallerheredia.cr'] || null;

  const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const leadsSpec = [
    {
      user_id: daniel?.id ?? null,
      contact_name: daniel?.full_name || 'Daniel Ortega',
      contact_email: daniel?.email || 'daniel@apexcr.com',
      contact_phone: '+506 8845-2210',
      customer_type: 'rider',
      motorcycle_summary: 'Yamaha YZ450F (2024) · 48h motor',
      pipeline_stage: 'postventa_horometro',
      priority: 'alta',
      estimated_value_usd: 465.0,
      next_action: 'Ofrecer Kit Top-End 40h (Pistón B2W-11631 + Empaques OEM)',
      next_contact_at: daysFromNow(1),
      notes: 'Horómetro BLE reportó 48h tras fecha nacional en La Olla, Sabanilla.',
    },
    {
      user_id: daniel?.id ?? null,
      contact_name: daniel?.full_name || 'Daniel Ortega',
      contact_email: daniel?.email || 'daniel@apexcr.com',
      contact_phone: '+506 8845-2210',
      customer_type: 'rider',
      motorcycle_summary: 'KTM 300 EXC TPI (2023) · 52h motor',
      pipeline_stage: 'postventa_horometro',
      priority: 'alta',
      estimated_value_usd: 215.0,
      next_action: 'Programar Kit Retenedores WP Xplor + Aceite Horquilla 5W',
      next_contact_at: daysFromNow(2),
      notes: 'Solicitó mantenimiento preventivo de barras antes de enduro en Turrialba.',
    },
    {
      user_id: motoAsap?.id ?? null,
      contact_name: 'MotoASAP Performance CR',
      contact_email: motoAsap?.email || 'taller@motoasap.cr',
      contact_phone: '+506 2272-4500',
      customer_type: 'workshop',
      motorcycle_summary: 'Flota Taller YZ250F / 350 EXC-F · Programa 4+1',
      pipeline_stage: 'seguimiento_whatsapp',
      priority: 'alta',
      estimated_value_usd: 890.0,
      next_action: 'Validar cupón 4+1 taller y reposición de kits de lubricación OEM',
      next_contact_at: daysFromNow(1),
      notes: 'Taller aliado en Curridabat con 3 canjes 4+1 pendientes de conciliación.',
    },
    {
      user_id: enduroEscazu?.id ?? null,
      contact_name: 'Enduro & MX Parts Escazú',
      contact_email: enduroEscazu?.email || 'ventas@endurocr.cr',
      contact_phone: '+506 2289-7100',
      customer_type: 'workshop',
      motorcycle_summary: 'Convenio B2B Escazú · KTM / Husqvarna / GasGas',
      pipeline_stage: 'cotizado',
      priority: 'alta',
      estimated_value_usd: 1340.0,
      next_action: 'Cerrar orden mensual de arrastre DID Gold + piñones OEM',
      next_contact_at: daysFromNow(2),
      notes: 'Cotización formal enviada con descuento de taller certificado CR.',
    },
    {
      user_id: herediaWorkshop?.id ?? null,
      contact_name: 'Precision Moto Heredia',
      contact_email: herediaWorkshop?.email || 'solicitud@tallerheredia.cr',
      contact_phone: '+506 2239-8420',
      customer_type: 'workshop',
      motorcycle_summary: 'Taller Heredia · Honda CRF / Kawasaki KX',
      pipeline_stage: 'nuevo',
      priority: 'media',
      estimated_value_usd: 640.0,
      next_action: 'Confirmar validación Hacienda CR y activar convenio 4+1 taller',
      next_contact_at: daysFromNow(3),
      notes: 'Pendiente revisión de cédula jurídica 3-101 y firma de convenio digital.',
    },
    {
      user_id: null,
      contact_name: 'Carlos Valverde Mora',
      contact_email: 'c.valverde.mx@gmail.com',
      contact_phone: '+506 8714-3902',
      customer_type: 'rider',
      motorcycle_summary: 'Honda CRF450R (2024) · 36h motor',
      pipeline_stage: 'cotizado',
      priority: 'alta',
      estimated_value_usd: 580.0,
      next_action: 'Enviar desglose válvulas titanio admisión OEM + juntas de culata',
      next_contact_at: daysFromNow(1),
      notes: 'Consultó por holgura de válvulas tras entrenamiento en Jacó.',
    },
    {
      user_id: null,
      contact_name: 'Esteban Quirós Arias',
      contact_email: 'esteban.quiros@endurocr.net',
      contact_phone: '+506 8620-5518',
      customer_type: 'rider',
      motorcycle_summary: 'Kawasaki KX450 (2023) · 41h motor',
      pipeline_stage: 'seguimiento_whatsapp',
      priority: 'media',
      estimated_value_usd: 310.0,
      next_action: 'Confirmar kit discos de embrague OEM 13088-0591 por WhatsApp',
      next_contact_at: daysFromNow(2),
      notes: 'Pidió entrega vía Correos CR hacia Pérez Zeledón.',
    },
    {
      user_id: null,
      contact_name: 'Andrés Chacón Vega',
      contact_email: 'achacon.beta@outlook.com',
      contact_phone: '+506 8991-4470',
      customer_type: 'rider',
      motorcycle_summary: 'Beta RR 300 Racing (2024) · 18h motor',
      pipeline_stage: 'nuevo',
      priority: 'media',
      estimated_value_usd: 245.0,
      next_action: 'Verificar stock OEM de impulsor bomba de agua y selector',
      next_contact_at: daysFromNow(3),
      notes: 'Lead ingresado por ficha técnica del catálogo Beta 2024.',
    },
    {
      user_id: null,
      contact_name: 'Mariana Solís Quesada',
      contact_email: 'mariana.solis.mx@gmail.com',
      contact_phone: '+506 8340-7712',
      customer_type: 'rider',
      motorcycle_summary: 'GasGas EC 350F (2024) · 29h motor',
      pipeline_stage: 'nuevo',
      priority: 'alta',
      estimated_value_usd: 290.0,
      next_action: 'Cotizar inyector OEM + kit microfiltros de combustible',
      next_contact_at: daysFromNow(1),
      notes: 'Reportó caída de presión en subida técnica de San Gerardo de Dota.',
    },
    {
      user_id: null,
      contact_name: 'Randall Jiménez Brenes',
      contact_email: 'rjimenez.rmz@gmail.com',
      contact_phone: '+506 8552-1809',
      customer_type: 'rider',
      motorcycle_summary: 'Suzuki RM-Z450 (2022) · 78h motor',
      pipeline_stage: 'postventa_horometro',
      priority: 'alta',
      estimated_value_usd: 740.0,
      next_action: 'Ofrecer Kit Bottom-End biela + rodamientos cigüeñal OEM 80h',
      next_contact_at: daysFromNow(1),
      notes: 'Superó umbral crítico de 75h; requiere revisión mayor programada.',
    },
    {
      user_id: null,
      contact_name: 'Sofía Méndez Rojas',
      contact_email: 'sofia.mendez.cr@gmail.com',
      contact_phone: '+506 8419-6321',
      customer_type: 'rider',
      motorcycle_summary: 'Kayo K6-R 250 (2025) · 26h motor',
      pipeline_stage: 'postventa_horometro',
      priority: 'baja',
      estimated_value_usd: 115.0,
      next_action: 'Recordar cambio preventivo aceite 10W-50 + filtro + bujía iridio',
      next_contact_at: daysFromNow(4),
      notes: 'Segunda moto de entrenamiento; ciclo de 25h recién cumplido.',
    },
    {
      user_id: null,
      contact_name: 'Mauricio Bolaños Cordero',
      contact_email: 'mbolanos.husky@gmail.com',
      contact_phone: '+506 8832-9045',
      customer_type: 'rider',
      motorcycle_summary: 'Husqvarna FE 350 (2024) · 30h motor',
      pipeline_stage: 'cerrado_ganado',
      priority: 'media',
      estimated_value_usd: 495.0,
      next_action: 'Activar recordatorio postventa a las 50h para revisión de válvulas',
      next_contact_at: daysFromNow(14),
      notes: 'Compra cerrada de kit transmisión + pastillas sinterizadas Brembo OEM.',
    },
    {
      user_id: motoAsap?.id ?? null,
      contact_name: 'MotoASAP Performance CR',
      contact_email: motoAsap?.email || 'taller@motoasap.cr',
      contact_phone: '+506 2272-4500',
      customer_type: 'workshop',
      motorcycle_summary: 'Lote Frenos & Retenedores SKF/OEM · Curridabat',
      pipeline_stage: 'cerrado_ganado',
      priority: 'baja',
      estimated_value_usd: 780.0,
      next_action: 'Validar recepción de paquete y encuesta de satisfacción B2B',
      next_contact_at: daysFromNow(10),
      notes: 'Orden mayorista despachada y liquidada vía SINPE/Tarjeta.',
    },
    {
      user_id: null,
      contact_name: 'Kenneth Alvarado Matarrita',
      contact_email: 'kalvarado.sherco@gmail.com',
      contact_phone: '+506 8705-1184',
      customer_type: 'rider',
      motorcycle_summary: 'Sherco 300 SE Factory (2024) · 22h motor',
      pipeline_stage: 'cerrado_ganado',
      priority: 'media',
      estimated_value_usd: 360.0,
      next_action: 'Programar seguimiento 40h en zona Liberia / Guanacaste',
      next_contact_at: daysFromNow(15),
      notes: 'Adquirió kit empaques completos OEM 6894 y bujía competición.',
    },
  ];

  const created = await CrmLead.bulkCreate(leadsSpec);
  return {
    seeded: true,
    totalCrmLeads: created.length,
  };
}

export async function runInitialSeed({ sync = true, seedPasswords = {} } = {}) {
  await connectDatabase({ sync });

  const rolesMap = await seedRoles();
  const usersMap = await seedUsers(seedPasswords, rolesMap);
  const policies = await seedLegalPoliciesAndConsents(usersMap);
  const workshops = await seedWorkshops(usersMap);
  const catalogCtx = await seedCatalogGarageAnd3D(usersMap['daniel@apexcr.com']);
  const { partsMap, offersCount } = await seedPartsAndInventory(catalogCtx, workshops);
  await seedMaintenanceKits(catalogCtx, partsMap);
  const exchangeRate = await seedInitialExchangeRate();
  await seedHistoricalOperations(usersMap, workshops, catalogCtx, partsMap);
  await seedMotorHoursAndHardware({ sync: false });
  await seedLoyaltyAndAgreements({ sync: false });

  let finalPartsCount = Object.keys(partsMap).length;
  let finalOffersCount = offersCount;
  const currentTotalParts = await OemPart.count();
  if (currentTotalParts < 3000) {
    const massiveSummary = await seedMassiveOemCatalog({ sync: false, verbose: false });
    finalPartsCount = massiveSummary.totalPartsCount;
    finalOffersCount = massiveSummary.totalOffersCount;
  }

  const sealSummary = await seedSealAndOringCatalog({ sync: false, verbose: false });
  const oemCatalogSummary = await seedOemCatalog({ sync: false, verbose: false });
  const crmSummary = await seedCrmLeads(usersMap);
  finalPartsCount = await OemPart.count();
  finalOffersCount +=
    (sealSummary.insertedOffers || 0) + (oemCatalogSummary.insertedOffers || 0);

  return {
    usersCount: Object.keys(usersMap).length,
    policiesCount: policies.length,
    workshopsCount: 3,
    motorcyclesCount: oemCatalogSummary.totalVehicles || Object.keys(catalogCtx.vehicles).length,
    partsCount: finalPartsCount,
    inventoryOffersCount: finalOffersCount,
    maintenanceKitsCount: oemCatalogSummary.totalKits || 18,
    crmLeadsCount: crmSummary.totalCrmLeads || 14,
    exchangeRate: {
      buy: Number(exchangeRate.buy_rate),
      sell: Number(exchangeRate.sell_rate),
      effective_date: exchangeRate.effective_date,
    },
  };
}

export async function ensureInitialCatalogSeeded({
  minOemParts = 3000,
  seedPasswords = {},
} = {}) {
  await seedRoles().catch(() => ({}));
  const [
    partsCount,
    b2wPart,
    kxCylinder,
    sealOringPart,
    suzukiPart,
    betaPart,
    shercoPart,
    kayoBike,
    kitsCount,
    crmLeadsCount,
  ] = await Promise.all([
    OemPart.count(),
    OemPart.findOne({ where: { oem_code: 'B2W-11311-00-00' } }),
    OemPart.findOne({ where: { oem_code: '11005-0688' } }),
    OemPart.findOne({ where: { image_url: '/images/parts/oring-seal.svg' } }),
    OemPart.findOne({ where: { oem_code: '12111-28H30-0F0' } }),
    OemPart.findOne({ where: { oem_code: '026.01.001.00.00' } }),
    OemPart.findOne({ where: { oem_code: '6894' } }),
    MotorcycleCatalog.findOne({ where: { brand: 'Kayo' } }),
    MaintenanceKit.count({ where: { is_active: true } }),
    CrmLead.count(),
  ]);

  if (
    partsCount >= minOemParts &&
    b2wPart &&
    kxCylinder &&
    sealOringPart &&
    suzukiPart &&
    betaPart &&
    shercoPart &&
    kayoBike &&
    kitsCount >= 18 &&
    crmLeadsCount > 0
  ) {
    return {
      seeded: false,
      reason: 'already_populated',
      partsCount,
      kitsCount,
      crmLeadsCount,
    };
  }

  if (partsCount < 35 || !b2wPart || !kxCylinder) {
    const summary = await runInitialSeed({ sync: false, seedPasswords });
    return {
      seeded: true,
      ...summary,
    };
  }

  let totalPartsCount = partsCount;
  let totalOffersCount = 0;
  if (partsCount < minOemParts) {
    const massiveSummary = await seedMassiveOemCatalog({ sync: false, verbose: false });
    totalPartsCount = massiveSummary.totalPartsCount;
    totalOffersCount += massiveSummary.totalOffersCount || 0;
  }
  if (!sealOringPart) {
    const sealSummary = await seedSealAndOringCatalog({ sync: false, verbose: false });
    totalPartsCount = await OemPart.count();
    totalOffersCount += sealSummary.insertedOffers || 0;
  }
  if (!suzukiPart || !betaPart || !shercoPart) {
    const expSummary = await seedExpansionMotorcyclesAndParts();
    totalPartsCount = await OemPart.count();
    totalOffersCount += expSummary.insertedOffers || 0;
  }
  if (!kayoBike || kitsCount < 18) {
    const oemSummary = await seedOemCatalog({ sync: false, verbose: false });
    totalPartsCount = oemSummary.totalParts;
    totalOffersCount += oemSummary.insertedOffers || 0;
  }
  let crmSummary = { totalCrmLeads: crmLeadsCount };
  if (crmLeadsCount === 0) {
    crmSummary = await seedCrmLeads();
  }

  return {
    seeded: true,
    partsCount: totalPartsCount,
    inventoryOffersCount: totalOffersCount,
    crmLeadsCount: crmSummary.totalCrmLeads,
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
