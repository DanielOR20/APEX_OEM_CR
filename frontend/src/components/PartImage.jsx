import { useEffect, useState } from 'react';
import { Bike, Box } from 'lucide-react';
import { API_BASE_URL } from '../api/httpClient';

function resolveUploadOrAssetUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean) || /^data:image\//i.test(clean)) return clean;
  const normalizedPath =
    clean.startsWith('images/') || clean.startsWith('uploads/') ? `/${clean}` : clean;
  if (normalizedPath.startsWith('/uploads/')) {
    const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
    return `${backendOrigin}${normalizedPath}`;
  }
  return normalizedPath;
}

const BRAND_BADGES = {
  yamaha: 'YAMAHA OEM',
  honda: 'HONDA GENUINE',
  ktm: 'KTM POWERPARTS',
  kawasaki: 'KAWASAKI OEM',
  husqvarna: 'HUSQVARNA OEM',
  gasgas: 'GASGAS FACTORY',
  suzuki: 'SUZUKI OEM',
  beta: 'BETA FACTORY',
  sherco: 'SHERCO RACING',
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
  if (b.includes('suzuki') || m.includes('rm-z') || m.includes('rmz')) {
    return 'suzuki-rmz450';
  }
  if (b.includes('beta') || m.includes('rr 300') || m.includes('rr300')) {
    return 'beta-rr300';
  }
  if (b.includes('sherco') || m.includes('300 se') || m.includes('300se')) {
    return 'sherco-300se';
  }
  return 'yamaha-yz450f';
}

export function resolveFallbackPartSlug(systemName = '', partName = '') {
  const sys = String(systemName || '').toLowerCase();
  const name = String(partName || '').toLowerCase();
  const combined = `${sys} ${name}`;

  if (/o-?ring|ret[eé]n|empaque|junta|sello|viton|\bnbr\b|t[oó]rica|empaquetadura/.test(combined)) {
    return 'oring-seal';
  }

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

// Catálogo completo de fotografías reales verificadas en /images/parts/*.jpg
const PART_IMAGE_SLUGS = new Set([
  'piston-kit',
  'cylinder-head',
  'valves-camshaft',
  'crankshaft-rod',
  'clutch-transmission',
  'intake-injector',
  'oil-filter-pump',
  'radiator-cooling',
  'exhaust-titanium',
  'front-fork',
  'rear-shock',
  'brake-disc-pads',
  'wheel-hub-spokes',
  'plastics-seat',
  'stator-spark',
  'oring-seal',
]);

function sanitizePartImageUrl(rawUrl, isMotorcycle, fallbackJpgUrl) {
  const clean = resolveUploadOrAssetUrl(rawUrl);
  if (!clean) return fallbackJpgUrl;
  if (isMotorcycle) {
    if (clean.startsWith('/images/motos/') && clean.endsWith('.svg')) {
      return clean.replace(/\.svg$/i, '.jpg');
    }
    return clean;
  }

  if (clean.startsWith('/images/motos/')) {
    return fallbackJpgUrl;
  }

  if (clean.startsWith('/images/parts/')) {
    const pathWithoutQuery = clean.split(/[?#]/)[0];
    if (/^\/images\/parts\/(?:[a-z0-9_-]+\/)+[a-z0-9._-]+\.(jpg|jpeg|png|webp|svg)$/i.test(pathWithoutQuery)) {
      return clean;
    }
    const match = pathWithoutQuery.match(/^\/images\/parts\/([a-z0-9-]+)\.(svg|jpg|jpeg|png|webp)$/i);
    if (match && PART_IMAGE_SLUGS.has(match[1].toLowerCase())) {
      return match[2].toLowerCase() === 'svg'
        ? `/images/parts/${match[1].toLowerCase()}.jpg`
        : clean;
    }
    return fallbackJpgUrl;
  }

  if (clean.includes('/uploads/garage/')) {
    return fallbackJpgUrl;
  }

  return clean;
}

export function resolveFallbackImageUrl({
  isMotorcycle = false,
  brand = '',
  model = '',
  systemName = '',
  category = '',
  partName = '',
  preferSvg = false,
}) {
  const ext = preferSvg ? 'svg' : 'jpg';
  if (isMotorcycle) {
    const slug = resolveFallbackMotoSlug(brand, model);
    return `/images/motos/${slug}.${ext}`;
  }
  const slug = resolveFallbackPartSlug(systemName || category, partName);
  return `/images/parts/${slug}.${ext}`;
}

export function PartImage({
  part = null,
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
  fit = 'contain',
  showBrandBadge = true,
  compact = false,
}) {
  const effectiveSrc = src || part?.image_url || '';
  const effectiveBrand = brand || part?.motorcycle?.brand || '';
  const effectiveModel = model || part?.motorcycle?.model || '';
  const effectiveSystemName = systemName || part?.system_name || '';
  const effectivePartName = partName || part?.name || '';

  const fallbackJpgUrl = resolveFallbackImageUrl({
    isMotorcycle,
    brand: effectiveBrand,
    model: effectiveModel,
    systemName: effectiveSystemName,
    category,
    partName: effectivePartName,
    preferSvg: false,
  });

  const fallbackSvgUrl = resolveFallbackImageUrl({
    isMotorcycle,
    brand: effectiveBrand,
    model: effectiveModel,
    systemName: effectiveSystemName,
    category,
    partName: effectivePartName,
    preferSvg: true,
  });

  const initialSrc = sanitizePartImageUrl(effectiveSrc, isMotorcycle, fallbackJpgUrl);
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setCurrentSrc(sanitizePartImageUrl(effectiveSrc, isMotorcycle, fallbackJpgUrl));
    setStage(0);
  }, [effectiveSrc, isMotorcycle, fallbackJpgUrl]);

  const handleError = () => {
    if (stage === 0 && currentSrc !== fallbackJpgUrl) {
      setCurrentSrc(fallbackJpgUrl);
      setStage(1);
    } else if (stage < 2 && currentSrc !== fallbackSvgUrl) {
      setCurrentSrc(fallbackSvgUrl);
      setStage(2);
    } else {
      setStage(3);
    }
  };

  const badgeText = resolveBrandBadgeLabel(effectiveBrand);
  const isContain = fit === 'contain';
  const resolvedFitClass = isContain
    ? 'max-h-full max-w-full w-full h-full object-contain object-center'
    : 'w-full h-full object-cover object-center';
  const containerBgClass = isContain ? 'bg-[#F8F8FA]' : 'bg-[#F5F5F7]';
  const paddedFrameClass =
    isContain && !compact ? (showBrandBadge ? 'px-4 pt-9 pb-3' : 'p-3') : '';

  return (
    <div
      className={`group relative overflow-hidden ${containerBgClass} ${
        compact ? 'border border-[#E5E7EB]' : 'border-b border-[#E5E7EB]'
      } ${className}`}
    >
      {stage < 3 ? (
        <div className={`flex h-full w-full items-center justify-center ${paddedFrameClass}`}>
          <img
            src={currentSrc}
            alt={
              alt ||
              effectivePartName ||
              `${effectiveBrand} ${effectiveModel}`.trim() ||
              'Imagen OEM'
            }
            loading="lazy"
            onError={handleError}
            className={`block transition-transform duration-300 ease-out group-hover:scale-[1.03] ${resolvedFitClass} ${imgClassName}`}
          />
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#F8F8FA] p-4 text-[#6D28D9]/70">
          {isMotorcycle ? (
            <Bike className={compact ? 'h-5 w-5' : 'h-8 w-8'} />
          ) : (
            <Box className={compact ? 'h-5 w-5' : 'h-8 w-8'} />
          )}
          {!compact && (
            <span className="text-[11px] font-medium text-[#71717A]">
              Vista previa OEM
            </span>
          )}
        </div>
      )}

      {showBrandBadge && !compact && (
        <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-full border border-[#E5E7EB]/90 bg-white/95 px-2.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-wide text-[#09090B] shadow-xs backdrop-blur-md">
          {badgeText}
        </span>
      )}
    </div>
  );
}

export default PartImage;
