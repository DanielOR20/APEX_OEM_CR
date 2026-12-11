import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import hpp from 'hpp';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { API_PREFIX } from './config/constants.js';
import { swaggerSpec } from './config/swagger.js';
import { apiLimiter } from './middlewares/rateLimitMiddleware.js';
import {
  guardServerComputedFieldsMiddleware,
  requestSanitizer,
} from './middlewares/requestSanitizer.js';
import { authenticateJWT } from './middlewares/authMiddleware.js';
import { csrfProtectionMiddleware } from './middlewares/csrfProtectionMiddleware.js';
import apiRoutes from './routes/index.js';
import crmRoutes from './routes/crmRoutes.js';
import { AppError, notFoundHandler, errorHandler } from './middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDirectory = path.resolve(__dirname, '../uploads');

export function createCorsOriginValidator(allowedOrigins = env.corsOrigins) {
  const normalizedList = allowedOrigins.map((origin) => origin.trim().toLowerCase()).filter(Boolean);
  const allowedSet = new Set(normalizedList);

  return (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    const normalized = String(origin).trim().toLowerCase();
    if (allowedSet.has('*') || allowedSet.has(normalized)) {
      return callback(null, true);
    }

    const matchesWildcard = normalizedList.some((pattern) => {
      if (!pattern.includes('*')) return false;
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+');
      return new RegExp(`^${escaped}$`, 'i').test(normalized);
    });

    if (matchesWildcard) {
      return callback(null, true);
    }

    return callback(
      new AppError(
        `Origen CORS no autorizado: ${origin}`,
        403,
        'CORS_ORIGIN_FORBIDDEN'
      )
    );
  };
}

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: createCorsOriginValidator(env.corsOrigins),
      credentials: true,
    })
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(hpp());
  app.use(requestSanitizer);
  app.use(guardServerComputedFieldsMiddleware);

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  const privateUploadFolders = new Set(['evidences', 'warranties', 'identifications']);
  app.use('/uploads', (req, res, next) => {
    let decodedPath = req.path || '';
    try {
      decodedPath = decodeURIComponent(decodedPath);
    } catch {
      return next(new AppError('Ruta de archivo inválida.', 400, 'INVALID_PATH'));
    }
    const normalizedRel = path.posix
      .normalize(decodedPath.replace(/\\/g, '/'))
      .replace(/^\/+/, '');
    const topFolder = normalizedRel.split('/')[0]?.toLowerCase() || '';
    if (privateUploadFolders.has(topFolder)) {
      return authenticateJWT(req, res, next);
    }
    return next();
  });

  app.use(
    '/uploads',
    express.static(uploadsDirectory, {
      dotfiles: 'deny',
      index: false,
    })
  );

  app.get('/api/docs.json', (_req, res) => {
    res.status(200).json(swaggerSpec);
  });

  app.use(
    '/api/docs',
    (_req, res, next) => {
      res.removeHeader('Content-Security-Policy');
      next();
    },
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, { explorer: true })
  );

  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'APEX OEM CR Backend API',
      version: '1.0.0',
      health: `${API_PREFIX}/health`,
      docs: '/api/docs',
    });
  });

  app.use(API_PREFIX, csrfProtectionMiddleware);
  app.use(`${API_PREFIX}/admin/crm`, apiLimiter, crmRoutes);
  app.use(API_PREFIX, apiLimiter, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
export default app;
