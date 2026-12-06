import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Building2,
  Loader2,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import {
  useAuthController,
  useCostaRicaRegistryAutoFill,
} from '../controllers/authController.js';
import { IosSegmentedTabs } from '../components/ui/IosUiControls';

const PHONE_REGEX = /^\+506[\s-]?\d{4}[\s-]?\d{4}$/;

const PROVINCES_CR = [
  'San José',
  'Alajuela',
  'Cartago',
  'Heredia',
  'Guanacaste',
  'Puntarenas',
  'Limón',
];

const BRAND_OPTIONS = [
  'KTM',
  'Yamaha',
  'Husqvarna',
  'Honda',
  'Kawasaki',
  'GasGas',
  'Suzuki',
  'BMW Motorrad',
];

export function RegisterWorkshopPage() {
  const {
    executeRegisterWorkshop,
    extractControllerError: extractApiError,
  } = useAuthController();

  // Representative user fields
  const [repCedula, setRepCedula] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+506 ');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Commercial workshop fields
  const [businessName, setBusinessName] = useState('');
  const [legalId, setLegalId] = useState('');
  const [province, setProvince] = useState('San José');
  const [canton, setCanton] = useState('');
  const [address, setAddress] = useState('');
  const [authorizedBrands, setAuthorizedBrands] = useState([]);

  // Ley 8968 strictly unchecked by default
  const [acceptedPrivacyPolicy, setAcceptedPrivacyPolicy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState({ message: '', details: [] });
  const [createdResult, setCreatedResult] = useState(null);
  const [activeTab, setActiveTab] = useState('rep');

  const {
    searchingRegistry: searchingRepRegistry,
    registryVerified: repRegistryVerified,
  } = useCostaRicaRegistryAutoFill({
    cedula: repCedula,
    onMatch: (res) => {
      if (res?.full_name) {
        setFullName(res.full_name);
      }
    },
  });

  const {
    searchingRegistry: searchingBizRegistry,
    registryVerified: bizRegistryVerified,
  } = useCostaRicaRegistryAutoFill({
    cedula: legalId,
    onMatch: (res) => {
      if (res?.full_name) {
        setBusinessName(res.full_name);
        if (!fullName.trim() && res.id_type === 'fisica') {
          setFullName(res.full_name);
        }
      }
    },
  });

  const toggleBrand = (brand) => {
    setAuthorizedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorState({ message: '', details: [] });

    if (!fullName.trim() || !email.trim()) {
      setActiveTab('rep');
      setErrorState({
        message: 'Completa el nombre completo y correo corporativo del representante.',
        details: [],
      });
      return;
    }

    if (!PHONE_REGEX.test(phone.trim())) {
      setActiveTab('rep');
      setErrorState({
        message: 'El teléfono debe cumplir el formato de Costa Rica (+506 XXXX-XXXX).',
        details: [],
      });
      return;
    }

    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/\d/.test(password)
    ) {
      setActiveTab('rep');
      setErrorState({
        message: 'La contraseña debe tener 8+ caracteres con mayúscula, minúscula y número.',
        details: [],
      });
      return;
    }

    if (password !== confirmPassword) {
      setActiveTab('rep');
      setErrorState({
        message: 'Las contraseñas no coinciden.',
        details: [],
      });
      return;
    }

    if (!businessName.trim() || !legalId.trim() || !canton.trim() || !address.trim()) {
      setActiveTab('biz');
      setErrorState({
        message: 'Completa nombre comercial, cédula jurídica, cantón y dirección física.',
        details: [],
      });
      return;
    }

    if (authorizedBrands.length === 0) {
      setErrorState({
        message: 'Selecciona al menos una marca de motocicleta autorizada para tu taller.',
        details: [],
      });
      return;
    }

    if (!acceptedPrivacyPolicy || !acceptedTerms) {
      setErrorState({
        message:
          'Debes aceptar expresamente la Política de Privacidad (Ley N.° 8968) y los Términos de Uso.',
        details: [],
      });
      return;
    }

    setSubmitting(true);
    try {
      const data = await executeRegisterWorkshop({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        accepted_privacy_policy: true,
        accepted_terms: true,
        business_name: businessName.trim(),
        legal_id: legalId.trim(),
        province,
        canton: canton.trim(),
        address: address.trim(),
        authorized_brands: authorizedBrands,
      });

      setCreatedResult(data);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorState({
        message: apiErr.message || 'No se pudo enviar la solicitud de registro del taller.',
        details: Array.isArray(apiErr.details) ? apiErr.details : [],
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (createdResult) {
    const workshop = createdResult.workshop || {};
    return (
      <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
        <div className="flex-1 min-h-0 apple-scroll py-2 pr-1">
          <div className="mx-auto flex min-h-full w-full max-w-xl items-center justify-center">
            <div className="ios-card-lg w-full p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
            <Clock className="h-6 w-6" />
          </div>

          <span className="ios-pill mt-4 bg-[#F3E8FF] text-[#6D28D9]">
            Solicitud de Afiliación Registrada
          </span>

          <h1 className="mt-3 text-xl font-bold tracking-tight text-[#09090B]">
            ¡Taller enviado a validación administrativa!
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
            {createdResult.message ||
              'Tu cuenta de taller autorizado fue registrada y permanecerá en estado pendiente de aprobación administrativa.'}
          </p>

          <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-left text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#52525B]">Nombre Comercial:</span>
              <span className="font-semibold text-[#09090B]">
                {workshop.business_name || businessName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Cédula Jurídica / ID:</span>
              <span className="font-mono-tech font-semibold text-[#09090B]">
                {workshop.legal_id || legalId}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Ubicación:</span>
              <span className="font-medium text-[#18181B]">
                {workshop.canton || canton}, {workshop.province || province}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Estado:</span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                {workshop.verification_status || 'pendiente_verificacion'}
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link to="/login" className="ios-btn-primary text-xs">
              Ir a Iniciar Sesión
            </Link>
            <Link to="/" className="ios-btn-secondary text-xs">
              Volver al Inicio
            </Link>
          </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
      <div className="mx-auto flex flex-1 min-h-0 w-full max-w-3xl flex-col py-2">
        <div className="ios-card-lg flex flex-1 min-h-0 w-full flex-col gap-3 overflow-hidden p-5 sm:p-6">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Wrench className="h-3.5 w-3.5" />
              Afiliación B2B · Talleres Autorizados CR
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Registrar Taller Autorizado
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'rep', label: '1. Representante' },
                { id: 'biz', label: '2. Comercio y Marcas' },
              ]}
            />
            <Link
              to="/login"
              className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
            >
              Ya tengo cuenta
            </Link>
          </div>
        </div>

        {errorState.message && (
          <div className="shrink-0 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">{errorState.message}</p>
                {errorState.details.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {errorState.details.map((d, idx) => (
                      <li key={idx}>
                        {d.field ? `${d.field}: ` : ''}
                        {d.message || JSON.stringify(d)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col justify-between gap-3 apple-scroll pr-1">
          {activeTab === 'rep' ? (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
                <ShieldCheck className="h-4 w-4" />
                1. Datos del Representante Legal o Encargado
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Cédula del representante (opcional CR)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={repCedula}
                      onChange={(e) => setRepCedula(e.target.value)}
                      placeholder="1-1456-0789"
                      className="ios-input py-2 pr-7 font-mono-tech text-xs"
                    />
                    {searchingRepRegistry && (
                      <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6D28D9]" />
                    )}
                  </div>
                  {repRegistryVerified && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      Verificado en Registro Civil / Hacienda CR
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Nombre completo del representante
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Carlos Méndez Villalobos"
                    className="ios-input py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Correo corporativo
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="repuestos@tutaller.cr"
                    className="ios-input py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Teléfono (+506 XXXX-XXXX)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+506 2272-4411"
                    className="ios-input font-mono-tech py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="8+ chars, Mayús/Minús/Núm"
                      className="ios-input py-2 pr-10 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#52525B] hover:bg-[#F5F5F7]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Confirmar contraseña
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite la contraseña"
                    className="ios-input py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('biz')}
                  className="ios-btn-primary py-2 px-5 text-xs"
                >
                  Siguiente: Datos Comerciales →
                </button>
              </div>
            </section>
          ) : (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
                  <Building2 className="h-4 w-4" />
                  2. Comercio, Marcas y Ley N.° 8968
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('rep')}
                  className="text-xs font-semibold text-[#52525B] hover:text-[#09090B]"
                >
                  ← Volver a Representante
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Nombre Comercial
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Taller Precision Moto CR"
                    className="ios-input py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Cédula Jurídica / Física (Hacienda)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={legalId}
                      onChange={(e) => setLegalId(e.target.value)}
                      placeholder="3-101-XXXXXX"
                      className="ios-input font-mono-tech py-1.5 pr-7 text-xs"
                    />
                    {searchingBizRegistry && (
                      <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6D28D9]" />
                    )}
                  </div>
                  {bizRegistryVerified && (
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      Verificado en Registro Civil / Hacienda CR
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Provincia
                  </label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="ios-input py-1.5 text-xs"
                  >
                    {PROVINCES_CR.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">Cantón</label>
                  <input
                    type="text"
                    value={canton}
                    onChange={(e) => setCanton(e.target.value)}
                    placeholder="Curridabat"
                    className="ios-input py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    Dirección física exacta
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="200m este de Plaza del Sol, local #4"
                    className="ios-input py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-[#18181B]">
                  Marcas OEM autorizadas ({authorizedBrands.length} seleccionadas)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {BRAND_OPTIONS.map((brand) => {
                    const selected = authorizedBrands.includes(brand);
                    return (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => toggleBrand(brand)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                          selected
                            ? 'bg-[#6D28D9] text-white shadow-sm'
                            : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                        }`}
                      >
                        {selected && <CheckCircle2 className="h-3 w-3" />}
                        {brand}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ley 8968 Consent */}
              <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3">
                <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[#18181B]">
                  <input
                    type="checkbox"
                    checked={acceptedPrivacyPolicy}
                    onChange={(e) => setAcceptedPrivacyPolicy(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-[#E5E7EB] text-[#6D28D9]"
                  />
                  <span>
                    Autorizo el tratamiento de datos conforme a la{' '}
                    <Link to="/legal" className="font-semibold text-[#6D28D9] underline">
                      Política de Privacidad (Ley N.° 8968)
                    </Link>
                    .
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[#18181B]">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-[#E5E7EB] text-[#6D28D9]"
                  />
                  <span>
                    Acepto los{' '}
                    <Link to="/legal" className="font-semibold text-[#6D28D9] underline">
                      Términos de Operación Comercial y Moderación OEM
                    </Link>
                    .
                  </span>
                </label>
              </div>

              <button type="submit" disabled={submitting} className="ios-btn-primary w-full py-2 text-xs">
                <Wrench className="h-4 w-4" />
                {submitting ? 'Enviando solicitud...' : 'Enviar solicitud de Taller Autorizado'}
              </button>
            </section>
          )}
        </form>
        </div>
      </div>
    </div>
  );
}
