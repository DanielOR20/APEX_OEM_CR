import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  encryptPII,
  decryptPII,
  maskPII,
  isEncryptedPII,
} from '../utils/cryptoVault.js';
import {
  guardServerComputedFieldsMiddleware,
  requestSanitizer,
} from '../middlewares/requestSanitizer.js';
import {
  computeServerLoyaltyMetrics,
  createLoyaltyService,
} from '../services/loyaltyService.js';
import { createAuthService } from '../services/authService.js';
import { models } from '../models/index.js';
import { LEGAL_POLICY_TYPES, USER_ROLES, USER_STATUSES } from '../config/constants.js';
import * as migUsers from '../migrations/202612020001-extend-users-and-workshops.js';
import * as migTables from '../migrations/202612020002-create-loyalty-payment-telemetry-tables.js';

function createMemoryAuthContext() {
  const users = [];
  const otps = [];
  const consents = [];
  const auditLogs = [];

  const policies = [
    { id: 1, policy_type: LEGAL_POLICY_TYPES.PRIVACIDAD, version: '2026.1', is_active: true },
    { id: 2, policy_type: LEGAL_POLICY_TYPES.TERMINOS, version: '2026.1', is_active: true },
  ];

  const userRepo = {
    async findByEmail(email) {
      const target = String(email).toLowerCase();
      return users.find((u) => u.email === target) || null;
    },
    async findByGoogleId(gid) {
      return users.find((u) => u.google_id === gid) || null;
    },
    async findByPhone(phone) {
      return users.find((u) => u.phone === phone) || null;
    },
    async findById(id) {
      const found = users.find((u) => u.id === id);
      return found ? { ...found, consents: consents.filter((c) => c.user_id === id) } : null;
    },
    async createUser(data) {
      const created = {
        id: users.length + 1,
        completed_orders_count: 0,
        is_trusted_customer: false,
        phone_verified: false,
        ...data,
      };
      users.push(created);
      const safe = { ...created };
      delete safe.password_hash;
      return safe;
    },
    async updateProfileOrStatus(userId, updates) {
      const idx = users.findIndex((u) => u.id === userId);
      if (idx < 0) return null;
      users[idx] = { ...users[idx], ...updates };
      const safe = { ...users[idx] };
      delete safe.password_hash;
      return safe;
    },
    async createPhoneOtp({ phone, code_hash, expires_at }) {
      for (const o of otps) {
        if (o.phone === phone && !o.used) o.used = true;
      }
      const created = {
        id: otps.length + 1,
        phone,
        code_hash,
        attempts: 0,
        max_attempts: 3,
        expires_at,
        used: false,
      };
      otps.push(created);
      return created;
    },
    async findActivePhoneOtp(phone) {
      const now = Date.now();
      return (
        otps
          .filter((o) => o.phone === phone && !o.used && new Date(o.expires_at).getTime() > now)
          .pop() || null
      );
    },
    async registerPhoneOtpAttempt(otpId, { nextAttempts, markUsed }) {
      const rec = otps.find((o) => o.id === otpId);
      if (!rec) return null;
      rec.attempts = nextAttempts;
      if (markUsed) rec.used = true;
      return rec;
    },
  };

  const authService = createAuthService({
    userRepo,
    legalRepo: {
      async getActivePolicies() {
        return policies;
      },
      async recordConsent(entry) {
        const c = { id: consents.length + 1, ...entry };
        consents.push(c);
        return c;
      },
      async getUserConsents(uid) {
        return consents.filter((c) => c.user_id === uid);
      },
    },
    auditRepo: {
      async logAction(entry) {
        auditLogs.push(entry);
        return entry;
      },
    },
    runInTransaction: (cb) => cb({ id: 'tx-mock' }),
    waClient: {
      async sendTextMessage() {
        return { ok: true, simulated: true };
      },
    },
    googleClientId: '',
  });

  return { users, otps, consents, auditLogs, userRepo, authService };
}

describe('OWASP Hardening, Google/Phone Auth, Delivery Profile & Loyalty Server Rules', () => {
  test('requestSanitizer and guardServerComputedFieldsMiddleware block XSS, NoSQL injection, and forged server trust flags', () => {
    const req = {
      body: {
        full_name: 'Carlos <script>evil()</script>',
        province: 'San José',
        $where: '1 == 1',
        is_trusted_customer: true,
        completed_orders_count: 99,
        free_vouchers_available: 10,
        phone_verified: true,
        exact_address: 'A'.repeat(200),
      },
      params: { id: '<iframe>1</iframe>' },
      query: { q: 'javascript:alert(1)' },
    };

    requestSanitizer(req, {}, () => {});
    guardServerComputedFieldsMiddleware(req, {}, () => {});

    expect(req.body.full_name).not.toContain('<script>');
    expect(req.body.$where).toBeUndefined();
    expect(req.body.is_trusted_customer).toBeUndefined();
    expect(req.body.completed_orders_count).toBeUndefined();
    expect(req.body.free_vouchers_available).toBeUndefined();
    expect(req.body.phone_verified).toBeUndefined();
    expect(req.params.id).not.toContain('<iframe');
    expect(req.query.q).not.toContain('javascript:');
  });

  test('LoyaltyService calculates free maintenance vouchers strictly on the server (1 per 5 oil changes)', async () => {
    expect(computeServerLoyaltyMetrics({ oilChangeCount: 3, redeemedVouchers: 0 })).toMatchObject({
      free_vouchers_available: 0,
    });
    expect(computeServerLoyaltyMetrics({ oilChangeCount: 4, redeemedVouchers: 0 })).toMatchObject({
      free_vouchers_available: 1,
    });

    const accounts = [];
    const logs = [];
    const loyaltySvc = createLoyaltyService({
      accountModel: {
        async findOrCreate({ where, defaults }) {
          let found = accounts.find(
            (a) => a.user_id === where.user_id && a.motorcycle_id === where.motorcycle_id
          );
          if (!found) {
            found = {
              id: accounts.length + 1,
              ...defaults,
              async update(patch) {
                Object.assign(this, patch);
                return this;
              },
            };
            accounts.push(found);
          }
          return [found, false];
        },
      },
      logModel: {
        async create(entry) {
          const rec = { id: logs.length + 1, ...entry };
          logs.push(rec);
          return rec;
        },
      },
      workshopModel: {
        async findOne() {
          return {
            id: 7,
            user_id: 20,
            approval_status: 'aprobado',
            participates_in_loyalty: true,
          };
        },
      },
      runInTransaction: (cb) => cb({ id: 'tx-loyalty' }),
    });

    // Buyer cannot self-validate maintenance loyalty services
    await expect(
      loyaltySvc.recordVerifiedService({ id: 1, role: USER_ROLES.COMPRADOR }, { user_id: 1 })
    ).rejects.toMatchObject({ statusCode: 403 });

    for (let i = 1; i <= 4; i += 1) {
      await loyaltySvc.recordVerifiedService(
        { id: 20, role: USER_ROLES.COLABORADOR },
        { user_id: 1, motorcycle_id: 1, service_type: 'cambio_aceite' }
      );
    }
    expect(accounts[0].oil_change_count).toBe(4);
    expect(accounts[0].free_vouchers_available).toBe(1);
  });

  test('Google Auth rejects missing GOOGLE_CLIENT_ID with 401 unless ALLOW_TEST_GOOGLE_SANDBOX=true in test mode and verifies real tokeninfo', async () => {
    const ctx = createMemoryAuthContext();
    const prevSandboxFlag = process.env.ALLOW_TEST_GOOGLE_SANDBOX;
    const prevNodeEnv = process.env.NODE_ENV;
    delete process.env.ALLOW_TEST_GOOGLE_SANDBOX;

    try {
      // Sin GOOGLE_CLIENT_ID ni ALLOW_TEST_GOOGLE_SANDBOX=true -> rechaza 401 (fail-closed)
      await expect(
        ctx.authService.authenticateWithGoogle({
          email: 'rider.cr@gmail.com',
          full_name: 'Rider Costa Rica',
        })
      ).rejects.toMatchObject({ statusCode: 401, code: 'GOOGLE_AUTH_NOT_CONFIGURED' });

      // En development/production nunca permite modo sandbox aunque la bandera esté en true
      process.env.ALLOW_TEST_GOOGLE_SANDBOX = 'true';
      process.env.NODE_ENV = 'development';
      await expect(
        ctx.authService.authenticateWithGoogle({
          email: 'rider.cr@gmail.com',
          full_name: 'Rider Costa Rica',
        })
      ).rejects.toMatchObject({ statusCode: 401, code: 'GOOGLE_AUTH_NOT_CONFIGURED' });

      // Únicamente en NODE_ENV=test con ALLOW_TEST_GOOGLE_SANDBOX=true permite simulación de prueba
      process.env.NODE_ENV = 'test';
      const resSandbox = await ctx.authService.authenticateWithGoogle({
        email: 'rider.cr@gmail.com',
        full_name: 'Rider Costa Rica',
      });
      expect(resSandbox.token).toBeTruthy();
      expect(resSandbox.user.email).toBe('rider.cr@gmail.com');
      expect(resSandbox.is_new_user).toBe(true);
      expect(ctx.consents.length).toBe(2);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevSandboxFlag === undefined) {
        delete process.env.ALLOW_TEST_GOOGLE_SANDBOX;
      } else {
        process.env.ALLOW_TEST_GOOGLE_SANDBOX = prevSandboxFlag;
      }
    }

    // Verified Google Client ID flow via mocked Google tokeninfo endpoint
    const strictGoogleAuth = createAuthService({
      userRepo: ctx.userRepo,
      legalRepo: {
        async getActivePolicies() {
          return [];
        },
        async recordConsent() {},
      },
      auditRepo: { async logAction() {} },
      runInTransaction: (cb) => cb({}),
      googleClientId: '12345.apps.googleusercontent.com',
      fetchFn: async () => ({
        ok: true,
        async json() {
          return {
            aud: '12345.apps.googleusercontent.com',
            sub: 'google-sub-9988',
            email: 'rider.cr@gmail.com',
            email_verified: 'true',
            name: 'Rider Costa Rica',
          };
        },
      }),
    });
    const verifiedRes = await strictGoogleAuth.authenticateWithGoogle({
      credential: 'fake.jwt.token',
    });
    expect(verifiedRes.is_new_user).toBe(false);
    expect(verifiedRes.user.google_id).toBe('google-sub-9988');
  });

  test('Phone +506 OTP enforces 3 max attempts, validates 6-digit code, and saves delivery profile', async () => {
    const ctx = createMemoryAuthContext();
    const reqRes = await ctx.authService.requestPhoneOtp({ phone: '+506 8845-2210' });
    expect(reqRes.sent).toBe(true);
    expect(reqRes.phone).toBe('+506 8845-2210');
    expect(reqRes.dev_otp_preview).toMatch(/^\d{6}$/);

    // First wrong code attempt leaves attempts = 1
    await expect(
      ctx.authService.verifyPhoneOtp({ phone: '+506 8845-2210', code: '000000' })
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(ctx.otps[0].attempts).toBe(1);

    // Valid code logs in / registers verified buyer
    const loginRes = await ctx.authService.verifyPhoneOtp({
      phone: '+506 8845-2210',
      code: reqRes.dev_otp_preview,
      full_name: 'Carlos Vargas',
    });
    expect(loginRes.token).toBeTruthy();
    expect(loginRes.user.phone_verified).toBe(true);
    expect(loginRes.user.status).toBe(USER_STATUSES.ACTIVO);

    // Second request: test max 3 invalid attempts lockout
    await ctx.authService.requestPhoneOtp({ phone: '88459999' });
    await expect(ctx.authService.verifyPhoneOtp({ phone: '88459999', code: '111111' })).rejects.toMatchObject({ code: 'INVALID_OTP_CODE' });
    await expect(ctx.authService.verifyPhoneOtp({ phone: '88459999', code: '222222' })).rejects.toMatchObject({ code: 'INVALID_OTP_CODE' });
    await expect(ctx.authService.verifyPhoneOtp({ phone: '88459999', code: '333333' })).rejects.toMatchObject({ code: 'OTP_MAX_ATTEMPTS_EXCEEDED' });

    // Delivery profile saves Costa Rica province/canton/district/national_id & strips forged trust flag
    const updatedProfile = await ctx.authService.updateDeliveryProfile(loginRes.user.id, {
      full_name: 'Carlos Vargas Mora',
      national_id: '1-1456-0789',
      phone: '+506 8845-2210',
      province: 'Cartago',
      canton: 'La Unión',
      district: 'Tres Ríos',
      exact_address: '150m sur del parque central, portón negro',
      is_trusted_customer: true, // Ignorado
    });
    expect(updatedProfile.province).toBe('Cartago');
    expect(updatedProfile.national_id).toBe('1-1456-0789');
    expect(updatedProfile.is_trusted_customer).toBe(false);
  });

  test('cryptoVault encrypts PII with AES-256-GCM, prevents secret leakage via User defaultScope, and hashes OTP with bcrypt', async () => {
    const sampleCedula = '1-1456-0789';
    const sampleAddress = 'Escazú, San Rafael, 200m norte de Multiplaza';

    const cipherCedula = encryptPII(sampleCedula);
    const cipherAddress = encryptPII(sampleAddress);

    expect(isEncryptedPII(cipherCedula)).toBe(true);
    expect(isEncryptedPII(cipherAddress)).toBe(true);
    expect(cipherCedula).not.toContain(sampleCedula);
    expect(encryptPII(cipherCedula)).toBe(cipherCedula); // Idempotente
    expect(decryptPII(cipherCedula)).toBe(sampleCedula);
    expect(decryptPII(cipherAddress)).toBe(sampleAddress);

    // Integridad AES-256-GCM: alterar un byte debe invalidar el authTag
    const parts = cipherCedula.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${'ff'.repeat(16)}:${parts[4]}`;
    expect(() => decryptPII(tampered)).toThrow();

    expect(maskPII(cipherCedula, 'national_id')).toBe('1******0789');
    expect(maskPII(cipherAddress, 'exact_address')).toContain('[DIRECCIÓN PROTEGIDA]');

    // Verifica exclusión obligatoria de secretos en defaultScope de Sequelize
    expect(models.User.options.defaultScope?.attributes?.exclude).toContain('password_hash');
    expect(models.PhoneOtpCode.options.defaultScope?.attributes?.exclude).toContain('code_hash');

    // Verifica que requestPhoneOtp almacena OTP usando bcrypt >= 10 rondas
    const ctx = createMemoryAuthContext();
    await ctx.authService.requestPhoneOtp({ phone: '88776655' });
    expect(ctx.otps[0].code_hash.startsWith('$2')).toBe(true);
    expect(bcrypt.getRounds(ctx.otps[0].code_hash)).toBeGreaterThanOrEqual(10);
  });

  test('New Sequelize models and 20261202 migrations are properly registered', () => {
    for (const modelName of [
      'PhoneOtpCode',
      'LoyaltyAccount',
      'LoyaltyServiceLog',
      'PaymentTransaction',
      'HourMeterDevice',
      'MotorHourReading',
      'MotorcycleMaintenancePlan',
      'CompatibleHardwareItem',
    ]) {
      expect(models[modelName]).toBeDefined();
    }
    expect(typeof migUsers.up).toBe('function');
    expect(typeof migTables.up).toBe('function');
    expect(crypto.randomInt(100000, 1000000)).toBeGreaterThanOrEqual(100000);
  });

  test('forgotPassword envía código OTP de 6 dígitos mediante gmailClient/resetCodeNotifier y maneja errores de correo sin romper el flujo', async () => {
    const users = [
      {
        id: 10,
        full_name: 'María Rojas',
        email: 'maria.reset@apexcr.com',
        role: USER_ROLES.COMPRADOR,
        status: USER_STATUSES.ACTIVO,
      },
    ];
    const resetTokens = [];
    const auditLogs = [];
    const sentMessages = [];
    let shouldFailSend = false;

    const authSvc = createAuthService({
      userRepo: {
        async findByEmail(email) {
          return users.find((u) => u.email === String(email).toLowerCase()) || null;
        },
        async createPasswordResetToken(data) {
          const rec = { id: resetTokens.length + 1, ...data };
          resetTokens.push(rec);
          return rec;
        },
      },
      legalRepo: { async getActivePolicies() { return []; }, async recordConsent() {} },
      auditRepo: {
        async logAction(entry) {
          const rec = { id: auditLogs.length + 1, ...entry };
          auditLogs.push(rec);
          return rec;
        },
      },
      emailClient: {
        async sendEmail(msg) {
          if (shouldFailSend) {
            throw new Error('SMTP connection timeout');
          }
          sentMessages.push(msg);
          return { ok: true, provider: 'gmail_smtp_tls' };
        },
      },
      runInTransaction: (cb) => cb({}),
    });

    const okRes = await authSvc.forgotPassword('maria.reset@apexcr.com');
    expect(okRes.message).toContain('15 minutos');
    expect(resetTokens).toHaveLength(1);
    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].to).toBe('maria.reset@apexcr.com');
    expect(sentMessages[0].subject).toContain('Código de recuperación');
    expect(sentMessages[0].html).toMatch(/\b\d{6}\b/);
    expect(sentMessages[0].html).toContain('15 minutos');
    expect(sentMessages[0].html).toContain('Advertencia de seguridad');

    // Si Gmail/SMTP falla, registra auditoría PASSWORD_RESET_EMAIL_FAILED sin romper la respuesta
    shouldFailSend = true;
    const errSpy = console.error;
    console.error = () => {};
    try {
      const safeRes = await authSvc.forgotPassword('maria.reset@apexcr.com');
      expect(safeRes.message).toContain('15 minutos');
      expect(auditLogs.some((a) => a.action === 'PASSWORD_RESET_EMAIL_FAILED')).toBe(true);
    } finally {
      console.error = errSpy;
    }
  });
});
