import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const MOTO_GALLERY = [
  {
    src: '/images/motos/yamaha-yz450f.jpg',
    fallback: '/images/motos/yamaha-yz450f.svg',
    label: 'Yamaha YZ450F',
  },
  {
    src: '/images/motos/ktm-300-exc.jpg',
    fallback: '/images/motos/ktm-300-exc.svg',
    label: 'KTM 300 EXC',
  },
  {
    src: '/images/motos/honda-crf450r.jpg',
    fallback: '/images/motos/honda-crf450r.svg',
    label: 'Honda CRF450R',
  },
  {
    src: '/images/motos/kawasaki-kx250.jpg',
    fallback: '/images/motos/kawasaki-kx250.svg',
    label: 'Kawasaki KX250',
  },
  {
    src: '/images/motos/husqvarna-fe350.jpg',
    fallback: '/images/motos/husqvarna-fe350.svg',
    label: 'Husqvarna FE 350',
  },
  {
    src: '/images/motos/gasgas-ec300.jpg',
    fallback: '/images/motos/gasgas-ec300.svg',
    label: 'GasGas EC 300',
  },
  {
    src: '/images/motos/suzuki-rmz450.jpg',
    fallback: '/images/motos/suzuki-rmz450.svg',
    label: 'Suzuki RM-Z 450',
  },
  {
    src: '/images/motos/beta-rr300.jpg',
    fallback: '/images/motos/beta-rr300.svg',
    label: 'Beta RR 300',
  },
  {
    src: '/images/motos/sherco-300se.jpg',
    fallback: '/images/motos/sherco-300se.svg',
    label: 'Sherco 300 SEF',
  },
];

const TRACK_TOP = [
  MOTO_GALLERY[0],
  MOTO_GALLERY[1],
  MOTO_GALLERY[2],
  MOTO_GALLERY[3],
  MOTO_GALLERY[4],
  MOTO_GALLERY[5],
  MOTO_GALLERY[6],
  MOTO_GALLERY[7],
  MOTO_GALLERY[8],
];

const TRACK_MID = [
  MOTO_GALLERY[4],
  MOTO_GALLERY[7],
  MOTO_GALLERY[1],
  MOTO_GALLERY[6],
  MOTO_GALLERY[0],
  MOTO_GALLERY[8],
  MOTO_GALLERY[2],
  MOTO_GALLERY[5],
  MOTO_GALLERY[3],
];

const TRACK_BOT = [
  MOTO_GALLERY[6],
  MOTO_GALLERY[2],
  MOTO_GALLERY[8],
  MOTO_GALLERY[0],
  MOTO_GALLERY[5],
  MOTO_GALLERY[3],
  MOTO_GALLERY[7],
  MOTO_GALLERY[1],
  MOTO_GALLERY[4],
];

function KineticTrack({ items, animClass, prefix }) {
  const repeated = [...items, ...items];
  return (
    <div className={`w-max flex gap-5 ${animClass}`}>
      {repeated.map((moto, idx) => (
        <div
          key={`${prefix}-${moto.label}-${idx}`}
          className="w-64 h-40 shrink-0 rounded-2xl overflow-hidden shadow-md opacity-45 bg-white/40"
        >
          <img
            src={moto.src}
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied) return;
              img.dataset.fallbackApplied = '1';
              img.src = moto.fallback;
            }}
            className="w-full h-full object-cover"
          />
        </div>
      ))}
    </div>
  );
}

export function MotoKineticBackground() {
  const parallaxRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return undefined;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;

    const handlePointerMove = (event) => {
      const nx = event.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = event.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetX = Math.round(nx * -18 * 100) / 100;
      targetY = Math.round(ny * -14 * 100) / 100;

      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (parallaxRef.current) {
          parallaxRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        }
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const bgLayer = (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none bg-[#ECEEF2]"
    >
      {/* Capa 1: 3 Carriles Diagonales de Motocicletas en Movimiento Continuo */}
      <div className="absolute -inset-24 flex flex-col justify-center gap-6 -rotate-6 scale-110">
        <KineticTrack items={TRACK_TOP} animClass="animate-moto-left" prefix="top" />
        <KineticTrack items={TRACK_MID} animClass="animate-moto-right" prefix="mid" />
        <KineticTrack items={TRACK_BOT} animClass="animate-moto-left-slow" prefix="bot" />
      </div>

      {/* Capa 2: Mapa Topográfico Enduro y Líneas de Velocidad con Parallax */}
      <div
        ref={parallaxRef}
        className="absolute -inset-8 will-change-transform transition-transform duration-300 ease-out"
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-[0.07] text-[#6D28D9]"
          fill="none"
        >
          <g className="animate-pulse-trail">
            <path
              d="M-120 180 C 180 60, 420 260, 740 140 C 1060 20, 1280 220, 1580 95"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M-100 320 C 220 210, 480 410, 820 270 C 1120 145, 1340 360, 1560 250"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeDasharray="10 8"
            />
            <path
              d="M-140 520 C 160 390, 520 590, 880 430 C 1180 295, 1360 510, 1600 410"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M-80 690 C 260 560, 560 760, 920 620 C 1220 500, 1380 710, 1580 590"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="6 10"
            />
            <ellipse
              cx="360"
              cy="280"
              rx="220"
              ry="110"
              transform="rotate(-12 360 280)"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <ellipse
              cx="1090"
              cy="610"
              rx="260"
              ry="130"
              transform="rotate(9 1090 610)"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          </g>
        </svg>
      </div>

      {/* Capa 3: Velo Luminoso Apple Glass */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#F5F5F7]/75 via-[#F5F5F7]/[0.68] to-[#F5F5F7]/[0.82] backdrop-blur-[1.5px]" />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(bgLayer, document.body) : bgLayer;
}

export default MotoKineticBackground;
