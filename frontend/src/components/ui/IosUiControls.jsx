import { ChevronLeft, ChevronRight, X } from 'lucide-react';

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

export function IosPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  itemLabel = 'registros',
  onPageChange,
  className = '',
}) {
  if (totalItems === 0 && totalPages <= 1) return null;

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
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:border-[#6D28D9]/40 disabled:cursor-not-allowed disabled:opacity-45 transition"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Anterior
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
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
}
