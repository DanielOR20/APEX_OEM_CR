import { Link } from 'react-router-dom';
import { ArrowLeft, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { hasCompleteCostaRicaDeliveryProfile } from '../models/userModel.js';
import { DeliveryProfileForm } from '../components/DeliveryProfileForm.jsx';

export function DeliveryProfileMiddleware({ children }) {
  const { user, refreshProfile } = useAuth();
  const isComplete = hasCompleteCostaRicaDeliveryProfile(user);

  if (isComplete) {
    return children;
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col justify-center overflow-hidden">
      <div className="ios-card-lg space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
          <div>
            <span className="ios-pill bg-amber-50 text-amber-800 border border-amber-200">
              <MapPin className="h-3.5 w-3.5" />
              Paso Previo Obligatorio de Entrega
            </span>
            <h1 className="mt-2 text-lg font-bold tracking-tight text-[#09090B]">
              Completa tu teléfono (+506) y dirección exacta en Costa Rica
            </h1>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Para proteger tu compra, calcular entrega local y habilitar beneficios de Cliente de Confianza, confirma tus datos antes de pasar al Checkout.
            </p>
          </div>

          <Link
            to="/comprador/catalogo"
            className="ios-btn-secondary shrink-0 px-3 py-1.5 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al Catálogo
          </Link>
        </div>

        <DeliveryProfileForm
          compact
          initialUser={user}
          submitLabel="Guardar Dirección y Continuar al Pago"
          onSaved={async () => {
            await refreshProfile?.();
          }}
        />

        <p className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
          Información tratada conforme a la Ley N.° 8968 de Costa Rica.
        </p>
      </div>
    </div>
  );
}

export default DeliveryProfileMiddleware;
