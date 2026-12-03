import { AppError } from '../middlewares/errorHandler.js';
import { auditRepository } from '../repositories/auditRepository.js';

function buildUploadResponse(req, folder) {
  if (!req.file) {
    throw new AppError(
      'Debes adjuntar un archivo en el campo "file" (multipart/form-data).',
      400,
      'FILE_REQUIRED'
    );
  }

  return {
    url: `/uploads/${folder}/${req.file.filename}`,
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype,
  };
}

export async function uploadEvidence(req, res, next) {
  try {
    const fileInfo = buildUploadResponse(req, 'evidences');
    await auditRepository.logAction({
      actor_id: req.user?.id ?? null,
      actor_role: req.user?.role ?? null,
      action: 'FILE_EVIDENCE_UPLOADED',
      entity_type: 'Upload',
      entity_id: fileInfo.filename,
      details: { url: fileInfo.url, size: fileInfo.size },
    });

    return res.status(201).json({
      success: true,
      data: fileInfo,
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadModel3D(req, res, next) {
  try {
    const fileInfo = buildUploadResponse(req, 'models3d');
    await auditRepository.logAction({
      actor_id: req.user?.id ?? null,
      actor_role: req.user?.role ?? null,
      action: 'FILE_MODEL3D_UPLOADED',
      entity_type: 'Model3DUpload',
      entity_id: fileInfo.filename,
      details: { url: fileInfo.url, size: fileInfo.size },
    });

    return res.status(201).json({
      success: true,
      data: fileInfo,
    });
  } catch (error) {
    return next(error);
  }
}
