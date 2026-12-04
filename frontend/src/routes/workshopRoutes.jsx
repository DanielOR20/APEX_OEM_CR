import { Route } from 'react-router-dom';
import { AuthMiddleware } from '../middlewares/authMiddleware.jsx';
import { RoleMiddleware } from '../middlewares/roleMiddleware.jsx';
import { WorkshopDashboardPage } from '../pages/workshop/WorkshopDashboardPage.jsx';
import { WorkshopInventoryPage } from '../pages/workshop/WorkshopInventoryPage.jsx';
import { WorkshopRequestsQuotesPage } from '../pages/workshop/WorkshopRequestsQuotesPage.jsx';
import { WorkshopOrdersFulfillmentPage } from '../pages/workshop/WorkshopOrdersFulfillmentPage.jsx';
import { ROUTE_PATHS } from './routePaths.js';

export const WORKSHOP_ROUTE_DEFINITIONS = [
  { path: ROUTE_PATHS.WORKSHOP_HOME, element: <WorkshopDashboardPage /> },
  { path: ROUTE_PATHS.WORKSHOP_INVENTORY, element: <WorkshopInventoryPage /> },
  { path: ROUTE_PATHS.WORKSHOP_QUOTES, element: <WorkshopRequestsQuotesPage /> },
  { path: ROUTE_PATHS.WORKSHOP_ORDERS, element: <WorkshopOrdersFulfillmentPage /> },
];

export function renderWorkshopRoutes() {
  return WORKSHOP_ROUTE_DEFINITIONS.map((routeDef) => (
    <Route
      key={routeDef.path}
      path={routeDef.path}
      element={
        <AuthMiddleware>
          <RoleMiddleware allowedRoles={['colaborador', 'taller']}>
            {routeDef.element}
          </RoleMiddleware>
        </AuthMiddleware>
      }
    />
  ));
}

export default renderWorkshopRoutes;
