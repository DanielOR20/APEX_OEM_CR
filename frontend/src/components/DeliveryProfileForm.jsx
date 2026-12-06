import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MapPin, Save } from 'lucide-react';
import {
  useAuthController,
  useCostaRicaRegistryAutoFill,
} from '../controllers/authController.js';
import { hasCompleteCostaRicaDeliveryProfile } from '../models/userModel';

export const COSTA_RICA_PROVINCES = [
  'San José',
  'Alajuela',
  'Cartago',
  'Heredia',
  'Guanacaste',
  'Puntarenas',
  'Limón',
];

export function isDeliveryProfileComplete(user) {
  return hasCompleteCostaRicaDeliveryProfile(user);
}

export function DeliveryProfileForm({
  initialUser,
  onSaved,
  compact = false,
  submitLabel = 'Guardar Datos de Entrega',
}) {
  const { updateDeliveryProfile, extractControllerError: extractApiError } = useAuthController();
  const cedulaEditedRef = useRef(false);

  const [fullName, setFullName] = useState(initialUser?.full_name || '');
  const [nationalId, setNationalId] = useState(initialUser?.national_id || '');
  const [phone, setPhone] = useState(initialUser?.phone || '+506 ');
  const [province, setProvince] = useState(initialUser?.province || 'San José');
  const [canton, setCanton] = useState(initialUser?.canton || '');
  const [district, setDistrict] = useState(initialUser?.district || '');
  const [exactAddress, setExactAddress] = useState(initialUser?.exact_address || '');
  const [deliveryNotes, setDeliveryNotes] = useState(initialUser?.delivery_notes || '');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedToast, setSavedToast] = useState('');

  const { searchingRegistry, registryVerified } = useCostaRicaRegistryAutoFill({
    cedula: nationalId,
    enabled: cedulaEditedRef.current,
    onMatch: (res) => {
      if (res?.full_name) {
        setFullName(res.full_name);
      }
    },
  });

  useEffect(() => {
    if (!initialUser) return;
    cedulaEditedRef.current = false;
    setFullName(initialUser.full_name || '');
    setNationalId(initialUser.national_id || '');
    setPhone(initialUser.phone || '+506 ');
    setProvince(
      COSTA_RICA_PROVINCES.includes(initialUser.province) ? initialUser.province : 'San José'
    );
    setCanton(initialUser.canton || '');
    setDistrict(initialUser.district || '');
    setExactAddress(initialUser.exact_address || '');
    setDeliveryNotes(initialUser.delivery_notes || '');
  }, [initialUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedToast('');

    const phoneDigits = String(phone || '').replace(/\D/g, '');
    if (phoneDigits.length < 8) {
      setErrorMsg('Ingresa un número de teléfono válido de Costa Rica (+506 XXXX-XXXX).');
      return;
    }

    setSaving(true);

    try {
      const updated = await updateDeliveryProfile({
        full_name: fullName.trim(),
        national_id: nationalId.trim(),
        phone: phone.trim(),
        province,
        canton: canton.trim(),
        district: district.trim(),
        exact_address: exactAddress.trim(),
        delivery_notes: deliveryNotes.trim() || null,
      });
      setSavedToast('Datos personales y dirección de entrega guardados.');
      if (typeof onSaved === 'function') {
        onSaved(updated);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(
        apiErr.message || 'Verifica todos los campos requeridos antes de guardar.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-2.5 text-xs' : 'space-y-3 text-xs'}>
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedToast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800 font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{savedToast}</span>
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Nombre completo *
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Daniel Rojas Quesada"
            className="ios-input py-1.5 text-xs"
          />
        </div>

        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Cédula física o jurídica *
          </label>
          <div className="relative">
            <input
              type="text"
              required
              value={nationalId}
              onChange={(e) => {
                cedulaEditedRef.current = true;
                setNationalId(e.target.value);
              }}
              placeholder="1-1456-0789 o 3-101-..."
              className="ios-input py-1.5 pr-7 font-mono-tech text-xs"
            />
            {searchingRegistry && (
              <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6D28D9]" />
            )}
          </div>
          {registryVerified && (
            <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              Verificado en Registro Civil / Hacienda CR
            </p>
          )}
        </div>

        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Teléfono (+506) *
          </label>
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+506 8845-2210"
            className="ios-input py-1.5 font-mono-tech text-xs"
          />
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Provincia (Costa Rica) *
          </label>
          <select
            value={province}
            onChange={(e) => setProvince(e.target.value)}
            required
            className="ios-input py-1.5 text-xs"
          >
            {COSTA_RICA_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Cantón *
          </label>
          <input
            type="text"
            required
            value={canton}
            onChange={(e) => setCanton(e.target.value)}
            placeholder="Curridabat"
            className="ios-input py-1.5 text-xs"
          />
        </div>

        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Distrito *
          </label>
          <input
            type="text"
            required
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            placeholder="Granadilla"
            className="ios-input py-1.5 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block font-semibold text-[#18181B]">
          <MapPin className="mr-1 inline h-3.5 w-3.5 text-[#6D28D9]" />
          Señas exactas de entrega *
        </label>
        <textarea
          rows={compact ? 2 : 2}
          required
          minLength={8}
          value={exactAddress}
          onChange={(e) => setExactAddress(e.target.value)}
          placeholder="Ej. 100 metros norte y 50 este de Plaza del Sol, portón gris."
          className="ios-input resize-none py-1.5 text-xs"
        />
      </div>

      {!compact && (
        <div>
          <label className="mb-1 block font-semibold text-[#18181B]">
            Referencias o horario de entrega (opcional)
          </label>
          <input
            type="text"
            value={deliveryNotes}
            onChange={(e) => setDeliveryNotes(e.target.value)}
            placeholder="Ej. Entregar de L-V de 8:00 a.m. a 5:00 p.m."
            className="ios-input py-1.5 text-xs"
          />
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button type="submit" disabled={saving} className="ios-btn-primary px-4 py-2 text-xs">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {saving ? 'Guardando...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default DeliveryProfileForm;
