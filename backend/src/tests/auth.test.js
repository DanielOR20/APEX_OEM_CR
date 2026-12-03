import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import {
  LEGAL_POLICY_TYPES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { createAuthService } from '../services/authService.js';

function createInMemoryStores() {
  const users = [];
  const workshops = [];
  const consents = [];
  const auditLogs = [];
  const policies = [
    {
      id: 1,
      policy_type: LEGAL_POLICY_TYPES.PRIVACIDAD,
      version: 'v2.1',
      title: 'Política de Privacidad',
      is_active: true,
    },
    {
      id: 2,
      policy_type: LEGAL_POLICY_TYPES.TERMINOS,
      version: 'v2.0',
      title: 'Términos y Condiciones',
      is_active: true,
    },
  ];

  const userRepo = {
    async findByEmail(email, { includePassword = false } = {}) {
      const found = users.find((u) => u.email === email.trim().toLowerCase());
      if (!found) return null;
      if (includePassword) return { ...found };
      const { password_hash: _ph, ...rest } = found;
      return rest;
    },
    async findById(id) {
      const found = users.find((u) => u.id === id);
      if (!found) return null;
      const { password_hash: _ph, ...rest } = found;
      return rest;
    },
    async createUser(data) {
      const created = {
        id: users.length + 1,
        ...data,
        email: data.email.trim().toLowerCase(),
        created_at: new Date(),
      };
      users.push(created);
      const { password_hash: _ph, ...sanitized } = created;
      return sanitized;
    },
  };

  const legalRepo = {
    async getActivePolicies({ policyTypes } = {}) {
      return policies.filter(
        (p) => p.is_active && (!policyTypes || policyTypes.includes(p.policy_type))
      );
    },
    async recordConsent(data) {
      const record = { id: consents.length + 1, ...data };
      consents.push(record);
      return record;
    },
    async getUserConsents(userId) {
      return consents
        .filter((c) => c.user_id === userId)
        .map((c) => ({
          ...c,
          policy: policies.find((p) => p.id === c.policy_id),
        }));
    },
  };

  const workshopRepo = {
    async findByLegalId(legalId) {
      return workshops.find((w) => w.legal_id === legalId) || null;
    },
    async createWorkshop(data) {
      const created = { id: workshops.length + 1, ...data };
      workshops.push(created);
      return created;
    },
  };

  const auditRepo = {
    async logAction(entry) {
      const created = { id: auditLogs.length + 1, ...entry };
      auditLogs.push(created);
      return created;
    },
  };

  const service = createAuthService({
    userRepo,
    legalRepo,
    auditRepo,
    workshopRepo,
    runInTransaction: async (cb) => cb(null),
  });

  return { service, users, workshops, consents, auditLogs };
}

describe('Auth Service & Ley N.° 8968 Consent Enforcement', () => {
  test('registers buyer with explicit privacy & terms consent, bcrypt salt 12 hash, JWT, and audit log', async () => {
    const { service, users, consents, auditLogs } = createInMemoryStores();

    const result = await service.registerBuyer(
      {
        full_name: 'Carlos Valverde',
        email: 'carlos.valverde@apexcr.com',
        phone: '+506 8811-2233',
        password: 'MotoPassword2026',
        accepted_privacy_policy: true,
        accepted_terms: true,
      },
      '190.10.20.30'
    );

    expect(result.user.id).toBe(1);
    expect(result.user.role).toBe(USER_ROLES.COMPRADOR);
    expect(result.user.status).toBe(USER_STATUSES.ACTIVO);
    expect(result.user.password_hash).toBeUndefined();

    // Verifica hash bcrypt con salt rounds = 12
    const storedUser = users[0];
    expect(storedUser.password_hash.startsWith('$2')).toBe(true);
    expect(bcrypt.getRounds(storedUser.password_hash)).toBe(12);
    expect(await bcrypt.compare('MotoPassword2026', storedUser.password_hash)).toBe(true);

    // Verifica JWT
    const decoded = jwt.verify(result.token, env.jwt.secret);
    expect(decoded.id).toBe(1);
    expect(decoded.email).toBe('carlos.valverde@apexcr.com');
    expect(decoded.role).toBe(USER_ROLES.COMPRADOR);

    // Verifica consentimientos Ley 8968 y AuditLog
    expect(consents).toHaveLength(2);
    expect(consents[0].ip_address).toBe('190.10.20.30');
    expect(auditLogs.some((a) => a.action === 'USER_REGISTERED_BUYER')).toBe(true);
  });

  test('blocks registration with 400 Bad Request when privacy policy consent is missing or false', async () => {
    const { service, users, consents } = createInMemoryStores();

    await expect(
      service.registerBuyer({
        full_name: 'Sin Consentimiento',
        email: 'noconsent@apexcr.com',
        phone: '+506 8899-0011',
        password: 'MotoPassword2026',
        accepted_privacy_policy: false,
        accepted_terms: true,
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'CONSENT_REQUIRED',
    });

    expect(users).toHaveLength(0);
    expect(consents).toHaveLength(0);
  });

  test('registers workshop applicant in pendiente status with consent and audit trail', async () => {
    const { service, users, workshops, consents, auditLogs } = createInMemoryStores();

    const result = await service.registerWorkshopApplicant(
      {
        full_name: 'Ana Taller',
        email: 'contacto@tallerenduro.cr',
        phone: '+506 2233-4455',
        password: 'TallerPassword1',
        accepted_privacy_policy: true,
        accepted_terms: true,
        business_name: 'Taller Enduro CR',
        legal_id: '3-101-998877',
        province: 'Alajuela',
        canton: 'Central',
        address: 'Frente al estadio Morera Soto',
        authorized_brands: ['KTM', 'Husqvarna'],
      },
      '186.15.22.10'
    );

    expect(users[0].role).toBe(USER_ROLES.COLABORADOR);
    expect(users[0].status).toBe(USER_STATUSES.PENDIENTE);
    expect(workshops[0].approval_status).toBe(WORKSHOP_APPROVAL_STATUSES.PENDIENTE);
    expect(result.workshop.business_name).toBe('Taller Enduro CR');
    expect(consents).toHaveLength(2);
    expect(auditLogs.some((a) => a.action === 'WORKSHOP_APPLICANT_REGISTERED')).toBe(true);
  });

  test('authenticates valid credentials with JWT and rejects invalid password with 401', async () => {
    const { service } = createInMemoryStores();

    await service.registerBuyer({
      full_name: 'Laura Méndez',
      email: 'laura@apexcr.com',
      phone: '+506 8700-1122',
      password: 'ValidPassword99',
      accepted_privacy_policy: true,
      accepted_terms: true,
    });

    const loginSuccess = await service.login('laura@apexcr.com', 'ValidPassword99');
    expect(loginSuccess.token).toBeTruthy();
    expect(loginSuccess.user.email).toBe('laura@apexcr.com');
    expect(loginSuccess.user.password_hash).toBeUndefined();

    const verified = jwt.verify(loginSuccess.token, env.jwt.secret);
    expect(verified.role).toBe(USER_ROLES.COMPRADOR);

    await expect(service.login('laura@apexcr.com', 'WrongPassword1')).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  test('blocks login with 403 for suspended or anonymized accounts', async () => {
    const { service, users } = createInMemoryStores();

    await service.registerBuyer({
      full_name: 'Cuenta Suspendida',
      email: 'suspendida@apexcr.com',
      phone: '+506 8888-7777',
      password: 'ValidPassword99',
      accepted_privacy_policy: true,
      accepted_terms: true,
    });

    users[0].status = USER_STATUSES.SUSPENDIDO;

    await expect(service.login('suspendida@apexcr.com', 'ValidPassword99')).rejects.toMatchObject({
      statusCode: 403,
      code: 'ACCOUNT_BLOCKED',
    });
  });
});
