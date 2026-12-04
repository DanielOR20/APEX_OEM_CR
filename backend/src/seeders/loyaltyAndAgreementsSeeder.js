import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, sequelize } from '../config/database.js';
import {
  LoyaltyAccount,
  LoyaltyServiceLog,
  MotorcycleCatalog,
  User,
  Workshop,
} from '../models/index.js';
import { computeServerLoyaltyMetrics } from '../services/loyaltyService.js';

export async function seedLoyaltyAndAgreements({ sync = false } = {}) {
  await connectDatabase({ sync });

  const agreementsSpec = [
    {
      legal_id: '3-101-845920',
      agreement_status: 'active',
      agreement_code: 'APEX-CONV-001-SJ',
      commission_rate: 6.5,
      participates_in_loyalty: true,
      loyalty_reimbursement_crc: 28000.0,
      exact_address: '200 metros este de Plaza del Sol, Curridabat, San José',
      phone_whatsapp: '+506 2272-4500',
    },
    {
      legal_id: '3-101-772419',
      agreement_status: 'active',
      agreement_code: 'APEX-CONV-002-ESZ',
      commission_rate: 7.5,
      participates_in_loyalty: true,
      loyalty_reimbursement_crc: 26500.0,
      exact_address: 'Contiguo a Multiplaza Escazú, Guachipelín, San José',
      phone_whatsapp: '+506 2289-7100',
    },
    {
      legal_id: '3-102-910334',
      agreement_status: 'pending',
      agreement_code: 'APEX-CONV-003-HER',
      commission_rate: 8.0,
      participates_in_loyalty: true,
      loyalty_reimbursement_crc: 25000.0,
      exact_address: 'San Antonio de Belén, Heredia',
      phone_whatsapp: '+506 2239-8420',
    },
  ];

  let updatedWorkshops = 0;
  for (const spec of agreementsSpec) {
    const ws = await Workshop.findOne({ where: { legal_id: spec.legal_id } });
    if (ws) {
      await ws.update({
        agreement_status: spec.agreement_status,
        agreement_code: ws.agreement_code || spec.agreement_code,
        commission_rate: spec.commission_rate,
        participates_in_loyalty: spec.participates_in_loyalty,
        loyalty_reimbursement_crc: spec.loyalty_reimbursement_crc,
        exact_address: ws.exact_address || spec.exact_address,
        phone_whatsapp: ws.phone_whatsapp || spec.phone_whatsapp,
        agreement_signed_at:
          spec.agreement_status === 'active'
            ? ws.agreement_signed_at || new Date()
            : ws.agreement_signed_at,
      });
      updatedWorkshops += 1;
    }
  }

  // Perfil de entrega verificado + tarjeta APEX Pass (3/4 sellos) para el comprador demo
  const buyer = await User.findOne({ where: { email: 'daniel@apexcr.com' } });
  const yamaha =
    (await MotorcycleCatalog.findOne({ where: { brand: 'Yamaha', model: 'YZ450F' } })) ||
    (await MotorcycleCatalog.findOne());
  const motoAsap = await Workshop.findOne({ where: { legal_id: '3-101-845920' } });

  let loyaltyInitialized = false;
  if (buyer) {
    await buyer.update({
      phone_verified: true,
      national_id: buyer.national_id || '1-1456-0789',
      province: buyer.province || 'San José',
      canton: buyer.canton || 'Curridabat',
      district: buyer.district || 'Curridabat',
      exact_address: buyer.exact_address || '200m oeste de Plaza del Sol, portón negro #14',
      delivery_notes: buyer.delivery_notes || 'Llamar al llegar al portón.',
      completed_orders_count: Math.max(Number(buyer.completed_orders_count || 0), 1),
    });

    if (yamaha) {
      const [account, created] = await LoyaltyAccount.findOrCreate({
        where: { user_id: buyer.id, motorcycle_id: yamaha.id },
        defaults: {
          user_id: buyer.id,
          motorcycle_id: yamaha.id,
          oil_change_count: 3,
          total_services_count: 3,
          free_vouchers_available: 0,
          free_vouchers_redeemed: 0,
        },
      });

      if (!created && Number(account.oil_change_count || 0) === 0) {
        const metrics = computeServerLoyaltyMetrics({ oilChangeCount: 3, redeemedVouchers: 0 });
        await account.update({
          oil_change_count: metrics.oil_change_count,
          total_services_count: 3,
          free_vouchers_available: metrics.free_vouchers_available,
        });
      }

      const existingLogsCount = await LoyaltyServiceLog.count({
        where: { loyalty_account_id: account.id },
      });

      if (existingLogsCount === 0 && motoAsap) {
        const sampleStamps = [
          {
            notes: 'Primer servicio 10h · Aceite Yamalube 10W-50 + Filtro OEM.',
            daysAgo: 60,
          },
          {
            notes: 'Segundo servicio 20h · Cambio de aceite motor y limpieza malla.',
            daysAgo: 32,
          },
          {
            notes: 'Tercer servicio 28h · Cambio de aceite pre-temporada Enduro CR.',
            daysAgo: 8,
          },
        ];

        for (const stamp of sampleStamps) {
          await LoyaltyServiceLog.create({
            loyalty_account_id: account.id,
            user_id: buyer.id,
            workshop_id: motoAsap.id,
            motorcycle_id: yamaha.id,
            order_id: null,
            service_type: 'cambio_aceite',
            verified_by_workshop: true,
            voucher_earned: false,
            voucher_redeemed: false,
            notes: stamp.notes,
            service_date: new Date(Date.now() - stamp.daysAgo * 24 * 60 * 60 * 1000),
          });
        }
      }
      loyaltyInitialized = true;
    }
  }

  return {
    updatedWorkshops,
    loyaltyInitialized,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  seedLoyaltyAndAgreements({ sync: false })
    .then((summary) => {
      console.log('[Seed Loyalty & Agreements] OK:', JSON.stringify(summary));
      return sequelize.close();
    })
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[Seed Loyalty & Agreements] Error:', err.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar
      }
      process.exit(1);
    });
}
