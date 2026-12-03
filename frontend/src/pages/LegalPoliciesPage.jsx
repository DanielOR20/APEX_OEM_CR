import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  FileText,
  Scale,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { httpClient, extractApiError } from '../api/httpClient';
import { useAuth } from '../context/AuthContext';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../components/ui/IosUiControls';

export function LegalPoliciesPage() {
  const { isAuthenticated } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [activeTab, setActiveTab] = useState('privacy_policy');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchPolicies = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.get('/privacy/policies');
      const items = Array.isArray(data?.data) ? data.data : [];
      setPolicies(items);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar las políticas legales vigentes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const filteredPolicies =
    activeTab === 'all'
      ? policies
      : policies.filter((policy) => policy.policy_type === activeTab);

  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(
    filteredPolicies,
    page,
    1
  );

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      <div className="ios-card-lg flex flex-1 min-h-0 flex-col gap-3 overflow-hidden p-5">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Scale className="h-3.5 w-3.5" />
              Cumplimiento Legal Costa Rica · Ley N.° 8968
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
              Políticas de Privacidad, Términos y Derechos ARCO
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={(val) => {
                setActiveTab(val);
                setPage(1);
              }}
              tabs={[
                { id: 'privacy_policy', label: 'Privacidad' },
                { id: 'terms_and_conditions', label: 'Términos' },
                { id: 'all', label: `Todos (${policies.length})` },
                { id: 'arco', label: 'Derechos ARCO' },
              ]}
            />
            <button
              type="button"
              onClick={fetchPolicies}
              disabled={loading}
              className="ios-btn-secondary py-1.5 px-3 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Recargar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex shrink-0 items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {activeTab === 'arco' ? (
          <section className="flex flex-1 min-h-0 flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                  PRODHAB · Costa Rica
                </span>
                <h2 className="mt-1 text-lg font-bold text-[#09090B]">
                  Tus Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)
                </h2>
              </div>

              {isAuthenticated ? (
                <Link to="/perfil-privacidad" className="ios-btn-primary px-4 py-2 text-xs">
                  Gestionar consentimientos y baja
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <Link to="/login" className="ios-btn-secondary px-4 py-2 text-xs">
                  Inicia sesión para ejercer derechos ARCO
                </Link>
              )}
            </div>

            <div className="grid flex-1 min-h-0 gap-3 py-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  title: 'Acceso',
                  desc: 'Consulta tu perfil, bitácora de IP y versiones exactas de consentimientos firmados.',
                },
                {
                  title: 'Rectificación',
                  desc: 'Actualiza datos inexactos o desactualizados en tu perfil y talleres afiliados.',
                },
                {
                  title: 'Cancelación / Baja',
                  desc: 'Solicita la anonimización de tu identidad respetando retenciones legales de órdenes activas.',
                },
                {
                  title: 'Oposición',
                  desc: 'Ninguna comunicación promocional o consentimiento se marca automáticamente sin tu firma.',
                },
              ].map((item) => (
                <div key={item.title} className="ios-card flex flex-col justify-between p-4">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[#09090B]">
                    <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
                    {item.title}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#52525B]">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
            {loading ? (
              <div className="ios-card flex-1 animate-pulse p-6" />
            ) : pageItems.length === 0 ? (
              <div className="ios-card flex flex-1 items-center justify-center p-6 text-center text-sm text-[#52525B]">
                No se encontraron políticas activas para el filtro seleccionado.
              </div>
            ) : (
              pageItems.map((policy) => (
                <article
                  key={policy.id}
                  className="ios-card flex flex-1 min-h-0 flex-col gap-3 overflow-hidden p-5"
                >
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-[#09090B]">{policy.title}</h2>
                        <p className="font-mono-tech text-[11px] text-[#52525B]">
                          tipo: {policy.policy_type} · versión {policy.version}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Vigente
                    </span>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto whitespace-pre-line rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-xs leading-relaxed text-[#18181B]">
                    {policy.content}
                  </div>
                </article>
              ))
            )}

            <IosPagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              itemLabel="documentos legales"
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}
