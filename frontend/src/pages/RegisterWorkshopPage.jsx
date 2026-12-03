import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Building2,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../api/httpClient';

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
  const { registerWorkshop } = useAuth();

  // Representative user fields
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

  const toggleBrand = (brand) => {
    setAuthorizedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorState({ message: '', details: [] });

    if (!PHONE_REGEX.test(phone.trim())) {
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
      setErrorState({
        message: 'La contraseña debe tener 8+ caracteres con mayúscula, minúscula y número.',
        details: [],
      });
      return;
    }

    if (password !== confirmPassword) {
      setErrorState({
        message: 'Las contraseñas no coinciden.',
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
      const data = await registerWorkshop({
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
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="ios-card-lg p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
            <Clock className="h-7 w-7" />
          </div>

          <span className="ios-pill mt-5 bg-[#F3E8FF] text-[#6D28D9]">
            Solicitud de Afiliación Registrada
          </span>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B]">
            ¡Taller enviado a validación administrativa!
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
            {createdResult.message ||
              'Tu cuenta de taller autorizado fue registrada y permanecerá en estado pendiente de aprobación administrativa para garantizar la autenticidad de las ofertas OEM.'}
          </p>

          <div className="mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 text-left text-xs space-y-2">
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

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/login" className="ios-btn-primary">
              Ir a Iniciar Sesión
            </Link>
            <Link to="/" className="ios-btn-secondary">
              Volver al Inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="ios-card-lg p-7 sm:p-10">
        <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
          <Wrench className="h-3.5 w-3.5" />
          Afiliación B2B · Talleres Autorizados Costa Rica
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
          Registrar Taller Autorizado
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Publica inventario OEM local verificado ante compradores en todo Costa Rica. Toda solicitud pasa por revisión de cédula jurídica y moderación administrativa.
        </p>

        {errorState.message && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">{errorState.message}</p>
                {errorState.details.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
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

        <form onSubmit={handleSubmit} className="mt-7 space-y-7">
          {/* Section 1: Representative */}
          <section className="space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#09090B]">
              <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
              1. Datos del Representante Legal o Encargado
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Nombre completo del representante
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Carlos Méndez Villalobos"
                  className="ios-input"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Correo corporativo
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="repuestos@tutaller.cr"
                  className="ios-input"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Teléfono (+506 XXXX-XXXX)
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+506 2272-4411"
                  className="ios-input font-mono-tech"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8+ chars, Mayús/Minús/Núm"
                    className="ios-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F7]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Confirmar contraseña
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="ios-input"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Commercial Data */}
          <section className="space-y-4 border-t border-[#E5E7EB] pt-6">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#09090B]">
              <Building2 className="h-4 w-4 text-[#6D28D9]" />
              2. Datos Comerciales y Marcas Autorizadas
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Nombre Comercial / Razón Social
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej. Taller Precision Moto CR"
                  className="ios-input"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Cédula Jurídica o Física (Hacienda CR)
                </label>
                <input
                  type="text"
                  required
                  value={legalId}
                  onChange={(e) => setLegalId(e.target.value)}
                  placeholder="3-101-XXXXXX"
                  className="ios-input font-mono-tech"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Provincia
                </label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="ios-input"
                >
                  {PROVINCES_CR.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">Cantón</label>
                <input
                  type="text"
                  required
                  value={canton}
                  onChange={(e) => setCanton(e.target.value)}
                  placeholder="Ej. Curridabat"
                  className="ios-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Dirección física exacta
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="200m este de Plaza del Sol, local #4"
                  className="ios-input"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-[#18181B]">
                Marcas OEM autorizadas que atiende tu taller ({authorizedBrands.length} seleccionadas)
              </label>
              <div className="flex flex-wrap gap-2">
                {BRAND_OPTIONS.map((brand) => {
                  const selected = authorizedBrands.includes(brand);
                  return (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => toggleBrand(brand)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? 'bg-[#6D28D9] text-white shadow-sm'
                          : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                      }`}
                    >
                      {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {brand}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Ley 8968 Consent */}
          <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/60 p-4">
            <p className="text-xs font-semibold text-[#09090B]">
              Cumplimiento Ley N.° 8968 y Auditoría Comercial
            </p>

            <label className="flex cursor-pointer items-start gap-3 text-xs text-[#18181B]">
              <input
                type="checkbox"
                checked={acceptedPrivacyPolicy}
                onChange={(e) => setAcceptedPrivacyPolicy(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9] focus:ring-[#9D00FF]"
              />
              <span>
                Autorizo expresamente el tratamiento de datos del representante y comercio conforme a la{' '}
                <Link to="/legal" className="font-semibold text-[#6D28D9] underline">
                  Política de Privacidad (Ley N.° 8968)
                </Link>
                .
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 text-xs text-[#18181B]">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#6D28D9] focus:ring-[#9D00FF]"
              />
              <span>
                Acepto los{' '}
                <Link to="/legal" className="font-semibold text-[#6D28D9] underline">
                  Términos de Operación Comercial y Moderación OEM
                </Link>{' '}
                de APEX OEM CR.
              </span>
            </label>
          </section>

          <button type="submit" disabled={submitting} className="ios-btn-primary w-full">
            <Wrench className="h-4 w-4" />
            {submitting ? 'Enviando solicitud...' : 'Enviar solicitud de Taller Autorizado'}
          </button>
        </form>

        <div className="mt-6 border-t border-[#E5E7EB] pt-5 text-center text-xs text-[#52525B]">
          ¿Tu taller ya fue aprobado?{' '}
          <Link to="/login" className="font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
            Inicia sesión aquí
          </Link>
        </div>
      </div>
    </div>
  );
}
