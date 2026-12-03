import { Op } from 'sequelize';
import {
  User,
  UserConsent,
  LegalPolicy,
  UserGarage,
  RevokedToken,
  PasswordResetToken,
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
    return User.findOne({
      where: { email: normalizedEmail },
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

    return User.findByPk(id, {
      attributes: includePassword ? undefined : { exclude: ['password_hash'] },
      include,
      transaction,
    });
  },

  async createUser(userData, { transaction } = {}) {
    const payload = {
      ...userData,
      email: String(userData.email).trim().toLowerCase(),
    };
    const user = await User.create(payload, { transaction });
    return sanitizeUser(user);
  },

  async updateProfileOrStatus(userId, updates, { transaction } = {}) {
    const user = await User.findByPk(userId, { transaction });
    if (!user) return null;

    const allowedUpdates = {};
    if (updates.full_name !== undefined) allowedUpdates.full_name = updates.full_name;
    if (updates.phone !== undefined) allowedUpdates.phone = updates.phone;
    if (updates.status !== undefined) allowedUpdates.status = updates.status;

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
    return PasswordResetToken.findOne({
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
};

export default userRepository;
