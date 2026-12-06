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
  Download,
  Lock,
} from 'lucide-react';
import { API_BASE_URL, httpClient, extractApiError } from '../api/httpClient';
import { useAuth } from '../context/AuthContext';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../components/ui/IosUiControls';

export function LegalPrivacyPage() {
  const { isAuthenticated } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [govDocs, setGovDocs] = useState([]);
  const [activeTab, setActiveTab] = useState('legal_cr');
  const [selectedSlug, setSelectedSlug] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchLegalResources = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [policiesRes, docsRes] = await Promise.allSettled([
        httpClient.get('/privacy/policies'),
        httpClient.get('/governance/documents'),
      ]);

      if (policiesRes.status === 'fulfilled') {
        const items = Array.isArray(policiesRes.value?.data?.data)
          ? policiesRes.value.data.data
          : [];
        setPolicies(items);
      }

      if (docsRes.status === 'fulfilled') {
        const docList = Array.isArray(docsRes.value?.data?.data?.items)
          ? docsRes.value.data.data.items
          : [];
        setGovDocs(docList);
        if (!selectedSlug && docList.length > 0) {
          setSelectedSlug(docList[0].slug);
        }
      } else {
        const apiErr = extractApiError(docsRes.reason);
        setErrorMsg(apiErr.message || 'No fue posible cargar la suite de documentos legales.');
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar las políticas legales vigentes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLegalResources();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const legalCrDocs = govDocs.filter((doc) => doc.category === 'legal');
  const governanceSecDocs = govDocs.filter(
    (doc) => doc.category === 'governance' || doc.category === 'security'
  );

  const activeDocPool =
    activeTab === 'legal_cr'
      ? legalCrDocs
      : activeTab === 'governance_sec'
        ? governanceSecDocs
        : [];

  const activeDoc =
    activeDocPool.find((d) => d.slug === selectedSlug) || activeDocPool[0] || null;

  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(policies, page, 1);

  const handleDownloadDoc = (doc) => {
    if (!doc?.slug) return;
    const downloadUrl = `${API_BASE_URL}/governance/documents/${encodeURIComponent(
      doc.slug
    )}/download`;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', doc.filename || `${doc.slug}.md`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <div className="ios-card-lg flex flex-1 min-h-0 flex-col gap-3 overflow-hidden p-5">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Scale className="h-3.5 w-3.5" />
              Cumplimiento Legal Costa Rica · Leyes N.° 8968, 8454 y 7472
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
              Privacidad, Términos, Gobernanza y Seguridad OWASP
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={(val) => {
                setActiveTab(val);
                setPage(1);
                if (val === 'legal_cr' && legalCrDocs[0]) {
                  setSelectedSlug(legalCrDocs[0].slug);
                } else if (val === 'governance_sec' && governanceSecDocs[0]) {
                  setSelectedSlug(governanceSecDocs[0].slug);
                }
              }}
              tabs={[
                { id: 'legal_cr', label: `Leyes CR (${legalCrDocs.length})` },
                { id: 'governance_sec', label: `Gobernanza & OWASP (${governanceSecDocs.length})` },
                { id: 'policies_db', label: `Políticas Activas (${policies.length})` },
                { id: 'arco', label: 'Derechos ARCO' },
              ]}
            />
            <button
              type="button"
              onClick={fetchLegalResources}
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

        {(activeTab === 'legal_cr' || activeTab === 'governance_sec') && (
          <div className="grid flex-1 min-h-0 gap-3.5 lg:grid-cols-12 overflow-hidden">
            <aside className="lg:col-span-4 flex h-full min-h-0 flex-col gap-2 apple-scroll pb-6 pr-1">
              {loading ? (
                <div className="ios-card h-36 animate-pulse p-4" />
              ) : activeDocPool.length === 0 ? (
                <div className="ios-card p-4 text-xs text-[#52525B]">
                  No hay documentos disponibles en esta categoría.
                </div>
              ) : (
                activeDocPool.map((doc) => {
                  const selected = activeDoc?.slug === doc.slug;
                  return (
                    <button
                      key={doc.slug}
                      type="button"
                      onClick={() => setSelectedSlug(doc.slug)}
                      className={`ios-card w-full p-3.5 text-left transition ${
                        selected
                          ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                          : 'hover:border-[#6D28D9]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="ios-pill bg-[#F3E8FF] text-[10px] text-[#6D28D9]">
                          {doc.category === 'security' ? (
                            <Lock className="h-3 w-3" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          {doc.law_badge}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-xs font-bold leading-snug text-[#09090B]">
                        {doc.title}
                      </h2>
                      <p className="mt-1 truncate font-mono-tech text-[10px] text-[#52525B]">
                        {doc.filename}
                      </p>
                    </button>
                  );
                })
              )}
            </aside>

            <article className="ios-card lg:col-span-8 flex h-full min-h-0 flex-col gap-3 overflow-hidden p-5">
              {activeDoc ? (
                <>
                  <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
                    <div>
                      <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                        {activeDoc.law_badge} · {activeDoc.relative_path}
                      </span>
                      <h2 className="mt-0.5 text-lg font-bold text-[#09090B]">
                        {activeDoc.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDownloadDoc(activeDoc)}
                      className="ios-btn-primary shrink-0 px-3.5 py-2 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar (.md)
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 whitespace-pre-wrap rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4 text-xs leading-relaxed text-[#18181B] apple-scroll pb-6 pr-2 font-sans">
                    {activeDoc.content}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center text-xs text-[#52525B]">
                  Selecciona un documento legal o de gobernanza para consultar su texto íntegro.
                </div>
              )}
            </article>
          </div>
        )}

        {activeTab === 'arco' && (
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

            <div className="grid flex-1 min-h-0 gap-3 py-4 sm:grid-cols-2 lg:grid-cols-4 items-start content-start apple-scroll pb-6 pr-1">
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
        )}

        {activeTab === 'policies_db' && (
          <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
            {loading ? (
              <div className="ios-card flex-1 animate-pulse p-6" />
            ) : pageItems.length === 0 ? (
              <div className="ios-card flex flex-1 items-center justify-center p-6 text-center text-sm text-[#52525B]">
                No se encontraron políticas activas en base de datos.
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

                  <div className="flex-1 min-h-0 whitespace-pre-line rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-xs leading-relaxed text-[#18181B] apple-scroll pb-6 pr-1">
                    {policy.content}
                  </div>
                </article>
              ))
            )}

            <IosPagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              itemLabel="políticas vigentes"
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default LegalPrivacyPage;
