import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { sequelize } from '../config/database.js';
import { app } from '../app.js';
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
});
