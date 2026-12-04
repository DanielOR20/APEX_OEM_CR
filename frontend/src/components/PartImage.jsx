import { useEffect, useState } from 'react';
import { Bike, Box } from 'lucide-react';
import { API_BASE_URL } from '../api/httpClient';

function resolveUploadOrAssetUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  if (clean.startsWith('/uploads/')) {
    const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
    return `${backendOrigin}${clean}`;
  }
  return clean;
}

const BRAND_BADGES = {
  yamaha: 'YAMAHA OEM',
  honda: 'HONDA GENUINE',
  ktm: 'KTM POWERPARTS',
  kawasaki: 'KAWASAKI OEM',
  husqvarna: 'HUSQVARNA OEM',
  gasgas: 'GASGAS FACTORY',
};

function resolveBrandBadgeLabel(brand = '') {
  const lower = String(brand || '').toLowerCase();
  for (const [key, label] of Object.entries(BRAND_BADGES)) {
    if (lower.includes(key)) return label;
  }
  return brand ? `${String(brand).toUpperCase()} OEM` : 'OEM VERIFICADO';
}

export function resolveFallbackMotoSlug(brand = '', model = '') {
  const b = String(brand || '').toLowerCase();
  const m = String(model || '').toLowerCase();

  if (b.includes('honda') || m.includes('crf')) return 'honda-crf450r';
  if (b.includes('ktm') || m.includes('exc')) return 'ktm-300-exc';
  if (b.includes('kawasaki') || m.includes('kx')) return 'kawasaki-kx250';
  if (b.includes('husqvarna') || m.includes('fe')) return 'husqvarna-fe350';
  if (b.includes('gasgas') || b.includes('gas gas') || m.includes('ec 300') || m.includes('ec300')) {
    return 'gasgas-ec300';
  }
  return 'yamaha-yz450f';
}

export function resolveFallbackPartSlug(systemName = '', partName = '') {
  const sys = String(systemName || '').toLowerCase();
  const name = String(partName || '').toLowerCase();
  const combined = `${sys} ${name}`;

  if (sys.includes('culata') || /válvula|valvula|leva|distribuci|taqué|balancín|descompresor/.test(name)) {
    return 'valves-camshaft';
  }
  if (sys.includes('cigüeñal') || sys.includes('biela') || /cigüeñal|biela|balanceador|muñón/.test(name)) {
    return 'crankshaft-rod';
  }
  if (/pist[oó]n|anillo|pasador|bul[oó]n|circlip/.test(name)) {
    return 'piston-kit';
  }
  if (sys.includes('embrague') || sys.includes('transmisi') || /embrague|fricción|campana|piñón|cadena|corona/.test(name)) {
    return 'clutch-transmission';
  }
  if (sys.includes('admisi') || sys.includes('inyecci') || /inyector|tps|mariposa|filtro de aire|reed|lámina|tobera|bomba de combustible/.test(name)) {
    return 'intake-injector';
  }
  if (sys.includes('lubricaci') || /filtro de aceite|bomba de aceite|aceite|coladora/.test(name)) {
    return 'oil-filter-pump';
  }
  if (sys.includes('refrigeraci') || /radiador|bomba de agua|termostato|ventilador|manguera/.test(name)) {
    return 'radiator-cooling';
  }
  if (sys.includes('escape') || /escape|silenciador|cabezal|pipa|mofle/.test(name)) {
    return 'exhaust-titanium';
  }
  if (sys.includes('suspensión delantera') || (/horquilla|tija|barra interna|cartucho/.test(combined) && !sys.includes('trasera'))) {
    return 'front-fork';
  }
  if (sys.includes('suspensión trasera') || sys.includes('basculante') || /amortiguador|monoshock|bieleta|basculante|suspensión/.test(combined)) {
    return 'rear-shock';
  }
  if (sys.includes('freno') || /freno|disco|pastilla|cáliper|caliper|mordaza|latiguillo/.test(combined)) {
    return 'brake-disc-pads';
  }
  if (sys.includes('rueda') || /rueda|aro|llanta|buje|maza|radio|neumático|mousse/.test(combined)) {
    return 'wheel-hub-spokes';
  }
  if (sys.includes('chasis') || sys.includes('plástico') || /chasis|subchasis|asiento|plástico|guardabarros|tanque|estribera|funda/.test(combined)) {
    return 'plastics-seat';
  }
  if (sys.includes('eléctrico') || /estator|bujía|bobina|ecu|cdi|arranque|regulador|batería|manillar|cable/.test(combined)) {
    return 'stator-spark';
  }
  return 'cylinder-head';
}

export function resolveFallbackImageUrl({
  isMotorcycle = false,
  brand = '',
  model = '',
  systemName = '',
  category = '',
  partName = '',
}) {
  if (isMotorcycle) {
    const slug = resolveFallbackMotoSlug(brand, model);
    return `/images/motos/${slug}.svg`;
  }
  const slug = resolveFallbackPartSlug(systemName || category, partName);
  return `/images/parts/${slug}.svg`;
}

export function PartImage({
  src = '',
  brand = '',
  model = '',
  systemName = '',
  category = '',
  partName = '',
  isMotorcycle = false,
  alt = '',
  className = '',
  imgClassName = '',
  showBrandBadge = true,
  compact = false,
}) {
  const fallbackUrl = resolveFallbackImageUrl({
    isMotorcycle,
    brand,
    model,
    systemName,
    category,
    partName,
  });

  const resolvedSrc = resolveUploadOrAssetUrl(src);
  const initialSrc = resolvedSrc || fallbackUrl;
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [stage, setStage] = useState(initialSrc === fallbackUrl ? 1 : 0);

  useEffect(() => {
    const nextSrc = resolvedSrc || fallbackUrl;
    setCurrentSrc(nextSrc);
    setStage(nextSrc === fallbackUrl ? 1 : 0);
  }, [resolvedSrc, fallbackUrl]);

  const handleError = () => {
    if (stage === 0 && currentSrc !== fallbackUrl) {
      setCurrentSrc(fallbackUrl);
      setStage(1);
    } else {
      setStage(2);
    }
  };

  const badgeText = resolveBrandBadgeLabel(brand);
  const isSvgAsset = String(currentSrc || '').toLowerCase().endsWith('.svg');

  return (
    <div
      className={`group relative overflow-hidden bg-gradient-to-b from-[#F5F5F7] to-[#FFFFFF] ${
        compact ? 'border border-[#E5E7EB]' : 'border-b border-[#E5E7EB]'
      } ${className}`}
    >
      {stage < 2 ? (
        <img
          src={currentSrc}
          alt={alt || partName || `${brand} ${model}`.trim() || 'Imagen OEM'}
          loading="lazy"
          onError={handleError}
          className={`h-full w-full transition-transform duration-300 ease-out group-hover:scale-105 ${
            isSvgAsset ? 'object-contain p-1' : 'object-cover'
          } ${imgClassName}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[#6D28D9]/70">
          {isMotorcycle ? (
            <Bike className={compact ? 'h-5 w-5' : 'h-8 w-8'} />
          ) : (
            <Box className={compact ? 'h-5 w-5' : 'h-8 w-8'} />
          )}
        </div>
      )}

      {showBrandBadge && !compact && (
        <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full border border-[#E5E7EB]/90 bg-white/90 px-2 py-0.5 font-mono-tech text-[9px] font-bold tracking-wide text-[#09090B] shadow-xs backdrop-blur-md">
          {badgeText}
        </span>
      )}
    </div>
  );
}

export default PartImage;
