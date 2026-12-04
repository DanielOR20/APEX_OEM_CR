import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function AuthMiddleware({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-full min-h-[50vh] items-center justify-center">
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

  return children;
}

export default AuthMiddleware;
