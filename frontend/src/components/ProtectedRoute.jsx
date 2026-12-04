import { AuthMiddleware } from '../middlewares/authMiddleware.jsx';
import { RoleMiddleware } from '../middlewares/roleMiddleware.jsx';

export function ProtectedRoute({ children, allowedRoles = [] }) {
  return (
    <AuthMiddleware>
      <RoleMiddleware allowedRoles={allowedRoles}>{children}</RoleMiddleware>
    </AuthMiddleware>
  );
}

export default ProtectedRoute;
