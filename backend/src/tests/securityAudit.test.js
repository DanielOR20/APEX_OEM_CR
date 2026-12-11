import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env, validateProductionSecrets } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { sequelize } from '../config/database.js';
import { User } from '../models/index.js';
import { app } from '../app.js';
import { encryptPII } from '../utils/cryptoVault.js';
import { authService } from '../services/authService.js';
import { login as loginController, logout as logoutController } from '../controllers/authController.js';
import { csrfProtectionMiddleware } from '../middlewares/csrfProtectionMiddleware.js';
import { verifyWebhookAuth } from '../middlewares/webhookAuthMiddleware.js';
import { createAiAgentService } from '../services/aiAgentService.js';
import {
  EVIDENCES_DIR,
  validateMagicBytesBuffer,
  verifyUploadedFileSignature,
} from '../middlewares/uploadMiddleware.js';
import { sanitizeMiddleware } from '../middlewares/sanitizeMiddleware.js';
import {
  assertSafeEvidenceOrExternalUrl,
  validateSafeExternalUrl,
} from '../utils/ssrfGuard.js';

describe('Paso 9: Offensive Security Audit (Magic Bytes, Anti-XSS, Anti-SSRF & CORS Allowlist)', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('blocks forged .exe renamed to .png via magic-byte inspection and deletes file from disk', async () => {
    // 1. Validación unitaria directa de buffers binarios (magic numbers)
    const realPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const realGlb = Buffer.from([0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00]);
    const fakeExeAsPng = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // MZ header

    expect(validateMagicBytesBuffer(realPng, '.png').ok).toBe(true);
    expect(validateMagicBytesBuffer(realGlb, '.glb').ok).toBe(true);
    expect(validateMagicBytesBuffer(fakeExeAsPng, '.png').ok).toBe(false);

    // 2. Verificación de borrado en disco ante firma inválida
    fs.mkdirSync(EVIDENCES_DIR, { recursive: true });
    const tempForgedPath = path.join(EVIDENCES_DIR, 'temp-forged-test.png');
    fs.writeFileSync(tempForgedPath, fakeExeAsPng);
    expect(fs.existsSync(tempForgedPath)).toBe(true);

    let capturedErr = null;
    verifyUploadedFileSignature(
      { file: { originalname: 'malware.png', path: tempForgedPath } },
      {},
      (err) => {
        capturedErr = err;
      }
    );

    expect(capturedErr).toBeDefined();
    expect(capturedErr.statusCode).toBe(400);
    expect(capturedErr.code).toBe('INVALID_FILE_SIGNATURE');
    expect(fs.existsSync(tempForgedPath)).toBe(false);

    // 3. Prueba HTTP real vía supertest contra POST /api/v1/uploads/evidence
    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const filesBefore = fs.readdirSync(EVIDENCES_DIR);
    const uploadRes = await request(app)
      .post('/api/v1/uploads/evidence')
      .set('Authorization', `Bearer ${buyerToken}`)
      .attach('file', fakeExeAsPng, {
        filename: 'forged-invoice.png',
        contentType: 'image/png',
      });

    expect(uploadRes.status).toBe(400);
    expect(uploadRes.body.error.code).toBe('INVALID_FILE_SIGNATURE');
    const filesAfter = fs.readdirSync(EVIDENCES_DIR);
    expect(filesAfter).toEqual(filesBefore);
  });

  test('neutralizes XSS payloads (<script>, <iframe>, javascript:, on*=) in req.body and req.query while preserving passwords', () => {
    const req = {
      body: {
        full_name: 'Juan <script>alert(1)</script>Pérez',
        description: '<iframe src="https://evil.test"></iframe>Texto <img onerror=alert(2) src=x>',
        link: 'javascript:alert(3)',
        password: 'My<script>StrongPass1',
        nested: {
          note: 'hola\0mundo',
        },
      },
      query: {
        q: '<script>alert(document.cookie)</script>cilindro',
      },
    };

    let nextCalled = false;
    sanitizeMiddleware(req, {}, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(true);
    expect(req.body.full_name).toBe('Juan Pérez');
    expect(req.body.description).not.toContain('<iframe');
    expect(req.body.description).not.toContain('onerror=');
    expect(req.body.link).not.toContain('javascript:');
    expect(req.body.nested.note).toBe('holamundo');
    // No altera contraseñas
    expect(req.body.password).toBe('My<script>StrongPass1');
    expect(req.query.q).toBe('cilindro');
  });

  test('blocks SSRF targets (cloud metadata, localhost, private IPv4) and permits safe HTTPS external URLs', () => {
    const metadataAttempt = validateSafeExternalUrl('http://169.254.169.254/latest/meta-data');
    expect(metadataAttempt.safe).toBe(false);

    const localhostAttempt = validateSafeExternalUrl('http://localhost:3306');
    expect(localhostAttempt.safe).toBe(false);

    const loopbackHttps = validateSafeExternalUrl('https://127.0.0.1/admin');
    expect(loopbackHttps.safe).toBe(false);

    const privateClassA = validateSafeExternalUrl('https://10.0.0.15/internal');
    expect(privateClassA.safe).toBe(false);

    const privateClassB = validateSafeExternalUrl('https://172.16.0.10/service');
    expect(privateClassB.safe).toBe(false);

    const privateClassC = validateSafeExternalUrl('https://192.168.1.50/router');
    expect(privateClassC.safe).toBe(false);

    const safeExternal = validateSafeExternalUrl('https://cdn.apexcr.com/evidences/doc.pdf');
    expect(safeExternal.safe).toBe(true);

    expect(() =>
      assertSafeEvidenceOrExternalUrl('http://169.254.169.254/latest/meta-data')
    ).toThrow();
    expect(assertSafeEvidenceOrExternalUrl('/uploads/evidences/recibo.png')).toBe(
      '/uploads/evidences/recibo.png'
    );
  });

  test('rejects unauthorized CORS origins (403) and allows whitelisted frontend origin (200)', async () => {
    const blockedCors = await request(app)
      .get('/api/v1/catalog/vehicles')
      .set('Origin', 'https://malicious-site.example.com');

    expect(blockedCors.status).toBe(403);
    expect(blockedCors.body.success).toBe(false);
    expect(blockedCors.body.error.code).toBe('CORS_ORIGIN_FORBIDDEN');

    const allowedCors = await request(app)
      .get('/api/docs.json')
      .set('Origin', 'http://localhost:5173');

    expect(allowedCors.status).toBe(200);
    expect(allowedCors.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  test('exige JWT_SECRET y DATA_ENCRYPTION_KEY (>= 32 caracteres) en producción y bloquea respaldo inseguro en cryptoVault', () => {
    const exitCalls = [];
    const loggedErrors = [];
    const fakeLogger = { error: (msg) => loggedErrors.push(msg) };

    const badEmpty = validateProductionSecrets({
      activeNodeEnv: 'production',
      jwtSecret: '',
      dataEncryptionKey: '',
      exitFn: (code) => exitCalls.push(code),
      logger: fakeLogger,
    });
    expect(badEmpty.ok).toBe(false);
    expect(exitCalls).toEqual([1]);
    expect(loggedErrors[0]).toContain('JWT_SECRET');
    expect(loggedErrors[0]).toContain('DATA_ENCRYPTION_KEY');

    const shortExitCalls = [];
    const badShort = validateProductionSecrets({
      activeNodeEnv: 'production',
      jwtSecret: '1234567890123456',
      dataEncryptionKey: 'clave_corta',
      exitFn: (code) => shortExitCalls.push(code),
      logger: fakeLogger,
    });
    expect(badShort.ok).toBe(false);
    expect(shortExitCalls).toEqual([1]);

    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.DATA_ENCRYPTION_KEY;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.DATA_ENCRYPTION_KEY;
      expect(() => encryptPII('1-1111-1111')).toThrow(/DATA_ENCRYPTION_KEY/i);

      process.env.DATA_ENCRYPTION_KEY = 'demasiado_corta';
      expect(() => encryptPII('1-1111-1111')).toThrow(/DATA_ENCRYPTION_KEY/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevKey === undefined) delete process.env.DATA_ENCRYPTION_KEY;
      else process.env.DATA_ENCRYPTION_KEY = prevKey;
    }
  });

  test('webhook de WhatsApp opera fail-closed (401 sin firma o sin WHATSAPP_APP_SECRET) y acepta HMAC válido', async () => {
    const prevSecret = process.env.WHATSAPP_APP_SECRET;
    try {
      delete process.env.WHATSAPP_APP_SECRET;

      const noAuthRes = await request(app)
        .post('/api/v1/integrations/whatsapp/webhook')
        .send({ phone: '50688887777', message: 'Hola' });
      expect(noAuthRes.status).toBe(401);

      const missingSecretErr = await new Promise((resolve) => {
        verifyWebhookAuth(
          { headers: { 'x-hub-signature-256': 'sha256=deadbeef' }, body: { test: true } },
          {},
          (err) => resolve(err)
        );
      });
      expect(missingSecretErr.statusCode).toBe(401);

      process.env.WHATSAPP_APP_SECRET = 'meta_whatsapp_super_secret_key_2026';
      const bodyObj = { entry: [] };
      const rawBuf = Buffer.from(JSON.stringify(bodyObj), 'utf8');
      const goodSig = `sha256=${crypto
        .createHmac('sha256', process.env.WHATSAPP_APP_SECRET)
        .update(rawBuf)
        .digest('hex')}`;

      const badHmacErr = await new Promise((resolve) => {
        verifyWebhookAuth(
          { headers: { 'x-hub-signature-256': 'sha256=firma_falsa' }, rawBody: rawBuf, body: bodyObj },
          {},
          (err) => resolve(err)
        );
      });
      expect(badHmacErr.statusCode).toBe(401);

      const reqValid = {
        headers: { 'x-hub-signature-256': goodSig },
        rawBody: rawBuf,
        body: bodyObj,
      };
      const goodNext = await new Promise((resolve) => {
        verifyWebhookAuth(reqValid, {}, (err) => resolve(err || 'OK'));
      });
      expect(goodNext).toBe('OK');
      expect(reqValid.webhookChannel).toBe('meta_cloud_api');
    } finally {
      if (prevSecret === undefined) delete process.env.WHATSAPP_APP_SECRET;
      else process.env.WHATSAPP_APP_SECRET = prevSecret;
    }
  });

  test('authenticateJWT valida rol y status en vivo desde User.findByPk y protege /uploads privados', async () => {
    const adminToken = jwt.sign(
      { id: 77, email: 'exadmin@apexcr.com', role: USER_ROLES.ADMIN, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const findSpy = jest.spyOn(User, 'findByPk');
    try {
      // Usuario eliminado -> 401
      findSpy.mockResolvedValueOnce(null);
      const deletedRes = await request(app)
        .get('/api/v1/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(deletedRes.status).toBe(401);
      expect(deletedRes.body.error.code).toBe('USER_NOT_FOUND');

      // Usuario suspendido -> 403
      findSpy.mockResolvedValueOnce({
        id: 77,
        email: 'exadmin@apexcr.com',
        role: USER_ROLES.ADMIN,
        status: USER_STATUSES.SUSPENDIDO,
      });
      const suspendedRes = await request(app)
        .get('/api/v1/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(suspendedRes.status).toBe(403);
      expect(suspendedRes.body.error.code).toBe('ACCOUNT_INACTIVE');

      // Usuario degradado a comprador en BD aunque su JWT aún diga admin -> 403 RBAC
      findSpy.mockResolvedValueOnce({
        id: 77,
        email: 'exadmin@apexcr.com',
        role: USER_ROLES.COMPRADOR,
        status: USER_STATUSES.ACTIVO,
      });
      const demotedRes = await request(app)
        .get('/api/v1/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(demotedRes.status).toBe(403);
      expect(demotedRes.body.error.code).toBe('FORBIDDEN');
    } finally {
      findSpy.mockRestore();
    }

    // Rutas privadas bajo /uploads requieren JWT (evidences, warranties, identifications y traversal)
    const noJwtEvidence = await request(app).get('/uploads/evidences/factura-privada.pdf');
    expect(noJwtEvidence.status).toBe(401);

    const noJwtWarranty = await request(app).get('/uploads/warranties/reclamo-10.jpg');
    expect(noJwtWarranty.status).toBe(401);

    const traversalRes = await request(app).get('/uploads/models3d/%2e%2e/evidences/secreto.pdf');
    expect(traversalRes.status).toBe(401);

    // Subcarpetas públicas de medios (ej. avatars) siguen siendo servidas estáticamente
    const publicAvatarRes = await request(app).get('/uploads/avatars/no-existe.png');
    expect(publicAvatarRes.status).toBe(404);
  });

  test('aiAgentService previene IDOR en compatibilidad y recomendaciones cuando el actor no es admin/auditor', async () => {
    const requestedGarageUserIds = [];
    const requestedWishlistUserIds = [];

    const aiSvc = createAiAgentService({
      models: {
        UserGarage: {
          async findAll({ where }) {
            requestedGarageUserIds.push(where.user_id);
            return [];
          },
        },
        OemPart: {
          async findAll() {
            return [];
          },
          async findOne() {
            return null;
          },
        },
        User: {
          async findOne() {
            return { id: 999 };
          },
        },
      },
      wishlistSvc: {
        async getComplementaryRecommendations(userId) {
          requestedWishlistUserIds.push(userId);
          return {
            totalOrders: 0,
            discountEligible: false,
            discountPercent: 0,
            ordersRemainingForDiscount: 3,
            progressMessage: 'ok',
            recommendations: [],
            sources_cited: ['orders'],
          };
        },
      },
    });

    await aiSvc.runCompatibilityAndGarageAgent(
      { id: 4, role: USER_ROLES.COMPRADOR },
      { oem_code: 'B2W-11311-00-00', user_id: 999 }
    );
    expect(requestedGarageUserIds).toEqual([4]);

    await aiSvc.runComplementaryRecommendationsAgent(
      { id: 4, role: USER_ROLES.COMPRADOR },
      { user_id: 999 }
    );
    expect(requestedWishlistUserIds).toEqual([4]);

    await aiSvc.runComplementaryRecommendationsAgent(
      { id: 1, role: USER_ROLES.ADMIN },
      { user_id: 88 }
    );
    expect(requestedWishlistUserIds).toEqual([4, 88]);
  });

  test('env.js elimina literales fallback, usa secretos efímeros en test y bloquea arranque en development sin JWT_SECRET', () => {
    const envSource = fs.readFileSync(
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../config/env.js'),
      'utf8'
    );
    expect(envSource).not.toContain('apex_oem_cr_dev_fallback_secret');
    expect(envSource).not.toContain('apex_oem_cr_wa_verify_2026');

    expect(env.jwt.secret).toMatch(/^[a-f0-9]{64}$|.{20,}/);
    expect(env.security.dataEncryptionKey).toBeTruthy();
    expect(env.integrations.whatsapp.verifyToken).toBeTruthy();

    const exitCalls = [];
    const logs = [];
    const devCheck = validateProductionSecrets({
      activeNodeEnv: 'development',
      jwtSecret: '',
      dataEncryptionKey: '',
      exitFn: (c) => exitCalls.push(c),
      logger: { error: (m) => logs.push(m) },
    });
    expect(devCheck.ok).toBe(false);
    expect(exitCalls).toEqual([1]);
    expect(logs[0]).toContain('JWT_SECRET');
  });

  test('cookie httpOnly apex_access_token se establece en login, se autentica en middleware y se limpia en logout + validate() Zod en rutas', async () => {
    const cookieCalls = [];
    const clearedCookies = [];
    const fakeRes = {
      statusCode: 200,
      payload: null,
      cookie(name, val, opts) {
        cookieCalls.push({ name, val, opts });
      },
      clearCookie(name, opts) {
        clearedCookies.push({ name, opts });
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.payload = body;
        return this;
      },
    };

    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const loginSpy = jest.spyOn(authService, 'login').mockResolvedValueOnce({
      token: buyerToken,
      user: { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR },
    });
    const logoutSpy = jest.spyOn(authService, 'logout').mockResolvedValueOnce({ logged_out: true });

    try {
      await loginController(
        { body: { email: 'daniel@apexcr.com', password: 'Comprador1234!' } },
        fakeRes,
        (e) => {
          throw e;
        }
      );

      expect(cookieCalls).toHaveLength(1);
      expect(cookieCalls[0].name).toBe('apex_access_token');
      expect(cookieCalls[0].val).toBe(buyerToken);
      expect(cookieCalls[0].opts.httpOnly).toBe(true);

      // Autentica petición HTTP únicamente vía cookie httpOnly sin Authorization header
      const aiWithCookie = await request(app)
        .get('/api/v1/ai/agents')
        .set('Cookie', `apex_access_token=${encodeURIComponent(buyerToken)}`);
      expect(aiWithCookie.status).toBe(200);

      await logoutController(
        { user: { id: 4 }, headers: { cookie: `apex_access_token=${buyerToken}` } },
        fakeRes,
        (e) => {
          throw e;
        }
      );
      expect(clearedCookies).toHaveLength(1);
      expect(clearedCookies[0].name).toBe('apex_access_token');
    } finally {
      loginSpy.mockRestore();
      logoutSpy.mockRestore();
    }

    // Rutas protegidas por middleware validate() Zod devuelven 400 VALIDATION_ERROR ante payload inválido
    const badLogin = await request(app).post('/api/v1/auth/login').send({ email: 'no-es-correo', password: '' });
    expect(badLogin.status).toBe(400);
    expect(badLogin.body.error.code).toBe('VALIDATION_ERROR');

    const badOrder = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', `apex_access_token=${buyerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ workshop_id: 'no-num', acquisition_mode: '' });
    expect(badOrder.status).toBe(400);
    expect(badOrder.body.error.code).toBe('VALIDATION_ERROR');

    const badPrivacy = await request(app)
      .post('/api/v1/privacy/deletion-request')
      .set('Cookie', `apex_access_token=${buyerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ reason: '12' });
    expect(badPrivacy.status).toBe(400);
    expect(badPrivacy.body.error.code).toBe('VALIDATION_ERROR');

    const badAi = await request(app)
      .post('/api/v1/ai/specialized/execute')
      .set('Cookie', `apex_access_token=${buyerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({});
    expect(badAi.status).toBe(400);
    expect(badAi.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('protección CSRF bloquea POST con cookie desde Origin no permitido o sin X-Requested-With, y app.js omite express.urlencoded', async () => {
    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const noHeaderCookiePost = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', `apex_access_token=${buyerToken}`)
      .send({ workshop_id: 1, acquisition_mode: 'direct_order' });
    expect(noHeaderCookiePost.status).toBe(403);
    expect(noHeaderCookiePost.body.error.code).toBe('CSRF_VALIDATION_FAILED');
    expect(noHeaderCookiePost.body.error.message).toContain('CSRF validation failed');

    const maliciousOriginPost = await request(app)
      .post('/api/v1/orders')
      .set('Origin', 'https://attacker.malicious.test')
      .set('Cookie', `apex_access_token=${buyerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ workshop_id: 1, acquisition_mode: 'direct_order' });
    expect(maliciousOriginPost.status).toBe(403);
    expect(['CORS_ORIGIN_FORBIDDEN', 'CSRF_VALIDATION_FAILED']).toContain(
      maliciousOriginPost.body.error.code
    );

    // Verifica además que csrfProtectionMiddleware por sí solo rechace un Origin no autorizado
    const fakeReqDisallowedOrigin = {
      method: 'POST',
      originalUrl: '/api/v1/orders',
      headers: { cookie: `apex_access_token=${buyerToken}` },
      get(headerName) {
        const lower = String(headerName || '').toLowerCase();
        if (lower === 'origin') return 'https://attacker.malicious.test';
        if (lower === 'x-requested-with') return 'XMLHttpRequest';
        return undefined;
      },
    };
    let csrfNextErr = null;
    csrfProtectionMiddleware(fakeReqDisallowedOrigin, {}, (err) => {
      csrfNextErr = err || null;
    });
    expect(csrfNextErr).toBeTruthy();
    expect(csrfNextErr.statusCode).toBe(403);
    expect(csrfNextErr.code).toBe('CSRF_VALIDATION_FAILED');
    expect(csrfNextErr.message).toContain('CSRF validation failed');

    const maliciousRefererPost = await request(app)
      .post('/api/v1/orders')
      .set('Referer', 'https://attacker.malicious.test/form.html')
      .set('Cookie', `apex_access_token=${buyerToken}`)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ workshop_id: 1, acquisition_mode: 'direct_order' });
    expect(maliciousRefererPost.status).toBe(403);
    expect(maliciousRefererPost.body.error.code).toBe('CSRF_VALIDATION_FAILED');
    expect(maliciousRefererPost.body.error.message).toContain('CSRF validation failed');

    // Webhooks externos siguen exentos de CSRF (responden 401 por firma/secreto, nunca 403 CSRF)
    const webhookWithoutOrigin = await request(app)
      .post('/api/v1/n8n/webhooks/notifications')
      .send({ event: 'order_update' });
    expect(webhookWithoutOrigin.status).toBe(401);

    const testFileDir = path.dirname(fileURLToPath(import.meta.url));
    const appSource = fs.readFileSync(path.resolve(testFileDir, '../app.js'), 'utf8');
    expect(appSource).not.toMatch(/express\.urlencoded\s*\(/);
    expect(appSource).toContain('csrfProtectionMiddleware');
  });

  test('ningún archivo de frontend/src persiste JWT en localStorage ni sessionStorage', () => {
    const testFileDir = path.dirname(fileURLToPath(import.meta.url));
    const frontendSrcDir = path.resolve(testFileDir, '../../../frontend/src');
    const collectedFiles = [];

    function walkDir(dirPath) {
      for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          walkDir(fullPath);
        } else if (/\.(js|jsx)$/i.test(entry.name)) {
          collectedFiles.push(fullPath);
        }
      }
    }

    walkDir(frontendSrcDir);
    expect(collectedFiles.length).toBeGreaterThan(20);

    const tokenStorageWriteOrReadPattern =
      /(?:localStorage|sessionStorage)\.(?:setItem|getItem)\s*\([^)]*(?:token|jwt|access_token)/i;
    const violations = [];

    for (const filePath of collectedFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      if (tokenStorageWriteOrReadPattern.test(content)) {
        violations.push(path.relative(frontendSrcDir, filePath));
      }
    }

    expect(violations).toEqual([]);

    const apiClientSource = fs.readFileSync(
      path.join(frontendSrcDir, 'services/apiClient.js'),
      'utf8'
    );
    expect(apiClientSource).toContain('withCredentials: true');
    expect(apiClientSource).toContain("'X-Requested-With': 'XMLHttpRequest'");
    expect(apiClientSource).toContain('inMemoryAuthToken');
  });
});
