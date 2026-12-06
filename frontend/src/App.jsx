import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.jsx';
import { Layout } from './components/Layout.jsx';
import { AppRoutes } from './routes/AppRoutes.jsx';

export function App() {
  return (
    <AppErrorBoundary>
      <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F5F5F7]">
        <BrowserRouter>
          <AuthProvider>
            <Layout>
              <AppRoutes />
            </Layout>
          </AuthProvider>
        </BrowserRouter>
      </div>
    </AppErrorBoundary>
  );
}

export default App;
