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
import { workshopAndAdminController } from '../../controllers/workshopAndAdminController';
import { IosSegmentedTabs } from '../../components/ui/IosUiControls';
import {
  ApexBarChartCard,
  ApexDonutChartCard,
  ApexTrendLineChartCard,
} from '../../components/ui/ApexCharts';
import { AdminCrmTab } from './AdminCrmTab';

const GOVERNANCE_CHECKS = [
  {
    number: 12,
    title: 'Auditoría de Cumplimiento Ley 8968',
    desc: 'Revisa políticas activas, consentimientos y solicitudes ARCO pendientes o retenidas.',
  },
  {
    number: 13,
    title: 'Revisión de Ofertas OEM',
    desc: 'Evalúa ofertas pendientes por código OEM, factura de respaldo y desviación de tarifa.',
  },
  {
    number: 14,
    title: 'Control de Tarifas Atípicas (>40%)',
    desc: 'Detecta precios inusualmente altos o bajos frente al valor de referencia de fábrica.',
  },
  {
    number: 16,
    title: 'Monitor Logístico de Entregas',
    desc: 'Identifica órdenes en tránsito sin actualización de seguimiento reciente.',
  },
];

export function AdminDashboardPage() {
  const [overview, setOverview] = useState(null);
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [checkRuns, setCheckRuns] = useState({});
  const [activeTab, setActiveTab] = useState('resumen');

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ov, dels] = await Promise.all([
        workshopAndAdminController.service.getAdminOverview(),
        workshopAndAdminController.service.listDeletionRequests().catch(() => []),
      ]);
      setOverview(ov);
      setDeletionRequests(Array.isArray(dels) ? dels : []);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar métricas ejecutivas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunCheck = async (checkNumber) => {
    setCheckRuns((prev) => ({
      ...prev,
      [checkNumber]: { loading: true, error: '', result: null },
    }));
    try {
      const result = await workshopAndAdminController.service.executeGovernanceCheck(checkNumber);
      setCheckRuns((prev) => ({
        ...prev,
        [checkNumber]: { loading: false, error: '', result },
      }));
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setCheckRuns((prev) => ({
        ...prev,
        [checkNumber]: {
          loading: false,
          error: apiErr.message || 'No se pudo completar la verificación.',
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
  const adminCharts = overview?.charts || {};

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Shield className="h-3.5 w-3.5" />
              Panel Administrador General
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Control Operativo, Moderación y Gobernanza
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'resumen', label: 'Resumen Ejecutivo' },
                { id: 'crm', label: 'CRM & Postventa' },
                { id: 'controles', label: 'Controles Automáticos (4)' },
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
        <div className="flex flex-1 min-h-0 flex-col gap-3 apple-scroll pb-6 pr-1">
          <section className="ios-card-lg p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Link to="/admin/usuarios" className="ios-card p-4 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Usuarios Activos</span>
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

              <Link to="/admin/moderacion" className="ios-card p-4 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Talleres (Aprob. / Pend.)</span>
                  <Store className="h-4 w-4 text-[#6D28D9]" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading
                    ? '—'
                    : `${overview?.workshops?.aprobados ?? 0} / ${overview?.workshops?.pendientes ?? 0}`}
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#6D28D9]">
                  Revisar solicitudes de talleres →
                </p>
              </Link>

              <Link to="/admin/moderacion" className="ios-card p-4 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">
                    Ofertas OEM (Activas / Pend.)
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
                <p className="mt-0.5 text-xs font-medium text-[#6D28D9]">
                  Moderar publicaciones OEM →
                </p>
              </Link>

              <Link to="/admin/operaciones" className="ios-card p-4 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Órdenes (Total / Ruta)</span>
                  <Truck className="h-4 w-4 text-[#6D28D9]" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading
                    ? '—'
                    : `${overview?.orders?.total ?? 0} / ${overview?.orders?.activas_en_transito ?? 0}`}
                </div>
                <p className="mt-0.5 text-xs text-[#52525B]">Convenios y supervisión global →</p>
              </Link>

              <Link to="/admin/operaciones" className="ios-card p-4 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Reclamos de Garantía</span>
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading ? '—' : overview?.warranty_claims_abiertos ?? 0}
                </div>
                <p className="mt-0.5 text-xs text-[#52525B]">Atender casos abiertos →</p>
              </Link>

              <Link to="/admin/usuarios" className="ios-card p-4 hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Bajas Ley N.° 8968</span>
                  <Trash2 className="h-4 w-4 text-[#6D28D9]" />
                </div>
                <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
                  {loading ? '—' : deletionRequests.length}
                </div>
                <p className="mt-0.5 text-xs text-[#52525B]">
                  Pendientes / retenidas: <strong className="font-mono-tech">{pendingDeletions}</strong>
                </p>
              </Link>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="text-sm font-bold text-[#09090B]">
                Analítica Ejecutiva en Tiempo Real (MySQL · Sequelize)
              </h2>
              <span className="font-mono-tech text-[11px] text-[#52525B]">
                Consultas IA auditadas: {loading ? '—' : overview?.ai_executions_total ?? 0}
              </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <ApexTrendLineChartCard
                title="Tendencia de Órdenes"
                subtitle="Volumen diario y monto USD en últimos días activos"
                badge="Últimos 14 días activos"
                data={adminCharts.recentOrdersTrend}
                labelKey="label"
                valueKey="count"
                valueLabel="Órdenes"
                secondaryKey="total_usd"
                secondaryLabel="Total"
                secondaryFormat="usd"
                loading={loading}
                emptyMessage="Sin órdenes recientes registradas en MySQL todavía."
              />

              <ApexDonutChartCard
                title="Órdenes por Estado"
                subtitle="Distribución operativa y logística en tiempo real"
                badge={`${overview?.orders?.total ?? 0} totales`}
                data={adminCharts.ordersByStatus}
                labelKey="label"
                valueKey="count"
                centerLabel="Órdenes"
                loading={loading}
                emptyMessage="Aún no hay órdenes registradas en la plataforma."
              />

              <ApexBarChartCard
                title="Catálogo OEM por Sistema"
                subtitle="Top 8 sistemas mecánicos con mayor cobertura OEM"
                badge="Top 8"
                data={adminCharts.partsBySystem}
                labelKey="label"
                valueKey="count"
                valueLabel="Repuestos OEM"
                orientation="horizontal"
                loading={loading}
                emptyMessage="Sin repuestos OEM catalogados en MySQL todavía."
              />

              <ApexDonutChartCard
                title="Usuarios por Rol"
                subtitle="Composición real de cuentas activas y registradas"
                badge={`${totalUsers} cuentas`}
                data={adminCharts.usersByRole}
                labelKey="label"
                valueKey="count"
                centerLabel="Usuarios"
                loading={loading}
                emptyMessage="Sin usuarios registrados en MySQL."
              />
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                to: '/admin/moderacion',
                title: 'Cola de Moderación',
                desc: 'Validar talleres (Hacienda CR) y ofertas OEM con control de precios.',
              },
              {
                to: '/admin/modelos-3d',
                title: 'Modelos 3D Interactivos',
                desc: 'Gestionar modelos 3D vinculados con despiece y partes OEM.',
              },
              {
                to: '/admin/usuarios',
                title: 'Usuarios y Confianza',
                desc: 'Roles, Cliente de Confianza, historial y políticas Ley 8968.',
              },
              {
                to: '/admin/operaciones',
                title: 'Convenios y Despacho',
                desc: 'Aprobar convenios, liquidar cupones 4=1 y supervisar órdenes.',
              },
              {
                to: '/auditor',
                title: 'Auditoría Inmutable',
                desc: 'Bitácora, pagos, anomalías de horómetro y exportación CSV.',
              },
            ].map((card) => (
              <Link
                key={card.to}
                to={card.to}
                className="ios-card flex flex-col justify-between p-4 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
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

      {activeTab === 'crm' && <AdminCrmTab />}

      {activeTab === 'controles' && (
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
            <div>
              <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Verificaciones Operativas Auditadas
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[#09090B]">
                Controles de Cumplimiento y Riesgo en Vivo
              </h2>
            </div>
            <Link to="/auditor" className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
              Ver Portal del Auditor →
            </Link>
          </div>

          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
            {GOVERNANCE_CHECKS.map((chk) => {
              const run = checkRuns[chk.number] || {};
              return (
                <div
                  key={chk.number}
                  className="ios-card flex flex-col justify-between p-4 space-y-2.5 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#09090B]">{chk.title}</h3>
                      <p className="mt-0.5 text-xs text-[#52525B]">{chk.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRunCheck(chk.number)}
                      disabled={run.loading}
                      className="ios-btn-primary shrink-0 px-3 py-1.5 text-xs"
                    >
                      {run.loading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cpu className="h-3.5 w-3.5" />
                      )}
                      Verificar
                    </button>
                  </div>

                  {run.error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                      {run.error}
                    </div>
                  )}

                  {run.result && (
                    <div className="max-h-36 overflow-y-auto apple-scroll rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#6D28D9]">
                        <span className="font-bold">Completado</span>
                        <span>{run.result.latency_ms}ms</span>
                      </div>
                      <p className="leading-snug text-[#18181B]">{run.result.summary}</p>
                      {Array.isArray(run.result.sources_cited) && run.result.sources_cited.length > 0 && (
                        <div className="flex items-center gap-1 text-[10px] text-[#52525B]">
                          <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                          <span>Respaldos: {run.result.sources_cited.join(' · ')}</span>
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
