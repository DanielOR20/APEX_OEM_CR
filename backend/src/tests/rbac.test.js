import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import {
  authenticateJWT,
  authorizeRoles,
  requireOwnershipOrAdmin,
} from '../middlewares/authMiddleware.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import { verifyAdminAccess, verifyAuditAccess } from '../controllers/rbacController.js';

function createMockRes() {
  return {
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
}

function runPipeline(middlewares, handler, req) {
  const res = createMockRes();
  let index = 0;

  function dispatch(err) {
    if (err) {
      errorHandler(err, req, res, () => {});
      return;
    }

    if (index < middlewares.length) {
      const mw = middlewares[index++];
      mw(req, res, dispatch);
      return;
    }

    handler(req, res);
  }

  dispatch();
  return res;
}

describe('JWT Authentication and RBAC Authorization Middlewares', () => {
  test('authenticateJWT returns 401 when Authorization header is missing or malformed', () => {
    const resMissing = runPipeline([authenticateJWT], verifyAdminAccess, { headers: {} });
    expect(resMissing.statusCode).toBe(401);
    expect(resMissing.body.error.code).toBe('UNAUTHORIZED');

    const resInvalid = runPipeline([authenticateJWT], verifyAdminAccess, {
      headers: { authorization: 'Bearer token.corrupto.invalido' },
    });
    expect(resInvalid.statusCode).toBe(401);
    expect(resInvalid.body.error.code).toBe('INVALID_TOKEN');
  });

  test('authenticateJWT returns 401 for expired JWT token', () => {
    const expiredToken = jwt.sign(
      { id: 1, email: 'admin@apexcr.com', role: USER_ROLES.ADMIN, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: -10 }
    );

    const res = runPipeline([authenticateJWT], verifyAdminAccess, {
      headers: { authorization: `Bearer ${expiredToken}` },
    });

    expect(res.statusCode).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  test('authorizeRoles returns 403 Forbidden when comprador tries to access admin route', () => {
    const buyerToken = jwt.sign(
      {
        id: 4,
        email: 'daniel@apexcr.com',
        role: USER_ROLES.COMPRADOR,
        status: USER_STATUSES.ACTIVO,
      },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const res = runPipeline(
      [authenticateJWT, authorizeRoles(USER_ROLES.ADMIN)],
      verifyAdminAccess,
      { headers: { authorization: `Bearer ${buyerToken}` } }
    );

    expect(res.statusCode).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('authorizeRoles grants 200 OK when auditor accesses audit read route', () => {
    const auditorToken = jwt.sign(
      {
        id: 2,
        email: 'auditor@apexcr.com',
        role: USER_ROLES.AUDITOR,
        status: USER_STATUSES.ACTIVO,
      },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const res = runPipeline(
      [authenticateJWT, authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.AUDITOR)],
      verifyAuditAccess,
      { headers: { authorization: `Bearer ${auditorToken}` } }
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.role).toBe(USER_ROLES.AUDITOR);
  });

  test('requireOwnershipOrAdmin allows owner or admin and returns 403 for other users', () => {
    const ownerCheck = requireOwnershipOrAdmin('id');
    const handler = (_req, res) => res.status(200).json({ success: true });

    const buyerToken = jwt.sign(
      {
        id: 4,
        email: 'daniel@apexcr.com',
        role: USER_ROLES.COMPRADOR,
        status: USER_STATUSES.ACTIVO,
      },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const ownRes = runPipeline([authenticateJWT, ownerCheck], handler, {
      headers: { authorization: `Bearer ${buyerToken}` },
      params: { id: '4' },
    });
    expect(ownRes.statusCode).toBe(200);

    const otherRes = runPipeline([authenticateJWT, ownerCheck], handler, {
      headers: { authorization: `Bearer ${buyerToken}` },
      params: { id: '99' },
    });
    expect(otherRes.statusCode).toBe(403);

    const adminToken = jwt.sign(
      {
        id: 1,
        email: 'admin@apexcr.com',
        role: USER_ROLES.ADMIN,
        status: USER_STATUSES.ACTIVO,
      },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const adminRes = runPipeline([authenticateJWT, ownerCheck], handler, {
      headers: { authorization: `Bearer ${adminToken}` },
      params: { id: '99' },
    });
    expect(adminRes.statusCode).toBe(200);
  });
});
