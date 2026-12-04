import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getDashboardRouteByRole,
  normalizeRoleName,
} from '../models/userModel.js';

export function RoleMiddleware({ children, allowedRoles = [] }) {
  const { user } = useAuth();

  const normalizedAllowed = allowedRoles.map((r) => normalizeRoleName(r));
  const userRole = normalizeRoleName(user?.role);

  if (normalizedAllowed.length > 0 && !normalizedAllowed.includes(userRole)) {
    const homeForRole = getDashboardRouteByRole(userRole);

    return (
      <div className="mx-auto flex h-full max-w-xl items-center justify-center">
        <div className="ios-card-lg p-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
            ACCESO RESTRINGIDO
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B]">
            Esta sección no está disponible para tu cuenta
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
            Tu sesión actual tiene el rol{' '}
            <span className="font-mono-tech font-semibold text-[#18181B]">
              {userRole}
            </span>
            , pero esta ruta requiere:{' '}
            <span className="font-mono-tech font-semibold text-[#6D28D9]">
              {normalizedAllowed.join(' / ')}
            </span>
            .
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link to={homeForRole} className="ios-btn-primary">
              <ArrowLeft className="h-4 w-4" />
              Ir a mi panel
            </Link>
            <Link to="/" className="ios-btn-secondary">
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

export default RoleMiddleware;
