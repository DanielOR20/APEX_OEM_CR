import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { AppError } from './errorHandler.js';
import { requestSanitizer } from './requestSanitizer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
export const EVIDENCES_DIR = path.join(UPLOADS_ROOT, 'evidences');
export const MODELS3D_DIR = path.join(UPLOADS_ROOT, 'models3d');
export const GARAGE_DIR = path.join(UPLOADS_ROOT, 'garage');
export const IDENTIFICATIONS_DIR = path.join(UPLOADS_ROOT, 'identifications');
export const AVATARS_DIR = path.join(UPLOADS_ROOT, 'avatars');
export const PARTS_DIR = path.join(UPLOADS_ROOT, 'parts');

const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.bat',
  '.cmd',
  '.sh',
  '.ps1',
  '.msi',
  '.dll',
  '.php',
  '.py',
  '.rb',
  '.html',
  '.htm',
  '.svg',
]);

export const UPLOAD_POLICIES = Object.freeze({
  evidence: Object.freeze({
    folder: 'evidences',
    directory: EVIDENCES_DIR,
    maxBytes: 5 * 1024 * 1024,
    allowedExtensions: new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']),
    allowedMimeTypes: new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ]),
  }),
  model3d: Object.freeze({
    folder: 'models3d',
    directory: MODELS3D_DIR,
    maxBytes: 25 * 1024 * 1024,
    allowedExtensions: new Set(['.glb', '.gltf']),
    allowedMimeTypes: new Set([
      'model/gltf-binary',
      'model/gltf+json',
      'application/octet-stream',
      'application/json',
    ]),
  }),
  garagePhoto: Object.freeze({
    folder: 'garage',
    directory: GARAGE_DIR,
    maxBytes: 5 * 1024 * 1024,
    allowedExtensions: new Set(['.jpg', '.jpeg', '.png', '.webp']),
    allowedMimeTypes: new Set(['image/jpeg', 'image/png', 'image/webp']),
  }),
  identificationImage: Object.freeze({
    folder: 'identifications',
    directory: IDENTIFICATIONS_DIR,
    maxBytes: 6 * 1024 * 1024,
    allowedExtensions: new Set(['.jpg', '.jpeg', '.png', '.webp']),
    allowedMimeTypes: new Set(['image/jpeg', 'image/png', 'image/webp']),
  }),
  avatar: Object.freeze({
    folder: 'avatars',
    directory: AVATARS_DIR,
    maxBytes: 4 * 1024 * 1024,
    allowedExtensions: new Set(['.jpg', '.jpeg', '.png', '.webp']),
    allowedMimeTypes: new Set(['image/jpeg', 'image/png', 'image/webp']),
  }),
  partImage: Object.freeze({
    folder: 'parts',
    directory: PARTS_DIR,
    maxBytes: 5 * 1024 * 1024,
    allowedExtensions: new Set(['.jpg', '.jpeg', '.png', '.webp']),
    allowedMimeTypes: new Set(['image/jpeg', 'image/png', 'image/webp']),
  }),
});

/**
 * Valida estrictamente extensión y MIME type contra lista blanca,
 * rechazando ejecutables, scripts o tipos no permitidos.
 */
export function validateUploadFile(file, policyName) {
  const policy = UPLOAD_POLICIES[policyName];
  if (!policy) {
    return { ok: false, reason: 'Política de carga de archivos no reconocida.' };
  }

  const originalName = String(file?.originalname || '').trim();
  const ext = path.extname(originalName).toLowerCase();
  const mime = String(file?.mimetype || '').toLowerCase().split(';')[0].trim();

  if (!ext || BLOCKED_EXTENSIONS.has(ext) || !policy.allowedExtensions.has(ext)) {
    return {
      ok: false,
      reason: `Extensión de archivo no permitida ("${ext || 'sin extensión'}"). Permitidas: ${[
        ...policy.allowedExtensions,
      ].join(', ')}.`,
    };
  }

  if (!mime || !policy.allowedMimeTypes.has(mime)) {
    return {
      ok: false,
      reason: `Tipo MIME no permitido ("${mime || 'desconocido'}").`,
    };
  }

  return { ok: true, ext, mime, policy };
}

function startsWithBytes(buffer, expected) {
  if (!buffer || buffer.length < expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (buffer[i] !== expected[i]) return false;
  }
  return true;
}

/**
 * Verifica la firma binaria real (magic numbers) de un buffer según la extensión declarada.
 */
export function validateMagicBytesBuffer(buffer, ext) {
  const normalizedExt = String(ext || '').toLowerCase();

  if (normalizedExt === '.png') {
    const ok = startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47]);
    return ok ? { ok: true } : { ok: false, reason: 'Firma binaria inválida para archivo PNG.' };
  }

  if (normalizedExt === '.jpg' || normalizedExt === '.jpeg') {
    const ok = startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
    return ok ? { ok: true } : { ok: false, reason: 'Firma binaria inválida para archivo JPEG.' };
  }

  if (normalizedExt === '.webp') {
    const isRiff = startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]);
    const isWebp =
      buffer &&
      buffer.length >= 12 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50;
    return isRiff && isWebp
      ? { ok: true }
      : { ok: false, reason: 'Firma binaria inválida para archivo WEBP.' };
  }

  if (normalizedExt === '.pdf') {
    const ok = startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46]);
    return ok ? { ok: true } : { ok: false, reason: 'Firma binaria inválida para archivo PDF.' };
  }

  if (normalizedExt === '.glb') {
    const ok = startsWithBytes(buffer, [0x67, 0x6c, 0x54, 0x46]);
    return ok
      ? { ok: true }
      : { ok: false, reason: 'Firma binaria inválida para modelo 3D GLB (glTF).' };
  }

  if (normalizedExt === '.gltf') {
    const isExeOrElf =
      startsWithBytes(buffer, [0x4d, 0x5a]) || startsWithBytes(buffer, [0x7f, 0x45, 0x4c, 0x46]);
    const textHead = buffer ? buffer.toString('utf8').replace(/^\uFEFF/, '').trimStart() : '';
    const ok = !isExeOrElf && textHead.startsWith('{');
    return ok
      ? { ok: true }
      : { ok: false, reason: 'Contenido inválido para archivo GLTF JSON.' };
  }

  return { ok: false, reason: 'Extensión sin firma binaria autorizada.' };
}

/**
 * Lee los primeros 64 bytes del archivo ya guardado en disco para validar magic bytes reales.
 */
export function verifyFileMagicBytes(filePath, ext) {
  const buffer = Buffer.alloc(64);
  const fd = fs.openSync(filePath, 'r');
  try {
    const bytesRead = fs.readSync(fd, buffer, 0, 64, 0);
    return validateMagicBytesBuffer(buffer.subarray(0, bytesRead), ext);
  } finally {
    fs.closeSync(fd);
  }
}

export function verifyUploadedFileSignature(req, _res, next) {
  if (!req.file || !req.file.path) {
    return next();
  }

  const ext = path.extname(req.file.originalname || req.file.filename || '').toLowerCase();
  try {
    const check = verifyFileMagicBytes(req.file.path, ext);
    if (!check.ok) {
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return next(new AppError(check.reason, 400, 'INVALID_FILE_SIGNATURE'));
    }
    return next();
  } catch {
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    return next(
      new AppError(
        'No se pudo verificar la firma binaria del archivo subido.',
        400,
        'INVALID_FILE_SIGNATURE'
      )
    );
  }
}

function createMulterUploader(policyName) {
  const policy = UPLOAD_POLICIES[policyName];
  fs.mkdirSync(policy.directory, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(policy.directory, { recursive: true });
      cb(null, policy.directory);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    },
  });

  const singleUpload = multer({
    storage,
    limits: {
      fileSize: policy.maxBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const check = validateUploadFile(file, policyName);
      if (!check.ok) {
        return cb(new AppError(check.reason, 400, 'INVALID_FILE_TYPE'));
      }
      return cb(null, true);
    },
  }).single('file');

  return (req, res, next) => {
    singleUpload(req, res, (err) => {
      if (err) return next(err);
      return verifyUploadedFileSignature(req, res, next);
    });
  };
}

export const uploadEvidenceMiddleware = createMulterUploader('evidence');
export const uploadModel3DMiddleware = createMulterUploader('model3d');

export function createOptionalImageFieldsMiddleware(policyName, fieldNames = ['photo', 'file']) {
  const policy = UPLOAD_POLICIES[policyName];
  fs.mkdirSync(policy.directory, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(policy.directory, { recursive: true });
      cb(null, policy.directory);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    },
  });

  const multiUpload = multer({
    storage,
    limits: {
      fileSize: policy.maxBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const check = validateUploadFile(file, policyName);
      if (!check.ok) {
        return cb(new AppError(check.reason, 400, 'INVALID_FILE_TYPE'));
      }
      return cb(null, true);
    },
  }).fields(fieldNames.map((name) => ({ name, maxCount: 1 })));

  return (req, res, next) => {
    const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
    if (!contentType.includes('multipart/form-data')) {
      return next();
    }

    return multiUpload(req, res, (err) => {
      if (err) return next(err);
      let picked = null;
      for (const name of fieldNames) {
        if (req.files?.[name]?.[0]) {
          picked = req.files[name][0];
          break;
        }
      }
      if (picked) {
        req.file = picked;
      }
      return verifyUploadedFileSignature(req, res, (sigErr) => {
        if (sigErr) return next(sigErr);
        return requestSanitizer(req, res, next);
      });
    });
  };
}

export const uploadGaragePhotoMiddleware = createOptionalImageFieldsMiddleware('garagePhoto', [
  'photo',
  'file',
]);
export const uploadIdentificationImageMiddleware = createOptionalImageFieldsMiddleware(
  'identificationImage',
  ['image', 'photo', 'file']
);
export const uploadAvatarMiddleware = createOptionalImageFieldsMiddleware('avatar', [
  'avatar',
  'file',
  'photo',
]);
export const uploadPartImageMiddleware = createOptionalImageFieldsMiddleware('partImage', [
  'image',
  'file',
  'photo',
]);
