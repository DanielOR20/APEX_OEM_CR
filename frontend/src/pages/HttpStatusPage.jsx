import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Home,
  Lock,
  LogIn,
  RefreshCw,
  ServerCrash,
  Compass,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getDashboardRouteByRole } from '../models/userModel.js';

const HTTP_STATUS_VIEW_MAP = {
  301: {
    category: '3xx',
    title: 'Recurso Movido Permanentemente',
    detail: 'Esta sección cambió de dirección permanentemente hacia una ruta canónica actualizada.',
    suggestion: 'Continúa hacia el nuevo enlace oficial.',
    targetPath: '/comprador/catalogo',
  },
  302: {
    category: '3xx',
    title: 'Redirección Temporal Encontrada',
    detail: 'La ruta solicitada apunta temporalmente a un nuevo destino dentro de APEX OEM CR.',
    suggestion: 'Accede directamente al destino canónico.',
    targetPath: '/comprador/catalogo',
  },
  307: {
    category: '3xx',
    title: 'Redirección Temporal Estricta',
    detail: 'Esta operación conserva su método original en la ruta temporal asignada.',
    suggestion: 'Continúa hacia la ruta sugerida.',
    targetPath: '/comprador/catalogo',
  },
  308: {
    category: '3xx',
    title: 'Redirección Permanente Conservando Método',
    detail: 'El endpoint fue reubicado permanentemente hacia su versión vigente.',
    suggestion: 'Utiliza el enlace actualizado de la plataforma.',
    targetPath: '/comprador/checkout',
  },
  400: {
    category: '4xx',
    title: 'Solicitud Inválida',
    detail: 'Faltan parámetros requeridos o el formato enviado no es válido.',
    suggestion: 'Revisa los datos ingresados y vuelve a intentarlo.',
  },
  401: {
    category: '4xx',
    title: 'Sesión Requerida o Expirada',
    detail: 'Debes iniciar sesión con una cuenta verificada para acceder a este recurso.',
    suggestion: 'Inicia sesión para renovar tu token de seguridad.',
  },
  403: {
    category: '4xx',
    title: 'Acceso Denegado (RBAC)',
    detail: 'Tu rol actual no cuenta con permisos suficientes para esta sección.',
    suggestion: 'Regresa a tu panel autorizado o cambia de cuenta.',
  },
  404: {
    category: '4xx',
    title: 'Página o Recurso No Encontrado',
    detail: 'La dirección solicitada no existe, fue movida o el repuesto ya no está disponible.',
    suggestion: 'Vuelve al inicio o explora el catálogo especializado MX/Enduro.',
  },
  409: {
    category: '4xx',
    title: 'Conflicto de Estado o Disponibilidad',
    detail: 'El recurso ya existe, el stock cambió o la operación ya fue procesada.',
    suggestion: 'Actualiza los datos y verifica la disponibilidad actual.',
  },
  422: {
    category: '4xx',
    title: 'Validación Técnica de Negocio',
    detail: 'La solicitud cumple formato JSON, pero infringe una regla de validación o dominio.',
    suggestion: 'Corrige los campos indicados antes de reenviar.',
  },
  429: {
    category: '4xx',
    title: 'Límite Temporal de Solicitudes',
    detail: 'Realizaste múltiples solicitudes en pocos segundos y se activó la protección anti-abuso.',
    suggestion: 'Espera un momento antes de reintentar.',
  },
  500: {
    category: '5xx',
    title: 'Error Interno del Servidor',
    detail: 'Nuestro servidor encontró una incidencia inesperada al procesar tu solicitud.',
    suggestion: 'Reintenta la operación en unos instantes.',
  },
  502: {
    category: '5xx',
    title: 'Pasarela o Servicio Externo Caído',
    detail: 'Un servicio externo (BCCR, NHTSA, PayPal o catálogo federado) no respondió correctamente.',
    suggestion: 'Vuelve a intentar o consulta el catálogo local MySQL.',
  },
  503: {
    category: '5xx',
    title: 'Servicio Temporalmente No Disponible',
    detail: 'La plataforma se encuentra en mantenimiento breve o sincronización de datos.',
    suggestion: 'Espera unos segundos y recarga la vista.',
  },
  504: {
    category: '5xx',
    title: 'Tiempo de Espera Excedido (Gateway Timeout)',
    detail: 'La consulta federada o servicio externo excedió el tiempo límite de 6 segundos.',
    suggestion: 'Reintenta nuevamente.',
  },
};

export function HttpStatusPage({ defaultCode = 404 }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  const numericCode = Number.parseInt(String(code || defaultCode), 10);
  const resolvedCode = HTTP_STATUS_VIEW_MAP[numericCode] ? numericCode : 404;
  const meta = HTTP_STATUS_VIEW_MAP[resolvedCode];
  const homePath = isAuthenticated ? getDashboardRouteByRole(user?.role) : '/';

  const badgeTone =
    meta.category === '5xx'
      ? 'bg-red-50 text-red-700 border border-red-200'
      : meta.category === '3xx'
        ? 'bg-blue-50 text-blue-700 border border-blue-200'
        : 'bg-[#F3E8FF] text-[#6D28D9] border border-[#6D28D9]/25';

  const IconComponent =
    meta.category === '5xx'
      ? ServerCrash
      : meta.category === '3xx'
        ? Compass
        : resolvedCode === 401 || resolvedCode === 403
          ? Lock
          : AlertCircle;

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex-1 min-h-0 apple-scroll py-2 pr-1">
        <div className="mx-auto flex min-h-full w-full max-w-2xl items-center justify-center p-2">
          <div className="ios-card-lg w-full border border-[#E5E7EB] bg-[#FFFFFF] p-7 sm:p-9 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#6D28D9]">
          <IconComponent className="h-7 w-7" />
        </div>

        <div className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono-tech text-xs font-bold ${badgeTone}`}>
          HTTP {resolvedCode} · Categoría {meta.category.toUpperCase()}
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B]">
          {meta.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#52525B]">{meta.detail}</p>

        <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-4 py-2.5 text-xs text-[#18181B]">
          <strong>Sugerencia:</strong> {meta.suggestion}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {meta.targetPath && (
            <Link to={meta.targetPath} className="ios-btn-primary px-5 py-2.5 text-xs">
              Ir al Destino
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {(resolvedCode === 401 || resolvedCode === 403) && (
            <Link to="/login" className="ios-btn-primary px-5 py-2.5 text-xs">
              <LogIn className="h-3.5 w-3.5" />
              Iniciar Sesión
            </Link>
          )}

          {meta.category === '5xx' && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ios-btn-primary px-5 py-2.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reintentar
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="ios-btn-secondary px-4 py-2.5 text-xs"
          >
            Regresar
          </button>

          <Link to={homePath} className="ios-btn-secondary px-5 py-2.5 text-xs">
            <Home className="h-3.5 w-3.5 text-[#6D28D9]" />
            Volver al Inicio
          </Link>
        </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HttpStatusPage;
