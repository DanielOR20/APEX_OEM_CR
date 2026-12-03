import { z } from 'zod';
import { sequelize } from '../config/database.js';
import { getHealth } from '../controllers/healthController.js';
import { getHealthStatus } from '../services/healthService.js';
import { authenticate, authorize } from '../middlewares/authMiddleware.js';
import { validate } from '../middlewares/validateMiddleware.js';
import { AppError, errorHandler, notFoundHandler } from '../middlewares/errorHandler.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('API Health Layer and Middlewares', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('getHealthStatus returns service metadata, ISO timestamp, and MySQL status object', async () => {
    const health = await getHealthStatus();

    expect(health.success).toBe(true);
    expect(health.service).toBe('APEX OEM CR API');
    expect(['ok', 'degraded']).toContain(health.status);
    expect(Date.parse(health.timestamp)).not.toBeNaN();
    expect(typeof health.uptime_seconds).toBe('number');
    expect(health.database).toHaveProperty('connected');
    expect(health.database.dialect).toBe('mysql');
  });

  test('getHealth controller returns HTTP 200 JSON payload', async () => {
    const req = {};
    const res = createMockRes();
    let capturedError = null;

    await getHealth(req, res, (err) => {
      capturedError = err;
    });

    expect(capturedError).toBeNull();
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.database).toBeDefined();
  });

  test('notFoundHandler forwards 404 AppError and errorHandler formats standard JSON', () => {
    const req = { method: 'GET', originalUrl: '/api/v1/no-existe' };
    const res = createMockRes();
    let forwardedError = null;

    notFoundHandler(req, res, (err) => {
      forwardedError = err;
    });

    expect(forwardedError).toBeInstanceOf(AppError);
    expect(forwardedError.statusCode).toBe(404);

    errorHandler(forwardedError, req, res, () => {});
    expect(res.statusCode).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  test('authenticate rejects missing Bearer token with 401 AppError', () => {
    const req = { headers: {} };
    let capturedError = null;

    authenticate(req, {}, (err) => {
      capturedError = err;
    });

    expect(capturedError).toBeInstanceOf(AppError);
    expect(capturedError.statusCode).toBe(401);
    expect(capturedError.code).toBe('UNAUTHORIZED');
  });

  test('authorize rejects insufficient role with 403 AppError', () => {
    const middleware = authorize('admin');
    const req = { user: { id: 4, role: 'comprador' } };
    let capturedError = null;

    middleware(req, {}, (err) => {
      capturedError = err;
    });

    expect(capturedError).toBeInstanceOf(AppError);
    expect(capturedError.statusCode).toBe(403);
    expect(capturedError.code).toBe('FORBIDDEN');
  });

  test('validate + errorHandler normalize ZodError into 400 VALIDATION_ERROR', () => {
    const schema = z.object({ email: z.string().email() });
    const middleware = validate(schema);
    const req = { body: { email: 'invalid-email' } };
    const res = createMockRes();
    let capturedError = null;

    middleware(req, res, (err) => {
      capturedError = err;
    });

    expect(capturedError).toBeDefined();
    expect(capturedError.name).toBe('ZodError');

    errorHandler(capturedError, req, res, () => {});
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });
});
