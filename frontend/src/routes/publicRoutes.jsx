import { Route } from 'react-router-dom';
import { AuthMiddleware } from '../middlewares/authMiddleware.jsx';
import { LandingPage } from '../pages/LandingPage.jsx';
import { LoginPage } from '../pages/LoginPage.jsx';
import { RegisterBuyerPage } from '../pages/RegisterBuyerPage.jsx';
import { RegisterWorkshopPage } from '../pages/RegisterWorkshopPage.jsx';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage.jsx';
import { LegalPrivacyPage } from '../pages/LegalPrivacyPage.jsx';
import { ProfilePrivacyPage } from '../pages/ProfilePrivacyPage.jsx';
import { HttpStatusPage } from '../pages/HttpStatusPage.jsx';
import { ROUTE_PATHS } from './routePaths.js';

export const PUBLIC_ROUTE_DEFINITIONS = [
  { path: ROUTE_PATHS.HOME, element: <LandingPage />, requiresAuth: false },
  { path: ROUTE_PATHS.LOGIN, element: <LoginPage />, requiresAuth: false },
  { path: ROUTE_PATHS.REGISTER, element: <RegisterBuyerPage />, requiresAuth: false },
  { path: ROUTE_PATHS.REGISTER_BUYER, element: <RegisterBuyerPage />, requiresAuth: false },
  { path: ROUTE_PATHS.REGISTER_WORKSHOP, element: <RegisterWorkshopPage />, requiresAuth: false },
  { path: ROUTE_PATHS.RECOVER, element: <ForgotPasswordPage />, requiresAuth: false },
  { path: ROUTE_PATHS.RECOVER_PASSWORD, element: <ForgotPasswordPage />, requiresAuth: false },
  { path: ROUTE_PATHS.LEGAL, element: <LegalPrivacyPage />, requiresAuth: false },
  { path: ROUTE_PATHS.POLICIES, element: <LegalPrivacyPage />, requiresAuth: false },
  { path: ROUTE_PATHS.HTTP_STATUS, element: <HttpStatusPage />, requiresAuth: false },
  { path: ROUTE_PATHS.PROFILE_PRIVACY, element: <ProfilePrivacyPage />, requiresAuth: true },
  { path: ROUTE_PATHS.PRIVACY, element: <ProfilePrivacyPage />, requiresAuth: true },
];

export function renderPublicRoutes() {
  return PUBLIC_ROUTE_DEFINITIONS.map((routeDef) => (
    <Route
      key={routeDef.path}
      path={routeDef.path}
      element={
        routeDef.requiresAuth ? (
          <AuthMiddleware>{routeDef.element}</AuthMiddleware>
        ) : (
          routeDef.element
        )
      }
    />
  ));
}

export default renderPublicRoutes;
