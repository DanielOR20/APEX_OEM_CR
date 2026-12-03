import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  Users,
  Store,
  Package,
  Truck,
  ShieldAlert,
  Trash2,
  Cpu,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import { IosSegmentedTabs } from '../../components/ui/IosUiControls';

const GOVERNANCE_AGENTS = [
  {
    number: 12,
    title: 'Auditoría de Cumplimiento Ley 8968',
    desc: 'Audita políticas activas, consentimientos y solicitudes ARCO retenidas o pendientes.',
  },
  {
    number: 13,
    title: 'Moderación Pre-Publicación',
    desc: 'Evalúa ofertas pendientes por código OEM, evidencia y desviación de precio.',
  },
  {
    number: 14,
    title: 'Detector de Anomalías (>40%)',
    desc: 'Detecta sobreprecios o subvaloraciones anómalas frente al valor de referencia de fábrica.',
  },
  {
    number: 16,
    title: 'Monitor Predictivo Logístico',
    desc: 'Identifica órdenes en tránsito sin actualización de hitos > 48 horas.',
  },
];

export function AdminDashboardPage() {
  const [overview, setOverview] = useState(null);
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Estado ejecuciones de agentes autónomos { [agentNum]: { loading, result, error } }
  const [agentRuns, setAgentRuns] = useState({});
  const [activeTab, setActiveTab] = useState('resumen');

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [overviewRes, deletionsRes] = await Promise.allSettled([
        httpClient.get('/admin/overview'),
        httpClient.get('/privacy/deletion-requests'),
      ]);

      if (overviewRes.status === 'fulfilled') {
        setOverview(overviewRes.value.data?.data || null);
      } else {
        throw overviewRes.reason;
      }

      if (deletionsRes.status === 'fulfilled') {
        const list = deletionsRes.value.data?.data;
        setDeletionRequests(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar métricas ejecutivas de administración.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunGovAgent = async (agentNumber) => {
    setAgentRuns((prev) => ({
      ...prev,
      [agentNumber]: { loading: true, error: '', result: null },
    }));
    try {
      const { data } = await httpClient.post(`/ai/agents/${agentNumber}/execute`, {});
      setAgentRuns((prev) => ({
        ...prev,
        [agentNumber]: { loading: false, error: '', result: data?.data || null },
      }));
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgentRuns((prev) => ({
        ...prev,
        [agentNumber]: {
          loading: false,
          error: apiErr.message || 'No se pudo completar el análisis operativo.',
          result: null,
        },
      }));
    }
  };

  const usersByRole = overview?.users_by_role || {};
  const totalUsers =
    Number(usersByRole.comprador || 0) +
    Number(usersByRole.colaborador || 0) +
    Number(usersByRole.admin || 0) +
    Number(usersByRole.auditor || 0);

  const pendingDeletions = deletionRequests.filter(
    (d) => d.status === 'pendiente' || d.status === 'retenido_legal'
  ).length;

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Cabecera Ejecutiva Compacta + Segmented Control */}
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Shield className="h-3.5 w-3.5" />
              Gobernanza Administrador General
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Centro de Control y Moderación APEX OEM CR
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'resumen', label: 'Resumen y KPIs' },
                { id: 'agentes', label: 'Automatización (4)' },
              ]}
            />
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {activeTab === 'resumen' && (
        <div className="flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-y-auto pr-0.5">
          <section className="ios-card-lg p-4 sm:p-5">
            {/* 6 KPIs Ejecutivos */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Link to="/admin/usuarios" className="ios-card p-3.5 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Usuarios Registrados</span>
                  <Users className="h-4 w-4 text-[#6D28D9]" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading ? '—' : totalUsers}
                </div>
                <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
                  Comp: {usersByRole.comprador ?? 0} · Talleres: {usersByRole.colaborador ?? 0} · Admin/Aud:{' '}
                  {(usersByRole.admin ?? 0) + (usersByRole.auditor ?? 0)}
                </p>
              </Link>

              <Link to="/admin/moderacion" className="ios-card p-3.5 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Talleres (Aprob. / Pend.)</span>
                  <Store className="h-4 w-4 text-[#6D28D9]" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading
                    ? '—'
                    : `${overview?.workshops?.aprobados ?? 0} / ${overview?.workshops?.pendientes ?? 0}`}
                </div>
                <p className="mt-0.5 text-xs text-[#6D28D9] font-medium">
                  Revisar cola de talleres →
                </p>
              </Link>

              <Link to="/admin/moderacion" className="ios-card p-3.5 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">
                    Inventario (Prod. / Moderar)
                  </span>
                  <Package className="h-4 w-4 text-[#6D28D9]" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading
                ? '—'
                : `${overview?.inventory?.aprobado_produccion ?? 0} / ${
                    overview?.inventory?.pendiente_moderacion ?? 0
                  }`}
            </div>
            <p className="mt-1 text-xs text-[#6D28D9] font-medium">
              Moderar publicaciones OEM →
            </p>
          </Link>

          <Link to="/admin/operaciones" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Órdenes (Total / Tránsito)</span>
              <Truck className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <div className="mt-2 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading
                ? '—'
                : `${overview?.orders?.total ?? 0} / ${overview?.orders?.activas_en_transito ?? 0}`}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">Supervisión logística global →</p>
          </Link>

          <Link to="/admin/operaciones" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Reclamos Garantía Abiertos</span>
              <ShieldAlert className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : overview?.warranty_claims_abiertos ?? 0}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">Atender casos de garantía →</p>
          </Link>

          <Link to="/admin/usuarios" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Solicitudes Baja Ley 8968</span>
              <Trash2 className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <div className="mt-2 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : deletionRequests.length}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">
              Retenidas / pendientes: <strong className="font-mono-tech">{pendingDeletions}</strong>
            </p>
          </Link>
        </div>
      </section>

      {/* Accesos Rápidos de Gestión */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          {
            to: '/admin/moderacion',
            title: 'Cola de Moderación',
            desc: 'Aprobar talleres (Hacienda CR) y publicaciones OEM pre-producción.',
          },
          {
            to: '/admin/modelos-3d',
            title: 'Modelos 3D Interactivos',
            desc: 'Subir y vincular archivos de modelos 3D con el catálogo OEM.',
          },
          {
            to: '/admin/usuarios',
            title: 'Usuarios y Políticas',
            desc: 'Control de accesos, publicación de políticas legales y bajas Ley 8968.',
          },
          {
            to: '/admin/operaciones',
            title: 'Órdenes y Garantías',
            desc: 'Tracking global y resolución de reclamos postventa.',
          },
          {
            to: '/ia',
            title: 'Centro de Automatización IA',
            desc: 'Ejecución operativa y bitácora auditable de análisis.',
          },
        ].map((card) => (
          <Link
            key={card.to}
            to={card.to}
            className="ios-card flex flex-col justify-between p-5 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
          >
            <div>
              <h2 className="text-sm font-bold text-[#09090B]">{card.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B]">{card.desc}</p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
              Abrir módulo <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        ))}
      </section>
        </div>
      )}

      {/* Ejecución en Vivo de Agentes Autónomos de Gobierno (12, 13, 14, 16) */}
      {activeTab === 'agentes' && (
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
            <div>
              <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Automatización Auditada
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[#09090B]">
                Módulos de Gobernanza en Vivo
              </h2>
            </div>
            <Link to="/ia" className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
              Ir al Centro de Automatización →
            </Link>
          </div>

          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
            {GOVERNANCE_AGENTS.map((ag) => {
              const run = agentRuns[ag.number] || {};
              return (
                <div
                  key={ag.number}
                  className="ios-card flex flex-col justify-between p-4 space-y-2 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#09090B]">{ag.title}</h3>
                      <p className="mt-0.5 text-xs text-[#52525B]">{ag.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRunGovAgent(ag.number)}
                      disabled={run.loading}
                      className="ios-btn-primary shrink-0 px-3 py-1.5 text-xs"
                    >
                      {run.loading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cpu className="h-3.5 w-3.5" />
                      )}
                      Ejecutar
                    </button>
                  </div>

                  {run.error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                      {run.error}
                    </div>
                  )}

                  {run.result && (
                    <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#6D28D9]">
                        <span className="font-bold">OK · {run.result.engine}</span>
                        <span>{run.result.latency_ms}ms</span>
                      </div>
                      <p className="leading-snug text-[#18181B]">{run.result.summary}</p>
                      {Array.isArray(run.result.sources_cited) && run.result.sources_cited.length > 0 && (
                        <div className="flex items-center gap-1 text-[10px] text-[#52525B]">
                          <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                          <span>Fuentes: {run.result.sources_cited.join(' · ')}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default AdminDashboardPage;
