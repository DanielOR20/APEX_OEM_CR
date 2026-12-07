import { authService } from '../services/authService.js';

/**
 * Factory for the dedicated user profile & avatar controller.
 * Delegates business logic to authService while normalizing HTTP 200 responses.
 */
export function createUserController({ service = authService } = {}) {
  const handle = (action) => async (req, res, next) => {
    try {
      const data = await action(req);
      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      return next(error);
    }
  };

  return {
    getMyProfile: handle((req) => service.getProfile(req.user?.id)),
    updateMyProfile: handle((req) => service.updateDeliveryProfile(req.user?.id, req.body ?? {})),
    uploadAvatar: handle((req) => service.updateUserAvatar(req.user?.id, req.file)),
    changeMyPassword: handle((req) => service.changePassword(req.user?.id, req.body ?? {})),
  };
}

export const {
  getMyProfile,
  updateMyProfile,
  uploadAvatar,
  changeMyPassword,
} = createUserController();
