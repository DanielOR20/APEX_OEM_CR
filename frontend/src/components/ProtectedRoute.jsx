import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Loader2 } from 'lucide-react';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ children, allowedRoles = [] }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="ios-card flex items-center gap-3 px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" />
          <span className="text-sm font-medium text-[#52525B]">
            Verificando tu sesión...
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    const homeForRole = getDashboardPathForRole(user?.role);

    return (
      <div className="mx-auto max-w-xl py-12">
        <div className="ios-card-lg p-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9] font-mono-tech">
            ACCESO RESTRINGIDO
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B]">
            Esta sección no está disponible para tu cuenta
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
            Tu sesión actual tiene el rol{' '}
            <span className="font-mono-tech font-semibold text-[#18181B]">
              {user?.role}
            </span>
            , pero esta ruta requiere:{' '}
            <span className="font-mono-tech font-semibold text-[#6D28D9]">
              {allowedRoles.join(' / ')}
            </span>
            .
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link to={homeForRole} className="ios-btn-primary">
              <ArrowLeft className="h-4 w-4" />
              Ir a mi panel ({user?.role})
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

export default ProtectedRoute;
