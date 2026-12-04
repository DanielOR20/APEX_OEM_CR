import { Link, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getDashboardRouteByRole } from '../models/userModel.js';
import { ROUTE_PATHS } from './routePaths.js';
import { renderPublicRoutes } from './publicRoutes.jsx';
import { renderBuyerRoutes } from './buyerRoutes.jsx';
import { renderWorkshopRoutes } from './workshopRoutes.jsx';
import { renderAdminRoutes } from './adminRoutes.jsx';

export function NotFoundPage() {
  const { isAuthenticated, user } = useAuth();
  const homePath = isAuthenticated ? getDashboardRouteByRole(user?.role) : ROUTE_PATHS.HOME;

  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="ios-card-lg p-9">
        <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">Error 404</span>
        <h1 className="mt-4 text-2xl font-bold text-[#09090B]">Ruta no encontrada</h1>
        <p className="mt-2 text-sm text-[#52525B]">
          La vista solicitada no existe o fue movida dentro de APEX OEM CR.
        </p>
        <Link to={homePath} className="ios-btn-primary mt-6">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      {renderPublicRoutes()}
      {renderBuyerRoutes()}
      {renderWorkshopRoutes()}
      {renderAdminRoutes()}
      <Route path={ROUTE_PATHS.NOT_FOUND} element={<NotFoundPage />} />
    </Routes>
  );
}

export default AppRoutes;
