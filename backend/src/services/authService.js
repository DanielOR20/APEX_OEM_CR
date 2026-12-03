import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { sequelize } from '../config/database.js';
import { env } from '../config/env.js';
import {
  LEGAL_POLICY_TYPES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { userRepository, sanitizeUser } from '../repositories/userRepository.js';
import { legalRepository } from '../repositories/legalRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { workshopRepository } from '../repositories/workshopRepository.js';

const BCRYPT_SALT_ROUNDS = 12;
const CR_PHONE_REGEX = /^\+506[\s-]?\d{4}[\s-]?\d{4}$/;

const passwordSchema = z
  .string({ message: 'La contraseña es requerida.' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .regex(/[A-Z]/, 'La contraseña debe incluir al menos una letra mayúscula.')
  .regex(/[a-z]/, 'La contraseña debe incluir al menos una letra minúscula.')
  .regex(/\d/, 'La contraseña debe incluir al menos un número.');

const consentFields = {
  accepted_privacy_policy: z
    .boolean({ message: 'Debes indicar la aceptación explícita de la Política de Privacidad.' })
    .refine((val) => val === true, {
      message:
        'Es obligatorio aceptar explícitamente la Política de Privacidad (Ley N.° 8968) para registrarte.',
    }),
  accepted_terms: z
    .boolean({ message: 'Debes indicar la aceptación de los Términos y Condiciones.' })
    .refine((val) => val === true, {
      message: 'Es obligatorio aceptar los Términos y Condiciones para registrarte.',
    }),
};

const buyerRegisterSchema = z.object({
  full_name: z
    .string({ message: 'El nombre completo es requerido.' })
    .trim()
    .min(3, 'El nombre completo debe tener al menos 3 caracteres.')
    .max(150, 'El nombre completo no puede exceder 150 caracteres.'),
  email: z
    .string({ message: 'El correo electrónico es requerido.' })
    .trim()
    .email('Formato de correo electrónico inválido.')
    .toLowerCase(),
  phone: z
    .string({ message: 'El teléfono es requerido.' })
    .trim()
    .regex(
      CR_PHONE_REGEX,
      'El teléfono debe corresponder al formato de Costa Rica (+506 XXXX-XXXX).'
    ),
  password: passwordSchema,
  ...consentFields,
});

const workshopRegisterSchema = buyerRegisterSchema.extend({
  business_name: z
    .string({ message: 'El nombre comercial del taller es requerido.' })
    .trim()
    .min(2, 'El nombre comercial debe tener al menos 2 caracteres.')
    .max(180),
  legal_id: z
    .string({ message: 'La cédula jurídica o física es requerida.' })
    .trim()
    .min(9, 'La cédula jurídica debe tener al menos 9 caracteres.')
    .max(50),
  province: z.string({ message: 'La provincia es requerida.' }).trim().min(2).max(80),
  canton: z.string({ message: 'El cantón es requerido.' }).trim().min(2).max(80),
  address: z.string({ message: 'La dirección exacta es requerida.' }).trim().min(5).max(255),
  authorized_brands: z
    .array(z.string().trim().min(1), {
      message: 'Debes especificar las marcas autorizadas como una lista.',
    })
    .min(1, 'Debes indicar al menos una marca autorizada.'),
});

const loginSchema = z.object({
  email: z
    .string({ message: 'El correo electrónico es requerido.' })
    .trim()
    .email('Formato de correo electrónico inválido.')
    .toLowerCase(),
  password: z.string({ message: 'La contraseña es requerida.' }).min(1, 'La contraseña es requerida.'),
});

const forgotPasswordSchema = z.object({
  email: z
    .string({ message: 'El correo electrónico es requerido.' })
    .trim()
    .email('Formato de correo electrónico inválido.')
    .toLowerCase(),
});

const resetPasswordSchema = z.object({
  email: z
    .string({ message: 'El correo electrónico es requerido.' })
    .trim()
    .email('Formato de correo electrónico inválido.')
    .toLowerCase(),
  code: z
    .string({ message: 'El código de recuperación es requerido.' })
    .trim()
    .regex(/^\d{6}$/, 'El código de recuperación debe ser numérico de 6 dígitos.'),
  new_password: passwordSchema,
});

function parseOrThrowValidationError(schema, payload) {
  const result = schema.safeParse(payload);
  if (result.success) return result.data;

  const issues = result.error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));

  const isConsentError = issues.some(
    (issue) =>
      issue.path === 'accepted_privacy_policy' || issue.path === 'accepted_terms'
  );

  throw new AppError(
    issues[0]?.message || 'Datos de entrada inválidos.',
    400,
    isConsentError ? 'CONSENT_REQUIRED' : 'VALIDATION_ERROR',
    issues
  );
}

function signAuthToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
    },
    env.jwt.secret,
    {
      expiresIn: env.jwt.expiresIn,
      jwtid: crypto.randomUUID(),
    }
  );
}

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

export function createAuthService({
  userRepo = userRepository,
  legalRepo = legalRepository,
  auditRepo = auditRepository,
  workshopRepo = workshopRepository,
  runInTransaction = defaultRunInTransaction,
  resetCodeNotifier = null,
} = {}) {
  async function requireActiveRegistrationPolicies(transaction) {
    const policies = await legalRepo.getActivePolicies({
      policyTypes: [LEGAL_POLICY_TYPES.PRIVACIDAD, LEGAL_POLICY_TYPES.TERMINOS],
      transaction,
    });

    const privacyPolicy = policies.find(
      (p) => p.policy_type === LEGAL_POLICY_TYPES.PRIVACIDAD
    );
    const termsPolicy = policies.find(
      (p) => p.policy_type === LEGAL_POLICY_TYPES.TERMINOS
    );

    if (!privacyPolicy || !termsPolicy) {
      throw new AppError(
        'No existen políticas activas de privacidad y términos configuradas para registrar consentimientos (Ley N.° 8968).',
        500,
        'LEGAL_POLICIES_NOT_CONFIGURED'
      );
    }

    return [privacyPolicy, termsPolicy];
  }

  return {
    async registerBuyer(payload, ipAddress = null) {
      const data = parseOrThrowValidationError(buyerRegisterSchema, payload);

      const existingUser = await userRepo.findByEmail(data.email);
      if (existingUser) {
        throw new AppError(
          'Ya existe una cuenta registrada con ese correo electrónico.',
          409,
          'EMAIL_ALREADY_EXISTS'
        );
      }

      const passwordHash = await bcrypt.hash(data.password, BCRYPT_SALT_ROUNDS);

      const { createdUser, recordedConsents } = await runInTransaction(async (transaction) => {
        const activePolicies = await requireActiveRegistrationPolicies(transaction);

        const user = await userRepo.createUser(
          {
            full_name: data.full_name,
            email: data.email,
            phone: data.phone,
            password_hash: passwordHash,
            role: USER_ROLES.COMPRADOR,
            status: USER_STATUSES.ACTIVO,
          },
          { transaction }
        );

        const consents = [];
        for (const policy of activePolicies) {
          const consent = await legalRepo.recordConsent(
            {
              user_id: user.id,
              policy_id: policy.id,
              ip_address: ipAddress || '0.0.0.0',
              purpose: 'registro_comprador_plataforma_ley_8968',
              accepted_at: new Date(),
            },
            { transaction }
          );
          consents.push(consent);
        }

        await auditRepo.logAction(
          {
            actor_id: user.id,
            actor_role: user.role,
            action: 'USER_REGISTERED_BUYER',
            entity_type: 'User',
            entity_id: user.id,
            details: {
              ip_address: ipAddress || '0.0.0.0',
              accepted_policy_ids: activePolicies.map((p) => p.id),
            },
          },
          { transaction }
        );

        return { createdUser: user, recordedConsents: consents };
      });

      const token = signAuthToken(createdUser);

      return {
        token,
        user: createdUser,
        consents: recordedConsents,
      };
    },

    async registerWorkshopApplicant(payload, ipAddress = null) {
      const data = parseOrThrowValidationError(workshopRegisterSchema, payload);

      const existingUser = await userRepo.findByEmail(data.email);
      if (existingUser) {
        throw new AppError(
          'Ya existe una cuenta registrada con ese correo electrónico.',
          409,
          'EMAIL_ALREADY_EXISTS'
        );
      }

      const existingWorkshop = await workshopRepo.findByLegalId(data.legal_id);
      if (existingWorkshop) {
        throw new AppError(
          'Ya existe un taller registrado con esa cédula jurídica o física.',
          409,
          'WORKSHOP_LEGAL_ID_EXISTS'
        );
      }

      const passwordHash = await bcrypt.hash(data.password, BCRYPT_SALT_ROUNDS);

      return runInTransaction(async (transaction) => {
        const activePolicies = await requireActiveRegistrationPolicies(transaction);

        const user = await userRepo.createUser(
          {
            full_name: data.full_name,
            email: data.email,
            phone: data.phone,
            password_hash: passwordHash,
            role: USER_ROLES.COLABORADOR,
            status: USER_STATUSES.PENDIENTE,
          },
          { transaction }
        );

        const workshop = await workshopRepo.createWorkshop(
          {
            user_id: user.id,
            business_name: data.business_name,
            legal_id: data.legal_id,
            province: data.province,
            canton: data.canton,
            address: data.address,
            authorized_brands: data.authorized_brands,
            hacienda_verified: false,
            approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE,
            rating: 0.0,
          },
          { transaction }
        );

        const consents = [];
        for (const policy of activePolicies) {
          const consent = await legalRepo.recordConsent(
            {
              user_id: user.id,
              policy_id: policy.id,
              ip_address: ipAddress || '0.0.0.0',
              purpose: 'registro_taller_colaborador_ley_8968',
              accepted_at: new Date(),
            },
            { transaction }
          );
          consents.push(consent);
        }

        await auditRepo.logAction(
          {
            actor_id: user.id,
            actor_role: user.role,
            action: 'WORKSHOP_APPLICANT_REGISTERED',
            entity_type: 'Workshop',
            entity_id: workshop.id,
            details: {
              legal_id: data.legal_id,
              ip_address: ipAddress || '0.0.0.0',
              accepted_policy_ids: activePolicies.map((p) => p.id),
            },
          },
          { transaction }
        );

        return {
          user,
          workshop,
          consents,
          message:
            'Solicitud de taller colaborador registrada exitosamente en estado pendiente de aprobación.',
        };
      });
    },

    async login(email, password) {
      const credentials = parseOrThrowValidationError(loginSchema, { email, password });

      const user = await userRepo.findByEmail(credentials.email, { includePassword: true });
      if (!user) {
        throw new AppError('Credenciales inválidas.', 401, 'INVALID_CREDENTIALS');
      }

      const passwordMatches = await bcrypt.compare(credentials.password, user.password_hash);
      if (!passwordMatches) {
        throw new AppError('Credenciales inválidas.', 401, 'INVALID_CREDENTIALS');
      }

      if (
        user.status === USER_STATUSES.SUSPENDIDO ||
        user.status === USER_STATUSES.ANONIMIZADO
      ) {
        throw new AppError(
          'Tu cuenta se encuentra suspendida o anonimizada y no puede iniciar sesión.',
          403,
          'ACCOUNT_BLOCKED'
        );
      }

      const sanitized = sanitizeUser(user);
      const token = signAuthToken(sanitized);

      await auditRepo.logAction({
        actor_id: sanitized.id,
        actor_role: sanitized.role,
        action: 'USER_LOGIN',
        entity_type: 'User',
        entity_id: sanitized.id,
        details: { status: sanitized.status },
      });

      return {
        token,
        user: sanitized,
      };
    },

    async getProfile(userId) {
      const user = await userRepo.findById(userId, { includeConsents: true });
      if (!user) {
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }

      const sanitized = sanitizeUser(user);
      const consents =
        sanitized.consents !== undefined
          ? sanitized.consents
          : await legalRepo.getUserConsents(userId);

      return {
        ...sanitized,
        consents,
      };
    },

    async logout(actorUser, rawToken = null) {
      if (!actorUser || !actorUser.id) {
        throw new AppError('Usuario no autenticado.', 401, 'UNAUTHORIZED');
      }

      const tokenJti =
        actorUser.jti ||
        crypto
          .createHash('sha256')
          .update(String(rawToken || `${actorUser.id}-${Date.now()}`))
          .digest('hex');

      const expiresAt = actorUser.exp
        ? new Date(actorUser.exp * 1000)
        : new Date(Date.now() + 8 * 60 * 60 * 1000);

      await runInTransaction(async (transaction) => {
        await userRepo.revokeToken(
          {
            token_jti: tokenJti,
            user_id: actorUser.id,
            expires_at: expiresAt,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: actorUser.id,
            actor_role: actorUser.role,
            action: 'USER_LOGOUT',
            entity_type: 'RevokedToken',
            entity_id: tokenJti,
            details: { expires_at: expiresAt.toISOString() },
          },
          { transaction }
        );
      });

      return {
        logged_out: true,
        revoked_jti: tokenJti,
      };
    },

    async forgotPassword(email) {
      const data = parseOrThrowValidationError(forgotPasswordSchema, { email });
      const user = await userRepo.findByEmail(data.email);

      if (
        user &&
        user.status !== USER_STATUSES.SUSPENDIDO &&
        user.status !== USER_STATUSES.ANONIMIZADO
      ) {
        const temporaryCode = String(crypto.randomInt(100000, 1000000));
        const codeHash = await bcrypt.hash(temporaryCode, 10);
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

        await runInTransaction(async (transaction) => {
          await userRepo.createPasswordResetToken(
            {
              user_id: user.id,
              code_hash: codeHash,
              expires_at: expiresAt,
            },
            { transaction }
          );

          await auditRepo.logAction(
            {
              actor_id: user.id,
              actor_role: user.role,
              action: 'PASSWORD_RESET_REQUESTED',
              entity_type: 'PasswordResetToken',
              entity_id: user.id,
              details: { expires_at: expiresAt.toISOString() },
            },
            { transaction }
          );
        });

        if (typeof resetCodeNotifier === 'function') {
          await resetCodeNotifier({
            email: user.email,
            code: temporaryCode,
            expiresAt,
          });
        }
      }

      // Respuesta neutra para prevenir enumeración de cuentas (OWASP A07)
      return {
        message:
          'Si el correo electrónico se encuentra registrado, recibirás un código temporal de recuperación válido por 15 minutos.',
      };
    },

    async resetPassword(payload) {
      const data = parseOrThrowValidationError(resetPasswordSchema, payload);
      const user = await userRepo.findByEmail(data.email);

      if (
        !user ||
        user.status === USER_STATUSES.SUSPENDIDO ||
        user.status === USER_STATUSES.ANONIMIZADO
      ) {
        throw new AppError(
          'El código de recuperación es inválido o ha expirado.',
          400,
          'INVALID_OR_EXPIRED_RESET_CODE'
        );
      }

      const activeToken = await userRepo.findValidPasswordResetToken(user.id);
      if (!activeToken) {
        throw new AppError(
          'El código de recuperación es inválido o ha expirado.',
          400,
          'INVALID_OR_EXPIRED_RESET_CODE'
        );
      }

      const matches = await bcrypt.compare(data.code, activeToken.code_hash);
      if (!matches) {
        throw new AppError(
          'El código de recuperación es inválido o ha expirado.',
          400,
          'INVALID_OR_EXPIRED_RESET_CODE'
        );
      }

      const newPasswordHash = await bcrypt.hash(data.new_password, BCRYPT_SALT_ROUNDS);

      await runInTransaction(async (transaction) => {
        await userRepo.updatePasswordHash(user.id, newPasswordHash, { transaction });
        await userRepo.markPasswordResetTokenUsed(activeToken.id, { transaction });

        await auditRepo.logAction(
          {
            actor_id: user.id,
            actor_role: user.role,
            action: 'PASSWORD_RESET_COMPLETED',
            entity_type: 'User',
            entity_id: user.id,
            details: { token_id: activeToken.id },
          },
          { transaction }
        );
      });

      return {
        reset: true,
        message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.',
      };
    },
  };
}

export const authService = createAuthService();
export const registerBuyer = (...args) => authService.registerBuyer(...args);
export const registerWorkshopApplicant = (...args) =>
  authService.registerWorkshopApplicant(...args);
export const login = (...args) => authService.login(...args);
export const getProfile = (...args) => authService.getProfile(...args);
export const logout = (...args) => authService.logout(...args);
export const forgotPassword = (...args) => authService.forgotPassword(...args);
export const resetPassword = (...args) => authService.resetPassword(...args);
