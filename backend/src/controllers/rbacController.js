export function verifyAdminAccess(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Acceso autorizado al recurso administrativo (RBAC verificado).',
    user: req.user,
  });
}

export function verifyAuditAccess(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Acceso autorizado al recurso de auditoría y cumplimiento (RBAC verificado).',
    user: req.user,
  });
}
