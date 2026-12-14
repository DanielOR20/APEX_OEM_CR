import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';
import request from 'supertest';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { app } from '../app.js';
import { ExchangeRateLog, sequelize } from '../models/index.js';
import {
  createBccrIntegration,
  HACIENDA_DOLAR_API_URL,
  parseBccrXml,
  parseHaciendaDollarResponse,
} from '../integrations/bccrIntegration.js';
import { createHaciendaIntegration } from '../integrations/haciendaIntegration.js';
import { createExchangeRateService } from '../services/exchangeRateService.js';
import { createHaciendaService } from '../services/haciendaService.js';
import { createPricingService } from '../services/pricingService.js';

function createInMemoryIntegrationRepo(initialRates = []) {
  const rates = [...initialRates];
  const auditLogs = [];

  return {
    rates,
    auditLogs,
    async saveExchangeRate(entry) {
      const existingIndex = rates.findIndex(
        (r) =>
          r.currency === entry.currency &&
          r.effective_date === entry.effective_date &&
          r.source === entry.source
      );
      if (existingIndex >= 0) {
        rates[existingIndex] = {
          ...rates[existingIndex],
          ...entry,
          updated_at: new Date(),
        };
        return rates[existingIndex];
      }
      const created = {
        id: rates.length + 1,
        ...entry,
        created_at: new Date(),
        updated_at: new Date(),
      };
      rates.push(created);
      return created;
    },
    async getLatestValidExchangeRate(currency = 'USD') {
      const valid = rates
        .filter(
          (r) =>
            r.currency === currency &&
            ['exitoso', 'seed', 'vigente'].includes(r.status)
        )
        .sort((a, b) => String(b.effective_date).localeCompare(String(a.effective_date)));
      return valid[0] || null;
    },
    async getExchangeRateHistory({ currency = 'USD', limit = 30 } = {}) {
      return rates
        .filter((r) => r.currency === currency)
        .sort((a, b) => String(b.effective_date).localeCompare(String(a.effective_date)))
        .slice(0, limit);
    },
    async logExternalIntegration(entry) {
      const created = { id: auditLogs.length + 1, ...entry };
      auditLogs.push(created);
      return created;
    },
  };
}

describe('BCCR Integration and ExchangeRateService', () => {
  test('parses official BCCR XML (including escaped SOAP <string> wrapper) and persists ExchangeRateLog', async () => {
    const escapedBuyXml = `<?xml version="1.0" encoding="utf-8"?>
      <string xmlns="http://ws.sdde.bccr.fi.cr">
        &lt;Datos_de_INGC011_CAT_INDICADORECONOMIC&gt;
          &lt;INGC011_CAT_INDICADORECONOMIC&gt;
            &lt;COD_INDICADORINTERNO&gt;317&lt;/COD_INDICADORINTERNO&gt;
            &lt;DES_FECHA&gt;2026-11-30T00:00:00-06:00&lt;/DES_FECHA&gt;
            &lt;NUM_VALOR&gt;506.45000000&lt;/NUM_VALOR&gt;
          &lt;/INGC011_CAT_INDICADORECONOMIC&gt;
        &lt;/Datos_de_INGC011_CAT_INDICADORECONOMIC&gt;
      </string>`;

    const directSellXml = `
      <Datos_de_INGC011_CAT_INDICADORECONOMIC>
        <INGC011_CAT_INDICADORECONOMIC>
          <COD_INDICADORINTERNO>318</COD_INDICADORINTERNO>
          <DES_FECHA>2026-11-30T00:00:00-06:00</DES_FECHA>
          <NUM_VALOR>512.85000000</NUM_VALOR>
        </INGC011_CAT_INDICADORECONOMIC>
      </Datos_de_INGC011_CAT_INDICADORECONOMIC>`;

    expect(parseBccrXml(escapedBuyXml)).toEqual({
      ok: true,
      value: 506.45,
      effectiveDate: '2026-11-30',
    });

    const mockHttp = {
      async get(_url, { params }) {
        return {
          status: 200,
          data: params.Indicador === '317' ? escapedBuyXml : directSellXml,
        };
      },
    };

    const bccrClient = createBccrIntegration({
      httpClient: mockHttp,
      config: {
        apiUrl: 'https://bccr.mock/xml',
        token: 'TOKEN123',
        email: 'api@apexcr.com',
        nombre: 'APEX_OEM_CR',
        timeoutMs: 3000,
      },
    });

    const repo = createInMemoryIntegrationRepo();
    const service = createExchangeRateService({ bccrClient, integrationRepo: repo });

    const synced = await service.syncBccrRate({ id: 1, role: 'admin' });

    expect(synced.buy_rate).toBe(506.45);
    expect(synced.sell_rate).toBe(512.85);
    expect(synced.effective_date).toBe('2026-11-30');
    expect(synced.status).toBe('exitoso');
    expect(synced.is_fallback).toBe(false);
    expect(repo.rates).toHaveLength(1);
    expect(repo.auditLogs[0].provider).toBe('BCCR');
    expect(repo.auditLogs[0].status).toBe('exitoso');
  });

  test('retries transient errors up to 2 attempts and falls back safely on timeout without throwing', async () => {
    let callCount = 0;
    const timeoutHttp = {
      async get() {
        callCount += 1;
        const err = new Error('timeout of 6000ms exceeded');
        err.code = 'ECONNABORTED';
        throw err;
      },
    };

    const bccrClient = createBccrIntegration({
      httpClient: timeoutHttp,
      config: {
        apiUrl: 'https://bccr.mock/xml',
        token: 'TOKEN123',
        email: 'api@apexcr.com',
        nombre: 'APEX_OEM_CR',
        timeoutMs: 6000,
      },
    });

    const repo = createInMemoryIntegrationRepo([
      {
        id: 1,
        currency: 'USD',
        buy_rate: 506.4,
        sell_rate: 512.8,
        effective_date: '2026-11-29',
        source: 'BCCR',
        status: 'seed',
        updated_at: new Date(),
      },
    ]);
    const service = createExchangeRateService({ bccrClient, integrationRepo: repo });

    const result = await service.syncBccrRate();

    // 2 indicadores x 2 intentos máx = 4 llamadas HTTP totales
    expect(callCount).toBe(4);
    expect(result.is_fallback).toBe(true);
    expect(result.buy_rate).toBe(506.4);
    expect(result.sell_rate).toBe(512.8);
    expect(result.effective_date).toBe('2026-11-29');
    expect(result.warning).toContain('2026-11-29');
    expect(repo.auditLogs[0].status).toBe('fallback');
  });

  test('consulta api.hacienda.go.cr/indicadores/tc/dolar cuando faltan BCCR_TOKEN o BCCR_EMAIL y guarda HACIENDA_BCCR con is_fallback false', async () => {
    const requestedUrls = [];
    const mockHttp = {
      async get(url) {
        requestedUrls.push(url);
        return {
          status: 200,
          data: {
            venta: { fecha: '2026-12-14 00:00:00', valor: 511.75 },
            compra: { fecha: '2026-12-14 00:00:00', valor: 505.3 },
          },
        };
      },
    };

    expect(
      parseHaciendaDollarResponse(
        { compra: { valor: 505.3 }, venta: { valor: 511.75 } },
        '2026-12-14'
      )
    ).toEqual({
      ok: true,
      buyRate: 505.3,
      sellRate: 511.75,
      effectiveDate: '2026-12-14',
    });

    const bccrClient = createBccrIntegration({
      httpClient: mockHttp,
      config: {
        apiUrl: 'https://bccr.mock/xml',
        token: '',
        email: '',
        nombre: 'APEX_OEM_CR',
        timeoutMs: 3000,
      },
    });

    const repo = createInMemoryIntegrationRepo([
      {
        id: 1,
        currency: 'USD',
        buy_rate: 506.4,
        sell_rate: 512.8,
        effective_date: '2026-11-29',
        source: 'BCCR',
        status: 'seed',
        updated_at: new Date('2026-11-29T12:00:00Z'),
      },
    ]);
    const service = createExchangeRateService({ bccrClient, integrationRepo: repo });

    const synced = await service.syncBccrRate({ id: 1, role: 'admin' });

    expect(requestedUrls).toEqual([HACIENDA_DOLAR_API_URL]);
    expect(synced.buy_rate).toBe(505.3);
    expect(synced.sell_rate).toBe(511.75);
    expect(synced.effective_date).toBe('2026-12-14');
    expect(synced.source).toBe('HACIENDA_BCCR');
    expect(synced.is_fallback).toBe(false);
    expect(repo.rates).toHaveLength(2);
    expect(repo.rates[1].source).toBe('HACIENDA_BCCR');
    expect(repo.auditLogs[0].provider).toBe('HACIENDA_BCCR');
    expect(repo.auditLogs[0].status).toBe('exitoso');
  });

  test('usa respaldo de última tasa válida en BD únicamente si la petición HTTP a Hacienda también falla', async () => {
    let attempts = 0;
    const failingHttp = {
      async get(url) {
        expect(url).toBe(HACIENDA_DOLAR_API_URL);
        attempts += 1;
        const err = new Error('Network error Hacienda');
        err.code = 'ETIMEDOUT';
        throw err;
      },
    };

    const bccrClient = createBccrIntegration({
      httpClient: failingHttp,
      config: {
        apiUrl: 'https://bccr.mock/xml',
        token: '',
        email: 'solo-email@apexcr.com',
        nombre: 'APEX_OEM_CR',
        timeoutMs: 2500,
      },
    });

    const repo = createInMemoryIntegrationRepo([
      {
        id: 1,
        currency: 'USD',
        buy_rate: 506.4,
        sell_rate: 512.8,
        effective_date: '2026-11-29',
        source: 'BCCR',
        status: 'seed',
        updated_at: new Date(),
      },
    ]);
    const service = createExchangeRateService({ bccrClient, integrationRepo: repo });

    const fallbackRate = await service.syncBccrRate();

    expect(attempts).toBe(2);
    expect(fallbackRate.is_fallback).toBe(true);
    expect(fallbackRate.buy_rate).toBe(506.4);
    expect(fallbackRate.sell_rate).toBe(512.8);
    expect(fallbackRate.source).toBe('BCCR');
    expect(repo.auditLogs[0].status).toBe('fallback');
  });
});

describe('Ministerio de Hacienda Integration and HaciendaService', () => {
  test('returns structured taxpayer verdict on 200 OK for valid 10-digit legal_id', async () => {
    const mockHttp = {
      async get(_url, { params }) {
        expect(params.identificacion).toBe('3101845920');
        return {
          status: 200,
          data: {
            nombre: 'TALLER MOTOASAP SOCIEDAD ANONIMA',
            tipoIdentificacion: '02',
            regimen: { codigo: 0, descripcion: 'Régimen Tradicional' },
            situacion: { estado: 'Inscrito' },
            actividades: [
              {
                codigo: '454001',
                descripcion: 'Mantenimiento y reparación de motocicletas',
                estado: 'A',
              },
            ],
          },
        };
      },
    };

    const haciendaClient = createHaciendaIntegration({
      httpClient: mockHttp,
      config: { apiUrl: 'https://hacienda.mock/fe/ae', timeoutMs: 5000 },
    });
    const repo = createInMemoryIntegrationRepo();
    const service = createHaciendaService({ haciendaClient, integrationRepo: repo });

    const dictamen = await service.verifyTaxpayerId('3-101-845920', { id: 1, role: 'admin' });

    expect(dictamen.validFormat).toBe(true);
    expect(dictamen.found).toBe(true);
    expect(dictamen.activeTaxpayer).toBe(true);
    expect(dictamen.businessName).toBe('TALLER MOTOASAP SOCIEDAD ANONIMA');
    expect(dictamen.taxRegime).toBe('Régimen Tradicional');
    expect(dictamen.disclaimer).toBe(
      'Coincidencia tributaria pública; la aprobación comercial requiere revisión documental del Administrador.'
    );
    expect(repo.auditLogs[0].provider).toBe('HACIENDA');
    expect(repo.auditLogs[0].status).toBe('exitoso');
  });

  test('handles 404 taxpayer not found cleanly and rejects invalid ID format with 400 without HTTP call', async () => {
    let httpCalled = false;
    const mockHttp = {
      async get() {
        httpCalled = true;
        const err = new Error('Not Found');
        err.response = { status: 404 };
        throw err;
      },
    };

    const haciendaClient = createHaciendaIntegration({
      httpClient: mockHttp,
      config: { apiUrl: 'https://hacienda.mock/fe/ae', timeoutMs: 5000 },
    });
    const repo = createInMemoryIntegrationRepo();
    const service = createHaciendaService({ haciendaClient, integrationRepo: repo });

    // 400 formato inválido sin invocar HTTP externo
    await expect(service.verifyTaxpayerId('ABC-123')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_TAX_ID_FORMAT',
    });
    expect(httpCalled).toBe(false);

    // 404 contribuyente no encontrado (9 dígitos cédula física)
    const notFoundDictamen = await service.verifyTaxpayerId('1-1234-5678');
    expect(httpCalled).toBe(true);
    expect(notFoundDictamen.validFormat).toBe(true);
    expect(notFoundDictamen.found).toBe(false);
    expect(notFoundDictamen.activeTaxpayer).toBe(false);
    expect(repo.auditLogs[0].status).toBe('no_encontrado');
  });
});

describe('Deterministic PricingService (Modalidad A vs Modalidad B)', () => {
  test('calculates exact USD and CRC breakdown for Modalidad A vs Modalidad B using BCCR sell rate', async () => {
    const repo = createInMemoryIntegrationRepo([
      {
        id: 1,
        currency: 'USD',
        buy_rate: 506.4,
        sell_rate: 512.8,
        effective_date: '2026-11-30',
        source: 'BCCR',
        status: 'exitoso',
        updated_at: new Date(),
      },
    ]);

    const rateService = createExchangeRateService({
      bccrClient: { async fetchOfficialRates() { return { ok: false, reason: 'unused' }; } },
      integrationRepo: repo,
    });
    const pricingService = createPricingService({ rateService });

    const conversion = await rateService.convertUsdToCrc(100, 'venta');
    expect(conversion.amount_crc).toBe(51280);

    const quote = await pricingService.calculateComparativePricing({
      part_price_usd: 150,
      weight_kg: 1.5,
      delivery_zone: 'gam',
      customs_duty_rate: 0.1,
    });

    // Modalidad A: 150 USD * 512.80 = 76920.00 CRC, cargos logísticos en 0
    expect(quote.modality_a.total_usd).toBe(150);
    expect(quote.modality_a.total_crc).toBe(76920);
    expect(quote.modality_a.freight_usd).toBe(0);
    expect(quote.modality_a.customs_usd).toBe(0);
    expect(quote.modality_a.delivery_usd).toBe(0);

    // Modalidad B:
    // Flete (1.5kg <= 3kg) = 28.00
    // CIF = 150 + 28 = 178.00
    // Arancel (10%) = 17.80; IVA (13% de 195.80) = 25.45; Gestión aduanal = 12.00 => customs = 55.25
    // Entrega GAM = 8.00
    // Total USD = 150 + 28 + 55.25 + 8 = 241.25
    // Total CRC = 241.25 * 512.80 = 123713.00
    expect(quote.modality_b.freight_usd).toBe(28);
    expect(quote.modality_b.customs_usd).toBe(55.25);
    expect(quote.modality_b.delivery_usd).toBe(8);
    expect(quote.modality_b.total_usd).toBe(241.25);
    expect(quote.modality_b.total_crc).toBe(123713);
    expect(quote.difference_usd).toBe(91.25);
    expect(quote.difference_crc).toBe(46793);
  });

  test('GET /api/v1/integrations/bccr/history requiere JWT y retorna historial real desde Sequelize', async () => {
    const repo = createInMemoryIntegrationRepo([
      {
        id: 1,
        currency: 'USD',
        buy_rate: 505.2,
        sell_rate: 511.4,
        effective_date: '2026-12-01',
        source: 'BCCR',
        status: 'exitoso',
      },
      {
        id: 2,
        currency: 'USD',
        buy_rate: 506.4,
        sell_rate: 512.8,
        effective_date: '2026-12-02',
        source: 'BCCR',
        status: 'exitoso',
      },
    ]);
    const unitSvc = createExchangeRateService({ integrationRepo: repo });
    const unitHistory = await unitSvc.getRateHistory({ limit: 10 });
    expect(unitHistory).toHaveLength(2);
    expect(unitHistory[0].effective_date).toBe('2026-12-02');

    const unauthRes = await request(app).get('/api/v1/integrations/bccr/history');
    expect(unauthRes.status).toBe(401);

    const findSpy = jest.spyOn(ExchangeRateLog, 'findAll').mockResolvedValueOnce([
      {
        id: 12,
        currency: 'USD',
        buy_rate: 507.1,
        sell_rate: 513.5,
        effective_date: '2026-12-10',
        source: 'BCCR',
        status: 'exitoso',
        created_at: new Date('2026-12-10T07:00:00Z'),
        updated_at: new Date('2026-12-10T07:00:00Z'),
      },
    ]);

    try {
      const token = jwt.sign(
        { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
        env.jwt.secret,
        { expiresIn: '1h' }
      );
      const httpRes = await request(app)
        .get('/api/v1/integrations/bccr/history?limit=15')
        .set('Authorization', `Bearer ${token}`);

      expect(httpRes.status).toBe(200);
      expect(httpRes.body.success).toBe(true);
      expect(httpRes.body.data).toHaveLength(1);
      expect(httpRes.body.data[0].sell_rate).toBe(513.5);
      expect(httpRes.body.data[0].effective_date).toBe('2026-12-10');
    } finally {
      findSpy.mockRestore();
      await sequelize.close().catch(() => {});
    }
  });
});
