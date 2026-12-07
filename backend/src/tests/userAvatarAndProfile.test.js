import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { jest } from '@jest/globals';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { createApp } from '../app.js';
import { models } from '../models/index.js';
import { AVATARS_DIR, UPLOAD_POLICIES } from '../middlewares/uploadMiddleware.js';
import { createAuthService } from '../services/authService.js';
import { createUserController } from '../controllers/userController.js';
import * as migUserAvatar from '../migrations/202612070001-ensure-users-avatar-url.js';

describe('Foto de Perfil (avatar_url), Migración Sequelize, Upload Magic-Bytes y Cambio de Contraseña', () => {
  const app = createApp();

  test('User define avatar_url STRING(512) nullable, existe migración idempotente y política avatar (4 MB)', () => {
    const attr = models.User.rawAttributes.avatar_url;
    expect(attr).toBeDefined();
    expect(attr.allowNull).toBe(true);
    expect(String(attr.type.toString())).toContain('512');

    expect(typeof migUserAvatar.up).toBe('function');
    expect(typeof migUserAvatar.down).toBe('function');

    expect(UPLOAD_POLICIES.avatar).toBeDefined();
    expect(UPLOAD_POLICIES.avatar.folder).toBe('avatars');
    expect(UPLOAD_POLICIES.avatar.maxBytes).toBe(4 * 1024 * 1024);
    expect(UPLOAD_POLICIES.avatar.allowedExtensions.has('.webp')).toBe(true);
    expect(UPLOAD_POLICIES.avatar.allowedExtensions.has('.jpg')).toBe(true);
    expect(UPLOAD_POLICIES.avatar.allowedExtensions.has('.png')).toBe(true);
    expect(UPLOAD_POLICIES.avatar.allowedExtensions.has('.svg')).toBe(false);
  });

  test('PATCH /api/v1/users/me/avatar exige JWT (401) y bloquea falsificación binaria (.exe renombrado a .png)', async () => {
    const unauth = await request(app).patch('/api/v1/users/me/avatar');
    expect(unauth.statusCode).toBe(401);

    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    fs.mkdirSync(AVATARS_DIR, { recursive: true });
    const filesBefore = fs.readdirSync(AVATARS_DIR);
    const fakeExeAsPng = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

    const forged = await request(app)
      .patch('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${buyerToken}`)
      .attach('avatar', fakeExeAsPng, {
        filename: 'forged-avatar.png',
        contentType: 'image/png',
      });

    expect(forged.statusCode).toBe(400);
    expect(forged.body.code).toBe('INVALID_FILE_SIGNATURE');
    expect(fs.readdirSync(AVATARS_DIR)).toEqual(filesBefore);
    expect(path.basename(AVATARS_DIR)).toBe('avatars');
  });

  test('authService.updateUserAvatar persiste /uploads/avatars/... y changePassword valida clave actual con bcrypt', async () => {
    const originalHash = await bcrypt.hash('Password123', 6);
    const dbUser = {
      id: 25,
      full_name: 'Daniel Rojas CR',
      email: 'daniel@apexcr.com',
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
      avatar_url: null,
      password_hash: originalHash,
      consents: [],
    };

    const auditLogs = [];
    const svc = createAuthService({
      userRepo: {
        findById: jest.fn(async (id, opts = {}) => {
          if (Number(id) !== dbUser.id) return null;
          if (opts.includePassword) return { ...dbUser };
          const { password_hash: _omit, ...safe } = dbUser;
          return safe;
        }),
        updateProfileOrStatus: jest.fn(async (_id, updates) => {
          Object.assign(dbUser, updates);
          const { password_hash: _omit, ...safe } = dbUser;
          return safe;
        }),
        updatePasswordHash: jest.fn(async (_id, nextHash) => {
          dbUser.password_hash = nextHash;
        }),
      },
      legalRepo: {
        getUserConsents: jest.fn(async () => []),
      },
      auditRepo: {
        logAction: jest.fn(async (entry) => {
          auditLogs.push(entry);
        }),
      },
      runInTransaction: async (cb) => cb({ id: 'mock-tx' }),
    });

    const avatarRes = await svc.updateUserAvatar(25, {
      filename: '1700000005-pilot-avatar.webp',
    });

    expect(avatarRes.avatar_url).toBe('/uploads/avatars/1700000005-pilot-avatar.webp');
    expect(avatarRes.user.avatar_url).toBe('/uploads/avatars/1700000005-pilot-avatar.webp');
    expect(auditLogs.some((a) => a.action === 'USER_AVATAR_UPDATED')).toBe(true);

    await expect(
      svc.changePassword(25, {
        current_password: 'WrongPassword1',
        new_password: 'NewPassword456',
      })
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CURRENT_PASSWORD',
    });

    const pwdRes = await svc.changePassword(25, {
      current_password: 'Password123',
      new_password: 'NewPassword456',
    });
    expect(pwdRes.changed).toBe(true);
    expect(await bcrypt.compare('NewPassword456', dbUser.password_hash)).toBe(true);
    expect(auditLogs.some((a) => a.action === 'USER_PASSWORD_CHANGED')).toBe(true);
  });

  test('PUT /api/v1/auth/change-password requiere JWT (401)', async () => {
    const res = await request(app)
      .put('/api/v1/auth/change-password')
      .send({ current_password: 'Password123', new_password: 'NewPassword456' });

    expect(res.statusCode).toBe(401);
  });

  test('createUserController delega uploadAvatar y endpoints de perfil con respuestas HTTP 200 y next(error)', async () => {
    const avatarPayload = {
      avatar_url: '/uploads/avatars/avatar-demo.png',
      user: { id: 25, avatar_url: '/uploads/avatars/avatar-demo.png' },
    };
    const mockService = {
      getProfile: jest.fn().mockResolvedValue({ user: { id: 25 } }),
      updateDeliveryProfile: jest.fn().mockResolvedValue({ id: 25, full_name: 'Carlos MX' }),
      updateUserAvatar: jest.fn().mockResolvedValue(avatarPayload),
      changePassword: jest.fn().mockRejectedValue(new Error('boom')),
    };
    const controller = createUserController({ service: mockService });
    const makeRes = () => ({
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    });

    const next = jest.fn();
    const resAvatar = makeRes();
    const fakeFile = { filename: 'avatar-demo.png' };
    await controller.uploadAvatar({ user: { id: 25 }, file: fakeFile }, resAvatar, next);

    expect(mockService.updateUserAvatar).toHaveBeenCalledWith(25, fakeFile);
    expect(resAvatar.statusCode).toBe(200);
    expect(resAvatar.body).toEqual({ success: true, data: avatarPayload });
    expect(next).not.toHaveBeenCalled();

    const resProfile = makeRes();
    await controller.getMyProfile({ user: { id: 25 } }, resProfile, next);
    expect(mockService.getProfile).toHaveBeenCalledWith(25);
    expect(resProfile.statusCode).toBe(200);

    const resErr = makeRes();
    await controller.changeMyPassword({ user: { id: 25 }, body: {} }, resErr, next);
    expect(next).toHaveBeenCalledTimes(1);

    const unauthMe = await request(app).get('/api/v1/users/me');
    expect(unauthMe.statusCode).toBe(401);
  });
});
