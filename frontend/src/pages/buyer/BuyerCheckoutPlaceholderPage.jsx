import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Layers, ShieldCheck } from 'lucide-react';

function readDraft(state) {
  if (state?.part) return state;
  try {
    const raw = sessionStorage.getItem('apex_checkout_draft');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function BuyerCheckoutPlaceholderPage() {
  const location = useLocation();
  const draft = readDraft(location.state);

  const modalityData =
    draft?.selectedModality === 'logistica_integral'
      ? draft?.pricingBreakdown?.modality_b
      : draft?.pricingBreakdown?.modality_a;

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex-1 min-h-0 apple-scroll py-4 pr-1">
        <div className="mx-auto max-w-3xl">
          <div className="ios-card-lg p-7 sm:p-10 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to={draft?.part?.id ? `/comprador/piezas/${draft.part.id}` : '/comprador/catalogo'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Comparador
          </Link>
          <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">Resumen de Compra</span>
        </div>

        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#09090B]">
              Oferta OEM Preseleccionada para Checkout
            </h1>
            <p className="mt-1 text-sm text-[#52525B]">
              Tu selección quedó lista con el desglose BCCR y aduanero para continuar con la confirmación de tu pedido y seguimiento.
            </p>
          </div>
        </div>

        {draft ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#09090B] text-sm">{draft.part?.name}</span>
              <span className="font-mono-tech font-bold text-[#6D28D9]">
                {draft.part?.oem_code}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 pt-2 border-t border-[#E5E7EB]">
              <div>
                <span className="text-[#52525B]">Modalidad seleccionada:</span>
                <div className="font-mono-tech font-bold text-[#09090B]">
                  {draft.selectedModality}
                </div>
              </div>
              <div>
                <span className="text-[#52525B]">Proveedor / Canal:</span>
                <div className="font-semibold text-[#09090B]">
                  {draft.offer?.workshop?.business_name || 'Importación Directa OEM'}
                </div>
              </div>
              {modalityData && (
                <>
                  <div>
                    <span className="text-[#52525B]">Total USD:</span>
                    <div className="font-mono-tech font-bold text-[#09090B]">
                      ${Number(modalityData.total_usd).toFixed(2)} USD
                    </div>
                  </div>
                  <div>
                    <span className="text-[#52525B]">Total Colones (BCCR):</span>
                    <div className="font-mono-tech font-bold text-[#6D28D9]">
                      ₡{Math.round(Number(modalityData.total_crc)).toLocaleString('es-CR')}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 text-xs text-[#52525B] flex items-center gap-2.5">
            <Layers className="h-4 w-4 text-[#6D28D9]" />
            <span>Aún no seleccionas una oferta desde el Comparador Multi-Oferta.</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#52525B]">
            <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
            Cálculo determinista verificado con BCCR
          </span>
          <Link to="/comprador/catalogo" className="ios-btn-primary text-xs">
            Seguir explorando catálogo
          </Link>
        </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BuyerCheckoutPlaceholderPage;
