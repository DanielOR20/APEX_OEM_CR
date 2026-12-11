import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
import { AVATARS_DIR } from '../middlewares/uploadMiddleware.js';
import { userRepository, sanitizeUser } from '../repositories/userRepository.js';
import { legalRepository } from '../repositories/legalRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { workshopRepository } from '../repositories/workshopRepository.js';
import { whatsappClient } from '../integrations/whatsappClient.js';
import { gmailClient, renderPasswordResetHtml } from '../integrations/gmailClient.js';

const BCRYPT_SALT_ROUNDS = 12;
const CR_PHONE_REGEX = /^\+506[\s-]?\d{4}[\s-]?\d{4}$/;
export const COSTA_RICA_PROVINCES = Object.freeze([
  'San José',
  'Alajuela',
  'Cartago',
  'Heredia',
  'Guanacaste',
  'Puntarenas',
  'Limón',
]);

export function normalizeCostaRicaPhone(rawPhone = '') {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  const local8 = digits.length === 11 && digits.startsWith('506') ? digits.slice(3) : digits;
  if (!/^[245678]\d{7}$/.test(local8)) {
    return null;
  }
  return `+506 ${local8.slice(0, 4)}-${local8.slice(4)}`;
}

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
  national_id: z.string().trim().min(9).max(40).optional().nullable(),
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

const googleLoginSchema = z.object({
  credential: z.string().trim().min(4, 'Token de Google requerido.').max(12000).optional(),
  email: z.string().trim().email('Correo de Google inválido.').toLowerCase().optional(),
  full_name: z.string().trim().min(2).max(150).optional(),
  google_id: z.string().trim().min(3).max(120).optional(),
  avatar_url: z.string().trim().url().max(512).optional().nullable(),
});

const changePasswordSchema = z.object({
  current_password: z
    .string({ message: 'La contraseña actual es requerida.' })
    .min(1, 'Debes ingresar tu contraseña actual.'),
  new_password: passwordSchema,
});

const phoneOtpRequestSchema = z.object({
  phone: z.string({ message: 'El teléfono (+506) es obligatorio.' }).trim().min(8).max(30),
});

const phoneOtpVerifySchema = z.object({
  phone: z.string({ message: 'El teléfono (+506) es obligatorio.' }).trim().min(8).max(30),
  code: z
    .string({ message: 'El código de 6 dígitos es obligatorio.' })
    .trim()
    .regex(/^\d{6}$/, 'El código de verificación debe tener 6 dígitos.'),
  full_name: z.string().trim().min(2).max(150).optional(),
});

const deliveryProfileUpdateSchema = z.object({
  full_name: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres.').max(150),
  national_id: z
    .string({ message: 'La cédula es obligatoria para factura y despacho.' })
    .trim()
    .min(9, 'La cédula física/jurídica debe tener al menos 9 caracteres.')
    .max(40),
  phone: z.string({ message: 'El teléfono es obligatorio.' }).trim().min(8).max(30),
  province: z.enum(COSTA_RICA_PROVINCES, {
    message: 'Selecciona una de las 7 provincias de Costa Rica.',
  }),
  canton: z.string().trim().min(2, 'El cantón es obligatorio.').max(80),
  district: z.string().trim().min(2, 'El distrito es obligatorio.').max(80),
  exact_address: z
    .string()
    .trim()
    .min(8, 'Indica las señas exactas de entrega (mínimo 8 caracteres).')
    .max(600),
  delivery_notes: z.string().trim().max(400).optional().nullable(),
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
  emailClient = gmailClient,
  fetchFn = globalThis.fetch,
  waClient = whatsappClient,
  googleClientId = env.integrations.google?.clientId || '',
  allowTestGoogleSandbox,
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
            national_id: data.national_id || null,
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

        const dispatchResetCode =
          typeof resetCodeNotifier === 'function'
            ? resetCodeNotifier
            : async ({ email: targetEmail, fullName, code, expiresAt: expiry }) => {
                const expiresMinutes = Math.max(
                  1,
                  Math.round((new Date(expiry).getTime() - Date.now()) / 60000) || 15
                );
                const html = renderPasswordResetHtml({
                  fullName: fullName || targetEmail.split('@')[0],
                  email: targetEmail,
                  code,
                  expiresMinutes,
                });
                const mailRes = await emailClient.sendEmail({
                  to: targetEmail,
                  subject: 'APEX OEM CR · Código de recuperación de contraseña',
                  html,
                });
                if (!mailRes?.ok) {
                  throw new Error(mailRes?.reason || 'Fallo al despachar correo de recuperación.');
                }
                return mailRes;
              };

        try {
          await dispatchResetCode({
            email: user.email,
            fullName: user.full_name,
            code: temporaryCode,
            expiresAt,
          });
        } catch (mailError) {
          console.error(
            `[Auth Reset Email] Error enviando código de recuperación a ${user.email}: ${mailError?.message || 'Error de correo'}`
          );
          await auditRepo
            .logAction({
              actor_id: user.id,
              actor_role: user.role,
              action: 'PASSWORD_RESET_EMAIL_FAILED',
              entity_type: 'PasswordResetToken',
              entity_id: user.id,
              details: {
                reason: String(mailError?.message || 'mail_delivery_error').slice(0, 240),
              },
            })
            .catch(() => {});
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

    async authenticateWithGoogle(payload, ipAddress = null) {
      const data = parseOrThrowValidationError(googleLoginSchema, payload || {});
      let verifiedEmail = data.email || null;
      let verifiedGoogleId = data.google_id || null;
      let verifiedName = data.full_name || null;
      let verifiedAvatar = data.avatar_url || null;

      if (googleClientId) {
        if (!data.credential) {
          throw new AppError('Token ID de Google requerido.', 400, 'GOOGLE_CREDENTIAL_REQUIRED');
        }
        const tokenRes = await fetchFn(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(data.credential)}`
        );
        const tokenInfo = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || tokenInfo.aud !== googleClientId || !tokenInfo.email) {
          throw new AppError(
            'El token de Google no pudo ser verificado.',
            401,
            'INVALID_GOOGLE_TOKEN'
          );
        }
        if (tokenInfo.email_verified !== true && tokenInfo.email_verified !== 'true') {
          throw new AppError(
            'La cuenta de Google no tiene correo verificado.',
            401,
            'GOOGLE_EMAIL_UNVERIFIED'
          );
        }
        verifiedEmail = String(tokenInfo.email).trim().toLowerCase();
        verifiedGoogleId = String(tokenInfo.sub || verifiedEmail);
        verifiedName = tokenInfo.name || verifiedName || verifiedEmail.split('@')[0];
        verifiedAvatar = tokenInfo.picture || verifiedAvatar || null;
      } else {
        const activeNodeEnv = process.env.NODE_ENV || env.nodeEnv;
        const canUseTestSandbox =
          activeNodeEnv === 'test' &&
          (allowTestGoogleSandbox !== undefined
            ? Boolean(allowTestGoogleSandbox)
            : process.env.ALLOW_TEST_GOOGLE_SANDBOX === 'true');

        if (!canUseTestSandbox) {
          throw new AppError(
            'Autenticación Google rechazada: GOOGLE_CLIENT_ID no configurado para verificación criptográfica.',
            401,
            'GOOGLE_AUTH_NOT_CONFIGURED'
          );
        }

        // Modo sandbox exclusivamente permitido en NODE_ENV=test con ALLOW_TEST_GOOGLE_SANDBOX=true
        if (data.credential && data.credential.split('.').length === 3) {
          try {
            const payloadJson = JSON.parse(
              Buffer.from(data.credential.split('.')[1], 'base64url').toString('utf8')
            );
            verifiedEmail = verifiedEmail || payloadJson.email;
            verifiedGoogleId = verifiedGoogleId || payloadJson.sub;
            verifiedName = verifiedName || payloadJson.name;
            verifiedAvatar = verifiedAvatar || payloadJson.picture || null;
          } catch {
            // Mantiene valores del payload de prueba
          }
        }
        if (!verifiedEmail) {
          throw new AppError(
            'En modo prueba sandbox debes enviar correo o credential JWT válido de Google.',
            400,
            'GOOGLE_EMAIL_REQUIRED'
          );
        }
        verifiedGoogleId =
          verifiedGoogleId || `google_sbx_${crypto.createHash('sha256').update(verifiedEmail).digest('hex').slice(0, 16)}`;
        verifiedName = verifiedName || verifiedEmail.split('@')[0];
      }

      let user =
        (userRepo.findByGoogleId && (await userRepo.findByGoogleId(verifiedGoogleId))) ||
        (await userRepo.findByEmail(verifiedEmail));
      let isNewUser = false;

      if (user) {
        if (
          user.status === USER_STATUSES.SUSPENDIDO ||
          user.status === USER_STATUSES.ANONIMIZADO
        ) {
          throw new AppError(
            'Tu cuenta se encuentra suspendida o anonimizada.',
            403,
            'ACCOUNT_BLOCKED'
          );
        }
        const shouldUpgradeGoogleId =
          !user.google_id ||
          (String(user.google_id).startsWith('google_sbx_') &&
            !String(verifiedGoogleId).startsWith('google_sbx_'));
        if (shouldUpgradeGoogleId || (verifiedAvatar && !user.avatar_url)) {
          user = await userRepo.updateProfileOrStatus(user.id, {
            ...(shouldUpgradeGoogleId ? { google_id: verifiedGoogleId } : {}),
            ...(verifiedAvatar ? { avatar_url: verifiedAvatar } : {}),
          });
        } else {
          user = sanitizeUser(user);
        }
      } else {
        isNewUser = true;
        const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_SALT_ROUNDS);
        user = await runInTransaction(async (transaction) => {
          const activePolicies = await legalRepo.getActivePolicies({
            policyTypes: [LEGAL_POLICY_TYPES.PRIVACIDAD, LEGAL_POLICY_TYPES.TERMINOS],
            transaction,
          });
          const created = await userRepo.createUser(
            {
              full_name: verifiedName,
              email: verifiedEmail,
              google_id: verifiedGoogleId,
              avatar_url: verifiedAvatar,
              password_hash: randomPasswordHash,
              role: USER_ROLES.COMPRADOR,
              status: USER_STATUSES.ACTIVO,
            },
            { transaction }
          );
          for (const policy of activePolicies || []) {
            await legalRepo.recordConsent(
              {
                user_id: created.id,
                policy_id: policy.id,
                ip_address: ipAddress || '0.0.0.0',
                purpose: 'registro_rapido_google_ley_8968',
                accepted_at: new Date(),
              },
              { transaction }
            );
          }
          await auditRepo.logAction(
            {
              actor_id: created.id,
              actor_role: USER_ROLES.COMPRADOR,
              action: 'USER_REGISTERED_GOOGLE',
              entity_type: 'User',
              entity_id: created.id,
              details: { email: verifiedEmail, ip_address: ipAddress || '0.0.0.0' },
            },
            { transaction }
          );
          return created;
        });
      }

      const token = signAuthToken(user);
      await auditRepo.logAction({
        actor_id: user.id,
        actor_role: user.role,
        action: 'USER_LOGIN_GOOGLE',
        entity_type: 'User',
        entity_id: user.id,
        details: { is_new_user: isNewUser },
      });

      return { token, user, is_new_user: isNewUser };
    },

    async requestPhoneOtp(payload) {
      const data = parseOrThrowValidationError(phoneOtpRequestSchema, payload || {});
      const normalizedPhone = normalizeCostaRicaPhone(data.phone);
      if (!normalizedPhone) {
        throw new AppError(
          'Ingresa un número de teléfono válido de Costa Rica (+506 XXXX-XXXX).',
          400,
          'INVALID_CR_PHONE'
        );
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const codeHash = await bcrypt.hash(otpCode, 10);
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

      await userRepo.createPhoneOtp({
        phone: normalizedPhone,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const waDigits = normalizedPhone.replace(/\D/g, '');
      const waResult = waClient
        ? await waClient
            .sendTextMessage({
              to: waDigits,
              text: `Tu código de verificación APEX OEM CR es: *${otpCode}*. Válido por 5 minutos.`,
            })
            .catch(() => ({ ok: false, simulated: true }))
        : { ok: false, simulated: true };

      await auditRepo.logAction({
        actor_id: null,
        actor_role: 'anonymous',
        action: 'PHONE_OTP_REQUESTED',
        entity_type: 'PhoneOtpCode',
        entity_id: normalizedPhone,
        details: {
          expires_at: expiresAt.toISOString(),
          whatsapp_simulated: Boolean(waResult?.simulated),
        },
      });

      if (env.nodeEnv !== 'production') {
        console.info(`[APEX Auth OTP] Teléfono ${normalizedPhone} -> código temporal: ${otpCode}`);
      }

      return {
        sent: true,
        phone: normalizedPhone,
        expires_in_seconds: 300,
        message: 'Código de 6 dígitos enviado. Válido por 5 minutos (máximo 3 intentos).',
        ...(env.nodeEnv !== 'production' ? { dev_otp_preview: otpCode } : {}),
      };
    },

    async verifyPhoneOtp(payload, ipAddress = null) {
      const data = parseOrThrowValidationError(phoneOtpVerifySchema, payload || {});
      const normalizedPhone = normalizeCostaRicaPhone(data.phone);
      if (!normalizedPhone) {
        throw new AppError(
          'Ingresa un número de teléfono válido de Costa Rica (+506 XXXX-XXXX).',
          400,
          'INVALID_CR_PHONE'
        );
      }

      const activeOtp = await userRepo.findActivePhoneOtp(normalizedPhone);
      if (!activeOtp) {
        throw new AppError(
          'El código OTP ha expirado o no fue solicitado. Solicita uno nuevo.',
          400,
          'INVALID_OR_EXPIRED_OTP'
        );
      }

      if (Number(activeOtp.attempts) >= Number(activeOtp.max_attempts || 3)) {
        await userRepo.registerPhoneOtpAttempt(activeOtp.id, {
          nextAttempts: Number(activeOtp.attempts),
          markUsed: true,
        });
        throw new AppError(
          'Se agotaron los 3 intentos permitidos. Solicita un nuevo código OTP.',
          429,
          'OTP_MAX_ATTEMPTS_EXCEEDED'
        );
      }

      const storedHash = String(activeOtp.code_hash || '');
      let matches = false;
      if (storedHash.startsWith('$2')) {
        matches = await bcrypt.compare(data.code, storedHash);
      } else {
        const candidateHash = crypto.createHash('sha256').update(data.code).digest('hex');
        matches =
          candidateHash.length === storedHash.length &&
          crypto.timingSafeEqual(
            Buffer.from(candidateHash, 'utf8'),
            Buffer.from(storedHash, 'utf8')
          );
      }

      if (!matches) {
        const nextAttempts = Number(activeOtp.attempts || 0) + 1;
        const maxAtt = Number(activeOtp.max_attempts || 3);
        const exhausted = nextAttempts >= maxAtt;
        await userRepo.registerPhoneOtpAttempt(activeOtp.id, {
          nextAttempts,
          markUsed: exhausted,
        });
        throw new AppError(
          exhausted
            ? 'Código incorrecto. Se alcanzó el límite de 3 intentos; solicita un nuevo código.'
            : `Código OTP incorrecto. Te quedan ${maxAtt - nextAttempts} intento(s).`,
          400,
          exhausted ? 'OTP_MAX_ATTEMPTS_EXCEEDED' : 'INVALID_OTP_CODE'
        );
      }

      await userRepo.registerPhoneOtpAttempt(activeOtp.id, {
        nextAttempts: Number(activeOtp.attempts || 0) + 1,
        markUsed: true,
      });

      let user = userRepo.findByPhone ? await userRepo.findByPhone(normalizedPhone) : null;
      let isNewUser = false;

      if (user) {
        if (
          user.status === USER_STATUSES.SUSPENDIDO ||
          user.status === USER_STATUSES.ANONIMIZADO
        ) {
          throw new AppError(
            'Tu cuenta se encuentra suspendida o anonimizada.',
            403,
            'ACCOUNT_BLOCKED'
          );
        }
        user = await userRepo.updateProfileOrStatus(user.id, {
          phone: normalizedPhone,
          phone_verified: true,
        });
      } else {
        isNewUser = true;
        const digits8 = normalizedPhone.replace(/\D/g, '').slice(-8);
        const generatedEmail = `tel_${digits8}@usuarios.apexcr.com`;
        const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_SALT_ROUNDS);
        user = await runInTransaction(async (transaction) => {
          const activePolicies = await legalRepo.getActivePolicies({
            policyTypes: [LEGAL_POLICY_TYPES.PRIVACIDAD, LEGAL_POLICY_TYPES.TERMINOS],
            transaction,
          });
          const created = await userRepo.createUser(
            {
              full_name: data.full_name || `Comprador ${digits8}`,
              email: generatedEmail,
              phone: normalizedPhone,
              phone_verified: true,
              password_hash: randomPasswordHash,
              role: USER_ROLES.COMPRADOR,
              status: USER_STATUSES.ACTIVO,
            },
            { transaction }
          );
          for (const policy of activePolicies || []) {
            await legalRepo.recordConsent(
              {
                user_id: created.id,
                policy_id: policy.id,
                ip_address: ipAddress || '0.0.0.0',
                purpose: 'registro_rapido_telefono_otp_ley_8968',
                accepted_at: new Date(),
              },
              { transaction }
            );
          }
          await auditRepo.logAction(
            {
              actor_id: created.id,
              actor_role: USER_ROLES.COMPRADOR,
              action: 'USER_REGISTERED_PHONE_OTP',
              entity_type: 'User',
              entity_id: created.id,
              details: { phone: normalizedPhone, ip_address: ipAddress || '0.0.0.0' },
            },
            { transaction }
          );
          return created;
        });
      }

      const token = signAuthToken(user);
      await auditRepo.logAction({
        actor_id: user.id,
        actor_role: user.role,
        action: 'USER_LOGIN_PHONE_OTP',
        entity_type: 'User',
        entity_id: user.id,
        details: { phone: normalizedPhone, is_new_user: isNewUser },
      });

      return { token, user, is_new_user: isNewUser };
    },

    async updateDeliveryProfile(userId, payload) {
      const data = parseOrThrowValidationError(deliveryProfileUpdateSchema, payload || {});
      const normalizedPhone = normalizeCostaRicaPhone(data.phone);
      if (!normalizedPhone) {
        throw new AppError(
          'El teléfono debe tener formato de Costa Rica (+506 XXXX-XXXX).',
          400,
          'INVALID_CR_PHONE'
        );
      }

      if (userRepo.findByPhone) {
        const existingPhoneUser = await userRepo.findByPhone(normalizedPhone);
        if (existingPhoneUser && Number(existingPhoneUser.id) !== Number(userId)) {
          throw new AppError(
            'El número de teléfono ya pertenece a otra cuenta registrada.',
            409,
            'PHONE_ALREADY_EXISTS'
          );
        }
      }

      const updated = await userRepo.updateProfileOrStatus(userId, {
        full_name: data.full_name,
        national_id: data.national_id,
        phone: normalizedPhone,
        province: data.province,
        canton: data.canton,
        district: data.district,
        exact_address: data.exact_address,
        delivery_notes: data.delivery_notes ?? null,
      });

      if (!updated) {
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }

      await auditRepo.logAction({
        actor_id: userId,
        actor_role: updated.role,
        action: 'USER_DELIVERY_PROFILE_UPDATED',
        entity_type: 'User',
        entity_id: userId,
        details: {
          province: data.province,
          canton: data.canton,
          district: data.district,
        },
      });

      return this.getProfile(userId);
    },

    async updateUserAvatar(userId, uploadedFile) {
      if (!uploadedFile?.filename) {
        throw new AppError(
          'Debes seleccionar una imagen válida (.jpg, .jpeg, .png o .webp, máx. 4 MB).',
          400,
          'AVATAR_FILE_REQUIRED'
        );
      }

      const current = await userRepo.findById(userId);
      if (!current) {
        if (uploadedFile.path && fs.existsSync(uploadedFile.path)) {
          fs.unlinkSync(uploadedFile.path);
        }
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }

      const previousUrl = String(current.avatar_url || '');
      const avatarUrl = `/uploads/avatars/${uploadedFile.filename}`;

      const updated = await userRepo.updateProfileOrStatus(userId, {
        avatar_url: avatarUrl,
      });

      if (previousUrl.startsWith('/uploads/avatars/')) {
        const previousFilename = path.basename(previousUrl);
        if (previousFilename && previousFilename !== uploadedFile.filename) {
          const previousAbsPath = path.join(AVATARS_DIR, previousFilename);
          if (fs.existsSync(previousAbsPath)) {
            try {
              fs.unlinkSync(previousAbsPath);
            } catch {
              // Ignora si el archivo previo ya no existe
            }
          }
        }
      }

      await auditRepo.logAction({
        actor_id: userId,
        actor_role: updated.role,
        action: 'USER_AVATAR_UPDATED',
        entity_type: 'User',
        entity_id: userId,
        details: { avatar_url: avatarUrl },
      });

      const refreshed = await this.getProfile(userId);
      return {
        avatar_url: avatarUrl,
        user: refreshed,
      };
    },

    async changePassword(userId, payload) {
      const data = parseOrThrowValidationError(changePasswordSchema, payload || {});
      const user = await userRepo.findById(userId, { includePassword: true });
      if (!user) {
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }

      const matches = await bcrypt.compare(data.current_password, user.password_hash);
      if (!matches) {
        throw new AppError(
          'La contraseña actual es incorrecta.',
          401,
          'INVALID_CURRENT_PASSWORD'
        );
      }

      const newPasswordHash = await bcrypt.hash(data.new_password, BCRYPT_SALT_ROUNDS);
      await runInTransaction(async (transaction) => {
        await userRepo.updatePasswordHash(user.id, newPasswordHash, { transaction });
        await auditRepo.logAction(
          {
            actor_id: user.id,
            actor_role: user.role,
            action: 'USER_PASSWORD_CHANGED',
            entity_type: 'User',
            entity_id: user.id,
            details: { changed_via: 'authenticated_profile' },
          },
          { transaction }
        );
      });

      return {
        changed: true,
        message: 'Contraseña actualizada de forma segura.',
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
export const authenticateWithGoogle = (...args) => authService.authenticateWithGoogle(...args);
export const requestPhoneOtp = (...args) => authService.requestPhoneOtp(...args);
export const verifyPhoneOtp = (...args) => authService.verifyPhoneOtp(...args);
export const updateDeliveryProfile = (...args) => authService.updateDeliveryProfile(...args);
export const updateUserAvatar = (...args) => authService.updateUserAvatar(...args);
export const changePassword = (...args) => authService.changePassword(...args);
