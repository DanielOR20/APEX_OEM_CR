import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { groupVehiclesByBrand } from '../../models/motorcycleModel.js';

export function paginateItems(items = [], page = 1, pageSize = 6) {
  const safeList = Array.isArray(items) ? items : [];
  const totalItems = safeList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = (currentPage - 1) * pageSize;
  const pageItems = safeList.slice(start, start + pageSize);

  return {
    pageItems,
    currentPage,
    totalPages,
    totalItems,
  };
}

export function scrollWindowToTop(behavior = 'smooth') {
  if (typeof window === 'undefined') return;
  if (behavior === 'instant') {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
    if (document?.documentElement) document.documentElement.scrollTop = 0;
    if (document?.body) document.body.scrollTop = 0;
    return;
  }

  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  } catch {
    if (document?.documentElement) document.documentElement.scrollTop = 0;
    if (document?.body) document.body.scrollTop = 0;
  }
}

export function IosPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  itemLabel = 'registros',
  onPageChange,
  className = '',
}) {
  if (totalItems === 0 && totalPages <= 1) return null;

  const handleSelectPage = (nextPage) => {
    onPageChange?.(nextPage);
    scrollWindowToTop('smooth');
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => scrollWindowToTop('smooth'));
    }
  };

  return (
    <div
      className={`shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs ${className}`}
    >
      <span className="font-mono-tech text-[11px] text-[#52525B]">
        Página <strong className="text-[#09090B]">{currentPage}</strong> de{' '}
        <strong className="text-[#09090B]">{totalPages}</strong> · {totalItems} {itemLabel}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleSelectPage(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:border-[#6D28D9]/40 disabled:cursor-not-allowed disabled:opacity-45 transition"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Anterior
        </button>
        <button
          type="button"
          onClick={() => handleSelectPage(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:border-[#6D28D9]/40 disabled:cursor-not-allowed disabled:opacity-45 transition"
        >
          Siguiente
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function IosSegmentedTabs({ tabs = [], value, onChange, className = '' }) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-1 ${className}`}
    >
      {tabs.map((tab) => {
        const active = value === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              active
                ? 'bg-[#FFFFFF] text-[#09090B] shadow-sm'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            {Icon && <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#6D28D9]' : ''}`} />}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function IosModal({
  open,
  onClose,
  title,
  subtitle = '',
  maxWidth = 'max-w-3xl',
  children,
}) {
  if (!open) return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`ios-card-lg flex max-h-[88vh] w-full ${maxWidth} flex-col overflow-hidden bg-[#FFFFFF]`}
      >
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-6 py-4">
          <div>
            {subtitle && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                {subtitle}
              </span>
            )}
            <h2 className="text-lg font-bold text-[#09090B]">{title}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-full border border-[#E5E7EB] p-1.5 text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#09090B] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

/**
 * Selector inteligente de motocicletas agrupadas por Marca con rango de años (1988–2027)
 * y filtros rápidos por marca o año.
 */
export function SmartMotorcycleSelect({
  vehicles = [],
  garage = [],
  value = '',
  onChange,
  placeholderLabel = '',
  ariaLabel = 'Seleccionar motocicleta por marca y año',
  brandFilter: controlledBrand,
  onBrandFilterChange,
  yearFilter: controlledYear,
  onYearFilterChange,
  showQuickFilters = true,
  compact = false,
  className = '',
}) {
  const [internalBrand, setInternalBrand] = useState('');
  const [internalYear, setInternalYear] = useState('');

  const brandFilter = controlledBrand !== undefined ? controlledBrand : internalBrand;
  const yearFilter = controlledYear !== undefined ? controlledYear : internalYear;

  const setBrand = (nextVal) => {
    if (typeof onBrandFilterChange === 'function') {
      onBrandFilterChange(nextVal);
    } else {
      setInternalBrand(nextVal);
    }
  };

  const setYear = (nextVal) => {
    if (typeof onYearFilterChange === 'function') {
      onYearFilterChange(nextVal);
    } else {
      setInternalYear(nextVal);
    }
  };

  const { brandGroups, allBrands, allYears } = useMemo(
    () => groupVehiclesByBrand(vehicles, { brandFilter, yearFilter }),
    [vehicles, brandFilter, yearFilter]
  );

  const vehiclesById = useMemo(() => {
    const map = new Map();
    for (const v of Array.isArray(vehicles) ? vehicles : []) {
      if (v?.id !== undefined && v?.id !== null) map.set(String(v.id), v);
    }
    for (const g of Array.isArray(garage) ? garage : []) {
      const mId = g?.motorcycle_id || g?.motorcycle?.id;
      if (mId && g?.motorcycle && !map.has(String(mId))) {
        map.set(String(mId), { ...g.motorcycle, id: mId });
      }
    }
    return map;
  }, [vehicles, garage]);

  const garageEntries = useMemo(() => {
    const unique = new Map();
    for (const entry of Array.isArray(garage) ? garage : []) {
      const moto = entry?.motorcycle;
      const mId = entry?.motorcycle_id || moto?.id;
      if (!mId || !moto) continue;
      if (brandFilter && String(moto.brand || '').toLowerCase() !== brandFilter.toLowerCase()) {
        continue;
      }
      if (yearFilter && Number(moto.year) !== Number(yearFilter)) {
        continue;
      }
      if (!unique.has(String(mId))) {
        unique.set(String(mId), {
          id: String(mId),
          label: `${moto.brand} ${moto.model} (${moto.year})${
            entry.nickname ? ` · ${entry.nickname}` : ''
          }`,
        });
      }
    }
    return Array.from(unique.values());
  }, [garage, brandFilter, yearFilter]);

  const filteredCount = useMemo(
    () => brandGroups.reduce((sum, g) => sum + g.items.length, 0),
    [brandGroups]
  );

  const defaultPlaceholder =
    placeholderLabel ||
    `Todas las motocicletas (${filteredCount} · 1988–2027)`;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {showQuickFilters && (
        <div className="grid grid-cols-2 gap-1.5">
          <select
            aria-label="Filtro rápido por marca"
            value={brandFilter}
            onChange={(e) => setBrand(e.target.value)}
            className={`ios-input font-medium text-[#18181B] ${compact ? 'py-1 text-[11px]' : 'py-1.5 text-xs'}`}
          >
            <option value="">Todas las marcas ({allBrands.length})</option>
            {allBrands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtro rápido por año"
            value={yearFilter}
            onChange={(e) => setYear(e.target.value)}
            className={`ios-input font-mono-tech text-[#18181B] ${compact ? 'py-1 text-[11px]' : 'py-1.5 text-xs'}`}
          >
            <option value="">Todos los años (1988–2027)</option>
            {allYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      )}

      <select
        value={value}
        onChange={(e) => {
          const nextId = e.target.value;
          onChange?.(nextId, nextId ? vehiclesById.get(String(nextId)) || null : null);
        }}
        aria-label={ariaLabel}
        className={`ios-input ${compact ? 'py-1.5 text-xs' : 'py-2 text-xs'}`}
      >
        <option value="">{defaultPlaceholder}</option>
        {garageEntries.length > 0 && (
          <optgroup label="Mi Garaje Personal">
            {garageEntries.map((entry) => (
              <option key={`g-${entry.id}`} value={entry.id}>
                Mi Garaje: {entry.label}
              </option>
            ))}
          </optgroup>
        )}
        {brandGroups.map((group) => (
          <optgroup key={group.brand} label={group.label}>
            {group.items.map((v) => (
              <option key={`v-${v.id}`} value={v.id}>
                {v.model} ({v.year}){v.engine_cc ? ` · ${v.engine_cc}cc` : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
