import { Navigate, Route } from 'react-router-dom';
import { AuthMiddleware } from '../middlewares/authMiddleware.jsx';
import { RoleMiddleware } from '../middlewares/roleMiddleware.jsx';
import { DeliveryProfileMiddleware } from '../middlewares/deliveryProfileMiddleware.jsx';
import { ProfilePrivacyPage } from '../pages/ProfilePrivacyPage.jsx';
import { BuyerGaragePage } from '../pages/buyer/BuyerGaragePage.jsx';
import { OemCatalogExplorerPage } from '../pages/buyer/OemCatalogExplorerPage.jsx';
import { OemPartDetailComparatorPage } from '../pages/buyer/OemPartDetailComparatorPage.jsx';
import { Buyer3DStudioPage } from '../pages/buyer/Buyer3DStudioPage.jsx';
import { BuyerWishlistPage } from '../pages/buyer/BuyerWishlistPage.jsx';
import { BuyerRequestsQuotesPage } from '../pages/buyer/BuyerRequestsQuotesPage.jsx';
import { BuyerCheckoutPage } from '../pages/buyer/BuyerCheckoutPage.jsx';
import { BuyerOrdersTrackingPage } from '../pages/buyer/BuyerOrdersTrackingPage.jsx';
import { ROUTE_PATHS } from './routePaths.js';

export const BUYER_ROUTE_DEFINITIONS = [
  {
    path: ROUTE_PATHS.BUYER_HOME,
    element: <Navigate to={ROUTE_PATHS.BUYER_PROFILE} replace />,
  },
  { path: ROUTE_PATHS.BUYER_PROFILE, element: <ProfilePrivacyPage /> },
  { path: ROUTE_PATHS.BUYER_GARAGE, element: <BuyerGaragePage /> },
  { path: ROUTE_PATHS.BUYER_CATALOG, element: <OemCatalogExplorerPage /> },
  { path: ROUTE_PATHS.BUYER_PART_DETAIL, element: <OemPartDetailComparatorPage /> },
  { path: ROUTE_PATHS.BUYER_STUDIO_3D, element: <Buyer3DStudioPage /> },
  { path: ROUTE_PATHS.BUYER_WISHLIST, element: <BuyerWishlistPage /> },
  { path: ROUTE_PATHS.BUYER_REQUESTS, element: <BuyerRequestsQuotesPage /> },
  {
    path: ROUTE_PATHS.BUYER_CHECKOUT,
    element: <BuyerCheckoutPage />,
  },
  { path: ROUTE_PATHS.BUYER_ORDERS, element: <BuyerOrdersTrackingPage /> },
];

export function renderBuyerRoutes() {
  return BUYER_ROUTE_DEFINITIONS.map((routeDef) => (
    <Route
      key={routeDef.path}
      path={routeDef.path}
      element={
        <AuthMiddleware>
          <RoleMiddleware allowedRoles={['comprador']}>
            {routeDef.requiresDeliveryProfile ? (
              <DeliveryProfileMiddleware>{routeDef.element}</DeliveryProfileMiddleware>
            ) : (
              routeDef.element
            )}
          </RoleMiddleware>
        </AuthMiddleware>
      }
    />
  ));
}

export default renderBuyerRoutes;
