import { Route } from 'react-router-dom';
import { AuthMiddleware } from '../middlewares/authMiddleware.jsx';
import { RoleMiddleware } from '../middlewares/roleMiddleware.jsx';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage.jsx';
import { AdminModerationPage } from '../pages/admin/AdminModerationPage.jsx';
import { AdminUsersGovernancePage } from '../pages/admin/AdminUsersGovernancePage.jsx';
import { AdminOperationsPage } from '../pages/admin/AdminOperationsPage.jsx';
import { Admin3DModelsPage } from '../pages/admin/Admin3DModelsPage.jsx';
import { AdminAiMetricsPage } from '../pages/admin/AdminAiMetricsPage.jsx';
import { AiAgentsCenterPage } from '../pages/ai/AiAgentsCenterPage.jsx';
import { AuditorDashboardPage } from '../pages/auditor/AuditorDashboardPage.jsx';
import { ROUTE_PATHS } from './routePaths.js';

export const ADMIN_ROUTE_DEFINITIONS = [
  { path: ROUTE_PATHS.ADMIN_HOME, element: <AdminDashboardPage />, roles: ['admin'] },
  { path: ROUTE_PATHS.ADMIN_MODERATION, element: <AdminModerationPage />, roles: ['admin'] },
  { path: '/admin/moderation', element: <AdminModerationPage />, roles: ['admin'] },
  { path: ROUTE_PATHS.ADMIN_USERS, element: <AdminUsersGovernancePage />, roles: ['admin'] },
  { path: ROUTE_PATHS.ADMIN_OPERATIONS, element: <AdminOperationsPage />, roles: ['admin'] },
  { path: '/admin/operations', element: <AdminOperationsPage />, roles: ['admin'] },
  { path: ROUTE_PATHS.ADMIN_3D_MODELS, element: <Admin3DModelsPage />, roles: ['admin'] },
  { path: ROUTE_PATHS.ADMIN_AI_METRICS, element: <AdminAiMetricsPage />, roles: ['admin', 'auditor'] },
  { path: '/admin/metricas-ia', element: <AdminAiMetricsPage />, roles: ['admin', 'auditor'] },
  { path: ROUTE_PATHS.AI_CENTER, element: <AiAgentsCenterPage />, roles: ['admin', 'auditor'] },
  { path: ROUTE_PATHS.AUDITOR_HOME, element: <AuditorDashboardPage />, roles: ['auditor', 'admin'] },
];

export function renderAdminRoutes() {
  return ADMIN_ROUTE_DEFINITIONS.map((routeDef) => (
    <Route
      key={routeDef.path}
      path={routeDef.path}
      element={
        <AuthMiddleware>
          <RoleMiddleware allowedRoles={routeDef.roles}>{routeDef.element}</RoleMiddleware>
        </AuthMiddleware>
      }
    />
  ));
}

export default renderAdminRoutes;
