import { auditService } from '../services/auditService.js';

export async function listAuditLogs(req, res, next) {
  try {
    const result = await auditService.getAuditLogs(req.query);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getIntegritySnapshot(req, res, next) {
  try {
    const snapshot = await auditService.getSystemIntegritySnapshot({
      limit: req.query?.limit,
    });
    return res.status(200).json({
      success: true,
      data: snapshot,
    });
  } catch (error) {
    return next(error);
  }
}

export async function exportAuditCsv(req, res, next) {
  try {
    const { filename, csvContent } = await auditService.exportAuditLogsCsv(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csvContent);
  } catch (error) {
    return next(error);
  }
}

export async function getPartsTraceabilityReport(req, res, next) {
  try {
    const report = await auditService.getAutomatedPartsTraceabilityReport(req.query || {});
    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    return next(error);
  }
}

export async function exportPartsTraceabilityReportCsv(req, res, next) {
  try {
    const { filename, csvContent } = await auditService.exportPartsTraceabilityCsv(req.query || {});
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csvContent);
  } catch (error) {
    return next(error);
  }
}
