export function YezzeniaAvatar({ size = 32, animated = true, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Yezzenia · Moto Cross Azul APEX"
      className={`shrink-0 ${className}`}
    >
      {/* Fondo circular suave */}
      <circle cx="32" cy="32" r="30" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />

      {/* Sombra sutil debajo de llantas */}
      <ellipse cx="32" cy="52" rx="20" ry="3.2" fill="#93C5FD" fillOpacity="0.45" />

      {/* Conjunto animado de moto motocross azul */}
      <g className={animated ? 'animate-yezzenia-float' : ''}>
        {/* Llanta trasera */}
        <circle cx="17" cy="43" r="8.5" fill="#1E293B" stroke="#0F172A" strokeWidth="1.5" />
        <circle cx="17" cy="43" r="4.6" fill="#E2E8F0" />
        <circle cx="17" cy="43" r="2" fill="#2563EB" />

        {/* Llanta delantera */}
        <circle cx="48" cy="43" r="8.5" fill="#1E293B" stroke="#0F172A" strokeWidth="1.5" />
        <circle cx="48" cy="43" r="4.6" fill="#E2E8F0" />
        <circle cx="48" cy="43" r="2" fill="#2563EB" />

        {/* Escape y basculante metálico */}
        <path
          d="M17 43 L28 37 L22 31"
          stroke="#64748B"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="26" y="32" width="11" height="8" rx="2.5" fill="#475569" />

        {/* Horquilla delantera dorada KYB */}
        <path
          d="M41 21 L48 43"
          stroke="#D97706"
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Guardabarros trasero, asiento azul oscuro y tanque motocross azul vivo */}
        <path
          d="M11 32 C16 28, 25 27, 31 28 L37 22 C40 20, 44 21, 45 25 L41 33 L26 35 L14 34 Z"
          fill="#2563EB"
        />
        <path
          d="M18 28 C23 26.5, 29 27, 33 28 L31 30.5 C26 30.5, 21 30.5, 17 30 Z"
          fill="#1D4ED8"
        />

        {/* Guardabarros delantero azul brillante */}
        <path
          d="M43 28 C48 26.5, 53 28, 56 31.5 L49 32 C46.5 30.5, 44 30, 43 28 Z"
          fill="#3B82F6"
        />

        {/* Manubrio */}
        <path
          d="M36 19 L42 18 L45 21"
          stroke="#1E293B"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Placa frontal de Yezzenia con carita feliz animada */}
        <g transform="translate(36, 17)">
          <rect
            x="0"
            y="0"
            width="16"
            height="14"
            rx="6"
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth="2"
          />
          {/* Ojos con parpadeo suave */}
          <g className={animated ? 'animate-yezzenia-blink' : ''}>
            <circle cx="5.2" cy="5.5" r="1.4" fill="#0F172A" />
            <circle cx="10.8" cy="5.5" r="1.4" fill="#0F172A" />
          </g>
          {/* Mejillas sonrosadas */}
          <circle cx="3.3" cy="8.2" r="1.1" fill="#F472B6" fillOpacity="0.6" />
          <circle cx="12.7" cy="8.2" r="1.1" fill="#F472B6" fillOpacity="0.6" />
          {/* Sonrisa feliz */}
          <path
            d="M5.2 9.2 Q8 11.8 10.8 9.2"
            stroke="#2563EB"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </g>
    </svg>
  );
}

export default YezzeniaAvatar;
