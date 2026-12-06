import { Component } from 'react';
import { AlertTriangle, Home, RefreshCw, ShieldAlert } from 'lucide-react';

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage:
        error?.message && typeof error.message === 'string'
          ? error.message.slice(0, 180)
          : 'Ocurrió un fallo inesperado al renderizar la vista.',
    };
  }

  componentDidCatch(error, errorInfo) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[AppErrorBoundary HTTP 500]', error?.message, errorInfo?.componentStack);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[#F5F5F7] p-6 text-[#18181B]">
          <div className="ios-card-lg w-full max-w-lg border border-[#E5E7EB] bg-[#FFFFFF] p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <ShieldAlert className="h-7 w-7" />
            </div>

            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F3E8FF] px-3 py-1 font-mono-tech text-xs font-bold text-[#6D28D9]">
              <AlertTriangle className="h-3.5 w-3.5" />
              HTTP 500 · Error de Aplicación
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B]">
              Incidencia temporal al cargar esta pantalla
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
              Protegimos tu sesión y tus datos. Puedes recargar la aplicación para continuar con seguridad.
            </p>

            {this.state.errorMessage && (
              <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3.5 py-2.5 text-left font-mono-tech text-[11px] text-[#52525B]">
                Referencia segura: {this.state.errorMessage}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="ios-btn-primary px-5 py-2.5 text-xs"
              >
                <RefreshCw className="h-4 w-4" />
                Recargar Aplicación
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="ios-btn-secondary px-5 py-2.5 text-xs"
              >
                <Home className="h-4 w-4 text-[#6D28D9]" />
                Volver al Inicio
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default AppErrorBoundary;
