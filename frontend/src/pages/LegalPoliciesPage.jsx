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

export function LegalPoliciesPage() {
  const { isAuthenticated } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [selectedType, setSelectedType] = useState('all');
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
    selectedType === 'all'
      ? policies
      : policies.filter((policy) => policy.policy_type === selectedType);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="ios-card-lg p-7 sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Scale className="h-3.5 w-3.5" />
              Cumplimiento Legal Costa Rica · Ley N.° 8968
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Políticas de Privacidad, Consentimiento y Términos de Uso
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[#52525B]">
              Consulta las versiones vigentes de nuestros documentos normativos y conoce tus derechos ARCO sobre el tratamiento de datos personales.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchPolicies}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Recargar
          </button>
        </div>

        {/* Segmented Control Filter */}
        <div className="mt-6 inline-flex flex-wrap gap-1.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-1.5">
          {[
            { id: 'all', label: 'Todos los documentos' },
            { id: 'privacy_policy', label: 'Política de Privacidad' },
            { id: 'terms_and_conditions', label: 'Términos y Condiciones' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedType(tab.id)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                selectedType === tab.id
                  ? 'bg-[#FFFFFF] text-[#09090B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#09090B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Error cargando documentos</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Policies list */}
        <div className="mt-6 space-y-5">
          {loading ? (
            [1, 2].map((skeleton) => (
              <div key={skeleton} className="ios-card h-40 animate-pulse p-6">
                <div className="h-4 w-40 rounded bg-[#F5F5F7]" />
                <div className="mt-4 h-4 w-full rounded bg-[#F5F5F7]" />
                <div className="mt-2 h-4 w-5/6 rounded bg-[#F5F5F7]" />
              </div>
            ))
          ) : filteredPolicies.length === 0 ? (
            <div className="ios-card p-8 text-center text-sm text-[#52525B]">
              No se encontraron políticas activas para el filtro seleccionado.
            </div>
          ) : (
            filteredPolicies.map((policy) => (
              <article key={policy.id} className="ios-card p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#09090B]">{policy.title}</h2>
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

                <div className="mt-4 whitespace-pre-line rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-sm leading-relaxed text-[#18181B]">
                  {policy.content}
                </div>
              </article>
            ))
          )}
        </div>

        {/* Derechos ARCO summary */}
        <section className="mt-8 rounded-3xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                PRODHAB · Costa Rica
              </span>
              <h3 className="mt-1 text-lg font-bold text-[#09090B]">
                Tus Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)
              </h3>
            </div>

            {isAuthenticated ? (
              <Link to="/perfil-privacidad" className="ios-btn-primary px-4 py-2.5 text-xs">
                Gestionar mis consentimientos y baja
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link to="/login" className="ios-btn-secondary px-4 py-2.5 text-xs">
                Inicia sesión para ejercer derechos ARCO
              </Link>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              <div key={item.title} className="ios-card p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                  {item.title}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
