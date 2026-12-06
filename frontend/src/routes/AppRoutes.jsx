import { Route, Routes } from 'react-router-dom';
import { HttpStatusPage } from '../pages/HttpStatusPage.jsx';
import { ROUTE_PATHS } from './routePaths.js';
import { renderPublicRoutes } from './publicRoutes.jsx';
import { renderBuyerRoutes } from './buyerRoutes.jsx';
import { renderWorkshopRoutes } from './workshopRoutes.jsx';
import { renderAdminRoutes } from './adminRoutes.jsx';

export function NotFoundPage() {
  return <HttpStatusPage defaultCode={404} />;
}

export function AppRoutes() {
  return (
    <Routes>
      {renderPublicRoutes()}
      {renderBuyerRoutes()}
      {renderWorkshopRoutes()}
      {renderAdminRoutes()}
      <Route path={ROUTE_PATHS.NOT_FOUND} element={<HttpStatusPage defaultCode={404} />} />
    </Routes>
  );
}

export default AppRoutes;
