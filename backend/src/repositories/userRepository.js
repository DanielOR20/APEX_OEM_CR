import { Op } from 'sequelize';
import {
  Role,
  User,
  UserConsent,
  LegalPolicy,
  UserGarage,
  RevokedToken,
  PasswordResetToken,
  PhoneOtpCode,
} from '../models/index.js';
import { USER_STATUSES } from '../config/constants.js';

/**
 * Elimina campos sensibles antes de exponer un usuario fuera de la capa de repositorio.
 */
export function sanitizeUser(userInstance) {
  if (!userInstance) return null;
  const plain = typeof userInstance.toJSON === 'function' ? userInstance.toJSON() : { ...userInstance };
  delete plain.password_hash;
  return plain;
}

export const userRepository = {
  async findByEmail(email, { includePassword = false, transaction } = {}) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const targetModel = includePassword ? User.scope('withSecrets') : User;
    return targetModel.findOne({
      where: { email: normalizedEmail },
      attributes: includePassword ? undefined : { exclude: ['password_hash'] },
      transaction,
    });
  },

  async findByPhone(phone, { includePassword = false, transaction } = {}) {
    if (!phone) return null;
    const raw = String(phone).trim();
    const digits = raw.replace(/\D/g, '').slice(-8);
    const candidates = [...new Set([raw, `+506 ${digits.slice(0, 4)}-${digits.slice(4)}`, `+506${digits}`])];
    const targetModel = includePassword ? User.scope('withSecrets') : User;
    return targetModel.findOne({
      where: { phone: { [Op.in]: candidates } },
      attributes: includePassword ? undefined : { exclude: ['password_hash'] },
      transaction,
    });
  },

  async findByGoogleId(googleId, { includePassword = false, transaction } = {}) {
    if (!googleId) return null;
    const targetModel = includePassword ? User.scope('withSecrets') : User;
    return targetModel.findOne({
      where: { google_id: String(googleId).trim() },
      attributes: includePassword ? undefined : { exclude: ['password_hash'] },
      transaction,
    });
  },

  async findById(id, { includePassword = false, includeConsents = false, transaction } = {}) {
    const include = includeConsents
      ? [
          {
            model: UserConsent,
            as: 'consents',
            include: [
              {
                model: LegalPolicy,
                as: 'policy',
                attributes: ['id', 'policy_type', 'version', 'title', 'is_active'],
              },
            ],
          },
        ]
      : undefined;

    const targetModel = includePassword ? User.scope('withSecrets') : User;
    return targetModel.findByPk(id, {
      attributes: includePassword ? undefined : { exclude: ['password_hash'] },
      include,
      transaction,
    });
  },

  async findRoleByCode(code, { transaction } = {}) {
    if (!code) return null;
    try {
      return await Role.findOne({
        where: { code: String(code).trim().toLowerCase() },
        transaction,
      });
    } catch {
      return null;
    }
  },

  async createUser(userData, { transaction } = {}) {
    let resolvedRoleId = userData.role_id ?? null;
    if (!resolvedRoleId && userData.role) {
      const roleRow = await this.findRoleByCode(userData.role, { transaction });
      resolvedRoleId = roleRow?.id ?? null;
    }
    const payload = {
      ...userData,
      ...(resolvedRoleId ? { role_id: resolvedRoleId } : {}),
      email: String(userData.email).trim().toLowerCase(),
    };
    const user = await User.create(payload, { transaction });
    return sanitizeUser(user);
  },

  async updateProfileOrStatus(userId, updates, { transaction } = {}) {
    const user = await User.findByPk(userId, { transaction });
    if (!user) return null;

    const allowedUpdates = {};
    const editableFields = [
      'full_name',
      'phone',
      'status',
      'google_id',
      'avatar_url',
      'national_id',
      'province',
      'canton',
      'district',
      'exact_address',
      'delivery_notes',
      'phone_verified',
    ];
    for (const field of editableFields) {
      if (updates[field] !== undefined) {
        allowedUpdates[field] = updates[field];
      }
    }

    await user.update(allowedUpdates, { transaction });
    return sanitizeUser(user);
  },

  async updatePasswordHash(userId, passwordHash, { transaction } = {}) {
    const user = await User.findByPk(userId, { transaction });
    if (!user) return null;
    await user.update({ password_hash: passwordHash }, { transaction });
    return sanitizeUser(user);
  },

  async anonymizePersonalData(userId, { transaction } = {}) {
    const user = await User.findByPk(userId, { transaction });
    if (!user) return null;

    await user.update(
      {
        full_name: `Usuario Anonimizado #${userId}`,
        email: `anon_${userId}@anonimizado.apexcr.local`,
        phone: null,
        national_id: null,
        exact_address: null,
        delivery_notes: null,
        password_hash: 'ANONIMIZADO_SIN_ACCESO',
        status: USER_STATUSES.ANONIMIZADO,
      },
      { transaction }
    );

    await UserGarage.update(
      {
        nickname: null,
        vin_optional: null,
      },
      {
        where: { user_id: userId },
        transaction,
      }
    );

    return sanitizeUser(user);
  },

  // --- Revocación de sesiones JWT (RevokedToken) ---
  async revokeToken({ token_jti, user_id, expires_at }, { transaction } = {}) {
    const [record] = await RevokedToken.findOrCreate({
      where: { token_jti },
      defaults: {
        token_jti,
        user_id,
        expires_at,
        revoked_at: new Date(),
      },
      transaction,
    });
    return record;
  },

  async isTokenRevoked(tokenJti) {
    if (!tokenJti) return false;
    const found = await RevokedToken.findOne({
      where: { token_jti: tokenJti },
      attributes: ['id'],
    });
    return Boolean(found);
  },

  // --- Recuperación de contraseña (PasswordResetToken) ---
  async createPasswordResetToken({ user_id, code_hash, expires_at }, { transaction } = {}) {
    await PasswordResetToken.update(
      { used: true },
      { where: { user_id, used: false }, transaction }
    );

    return PasswordResetToken.create(
      {
        user_id,
        code_hash,
        expires_at,
        used: false,
      },
      { transaction }
    );
  },

  async findValidPasswordResetToken(userId, { transaction } = {}) {
    return PasswordResetToken.scope('withSecrets').findOne({
      where: {
        user_id: userId,
        used: false,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['created_at', 'DESC']],
      transaction,
    });
  },

  async markPasswordResetTokenUsed(tokenId, { transaction } = {}) {
    const record = await PasswordResetToken.findByPk(tokenId, { transaction });
    if (!record) return null;
    return record.update({ used: true }, { transaction });
  },

  // --- OTP Telefónico (+506) ---
  async createPhoneOtp({ phone, code_hash, expires_at }, { transaction } = {}) {
    await PhoneOtpCode.update(
      { used: true },
      { where: { phone, used: false }, transaction }
    );
    return PhoneOtpCode.create(
      {
        phone,
        code_hash,
        attempts: 0,
        max_attempts: 3,
        expires_at,
        used: false,
      },
      { transaction }
    );
  },

  async findActivePhoneOtp(phone, { transaction } = {}) {
    return PhoneOtpCode.scope('withSecrets').findOne({
      where: {
        phone,
        used: false,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['created_at', 'DESC']],
      transaction,
    });
  },

  async registerPhoneOtpAttempt(otpId, { nextAttempts, markUsed = false }, { transaction } = {}) {
    const record = await PhoneOtpCode.findByPk(otpId, { transaction });
    if (!record) return null;
    return record.update(
      {
        attempts: nextAttempts,
        ...(markUsed ? { used: true } : {}),
      },
      { transaction }
    );
  },
};

export default userRepository;
