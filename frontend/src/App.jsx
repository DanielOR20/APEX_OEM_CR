import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, getDashboardPathForRole } from './context/AuthContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterBuyerPage } from './pages/RegisterBuyerPage';
import { RegisterWorkshopPage } from './pages/RegisterWorkshopPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LegalPoliciesPage } from './pages/LegalPoliciesPage';
import { ProfilePrivacyPage } from './pages/ProfilePrivacyPage';
import { BuyerDashboardPage } from './pages/buyer/BuyerDashboardPage';
import { BuyerGaragePage } from './pages/buyer/BuyerGaragePage';
import { OemCatalogExplorerPage } from './pages/buyer/OemCatalogExplorerPage';
import { OemPartDetailComparatorPage } from './pages/buyer/OemPartDetailComparatorPage';
import { Buyer3DStudioPage } from './pages/buyer/Buyer3DStudioPage';
import { BuyerWishlistPage } from './pages/buyer/BuyerWishlistPage';
import { BuyerRequestsQuotesPage } from './pages/buyer/BuyerRequestsQuotesPage';
import { BuyerCheckoutPage } from './pages/buyer/BuyerCheckoutPage';
import { BuyerOrdersTrackingPage } from './pages/buyer/BuyerOrdersTrackingPage';
import { WorkshopDashboardPage } from './pages/workshop/WorkshopDashboardPage';
import { WorkshopInventoryPage } from './pages/workshop/WorkshopInventoryPage';
import { WorkshopRequestsQuotesPage } from './pages/workshop/WorkshopRequestsQuotesPage';
import { WorkshopOrdersFulfillmentPage } from './pages/workshop/WorkshopOrdersFulfillmentPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminModerationPage } from './pages/admin/AdminModerationPage';
import { AdminUsersGovernancePage } from './pages/admin/AdminUsersGovernancePage';
import { AdminOperationsPage } from './pages/admin/AdminOperationsPage';
import { Admin3DModelsPage } from './pages/admin/Admin3DModelsPage';
import { AiAgentsCenterPage } from './pages/ai/AiAgentsCenterPage';
import { AuditorDashboardPage } from './pages/auditor/AuditorDashboardPage';

function NotFoundPage() {
  const { isAuthenticated, user } = useAuth();
  const homePath = isAuthenticated ? getDashboardPathForRole(user?.role) : '/';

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

export function App() {
  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F5F5F7]">
      <BrowserRouter>
        <AuthProvider>
          <Layout>
            <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/registro" element={<RegisterBuyerPage />} />
            <Route path="/registro-comprador" element={<RegisterBuyerPage />} />
            <Route path="/registro-taller" element={<RegisterWorkshopPage />} />
            <Route path="/recuperar" element={<ForgotPasswordPage />} />
            <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />
            <Route path="/legal" element={<LegalPoliciesPage />} />
            <Route path="/politicas" element={<LegalPoliciesPage />} />

            {/* Authenticated privacy & ARCO portal */}
            <Route
              path="/perfil-privacidad"
              element={
                <ProtectedRoute>
                  <ProfilePrivacyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/privacidad"
              element={
                <ProtectedRoute>
                  <ProfilePrivacyPage />
                </ProtectedRoute>
              }
            />

            {/* Role-isolated protected dashboards */}
            <Route
              path="/comprador"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <BuyerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/garaje"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <BuyerGaragePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/catalogo"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <OemCatalogExplorerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/piezas/:id"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <OemPartDetailComparatorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/visor-3d"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <Buyer3DStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/wishlist"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <BuyerWishlistPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/solicitudes"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <BuyerRequestsQuotesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/checkout"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <BuyerCheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/comprador/ordenes"
              element={
                <ProtectedRoute allowedRoles={['comprador']}>
                  <BuyerOrdersTrackingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/taller"
              element={
                <ProtectedRoute allowedRoles={['colaborador']}>
                  <WorkshopDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/taller/inventario"
              element={
                <ProtectedRoute allowedRoles={['colaborador']}>
                  <WorkshopInventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/taller/cotizaciones"
              element={
                <ProtectedRoute allowedRoles={['colaborador']}>
                  <WorkshopRequestsQuotesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/taller/pedidos"
              element={
                <ProtectedRoute allowedRoles={['colaborador']}>
                  <WorkshopOrdersFulfillmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/moderacion"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminModerationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/usuarios"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminUsersGovernancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/operaciones"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminOperationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/modelos-3d"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <Admin3DModelsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ia"
              element={
                <ProtectedRoute allowedRoles={['admin', 'auditor']}>
                  <AiAgentsCenterPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auditor"
              element={
                <ProtectedRoute allowedRoles={['auditor', 'admin']}>
                  <AuditorDashboardPage />
                </ProtectedRoute>
              }
            />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Layout>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
