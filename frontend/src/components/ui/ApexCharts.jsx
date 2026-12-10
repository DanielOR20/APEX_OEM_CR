import { useMemo, useState } from 'react';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';

export const APEX_CHART_PALETTE = [
  '#6D28D9',
  '#059669',
  '#0284C7',
  '#D97706',
  '#18181B',
  '#9333EA',
  '#0D9488',
  '#DC2626',
];

export function formatChartMetric(value, format = 'number') {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '0';
  if (typeof format === 'function') return format(num);

  switch (format) {
    case 'usd':
      return `$${num.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    case 'crc':
      return `₡${Math.round(num).toLocaleString('es-CR')}`;
    case 'pct':
      return `${Math.round(num)}%`;
    default:
      return Number.isInteger(num)
        ? num.toLocaleString('es-CR')
        : num.toLocaleString('es-CR', { maximumFractionDigits: 1 });
  }
}

function truncateText(text = '', maxLen = 20) {
  const str = String(text || '').trim();
  if (str.length <= maxLen) return str;
  return `${str.slice(0, Math.max(1, maxLen - 1))}…`;
}

function ChartCardShell({
  title,
  subtitle,
  badge,
  icon: Icon,
  headerRight = null,
  loading = false,
  isEmpty = false,
  emptyMessage = 'Sin registros disponibles todavía.',
  children,
}) {
  return (
    <article className="ios-card-lg flex flex-col justify-between gap-3 bg-white p-4 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {Icon && (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F3E8FF] text-[#6D28D9]">
                <Icon className="h-3.5 w-3.5" />
              </span>
            )}
            <h3 className="text-sm font-bold text-[#09090B] truncate">{title}</h3>
            {badge && (
              <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-0.5 text-[11px] text-[#52525B]">{subtitle}</p>}
        </div>
        {headerRight}
      </div>

      {loading ? (
        <div className="flex h-44 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 text-xs text-[#52525B]">
          Cargando métricas reales...
        </div>
      ) : isEmpty ? (
        <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4D8] bg-[#F5F5F7]/60 p-4 text-center text-xs text-[#52525B]">
          <span>{emptyMessage}</span>
        </div>
      ) : (
        children
      )}
    </article>
  );
}

/**
 * Gráfico de barras SVG responsivo (vertical u horizontal) con tooltips interactivos.
 */
export function ApexBarChartCard({
  title,
  subtitle = '',
  badge = '',
  data = [],
  labelKey = 'label',
  valueKey = 'count',
  valueLabel = 'Valor',
  valueFormat = 'number',
  secondaryKey = null,
  secondaryLabel = '',
  secondaryFormat = 'usd',
  orientation = 'horizontal',
  colorByItem = null,
  maxValue = null,
  loading = false,
  emptyMessage = 'Sin registros reales en MySQL todavía.',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const items = useMemo(() => {
    return (Array.isArray(data) ? data : []).map((raw, index) => {
      const val = Math.max(0, Number(raw?.[valueKey] ?? 0));
      const color =
        typeof colorByItem === 'function'
          ? colorByItem(raw, index)
          : APEX_CHART_PALETTE[index % APEX_CHART_PALETTE.length];
      return {
        raw,
        index,
        label: String(raw?.[labelKey] ?? `Item ${index + 1}`),
        value: Number.isFinite(val) ? val : 0,
        secondaryValue:
          secondaryKey && raw?.[secondaryKey] !== undefined && raw?.[secondaryKey] !== null
            ? Number(raw[secondaryKey])
            : null,
        color,
      };
    });
  }, [data, labelKey, valueKey, secondaryKey, colorByItem]);

  const computedMax = useMemo(() => {
    if (typeof maxValue === 'number' && maxValue > 0) return maxValue;
    const peak = items.reduce((m, item) => Math.max(m, item.value), 0);
    return peak > 0 ? peak : 1;
  }, [items, maxValue]);

  const hoveredItem = hoveredIdx !== null ? items[hoveredIdx] || null : null;

  return (
    <ChartCardShell
      title={title}
      subtitle={subtitle}
      badge={badge}
      icon={BarChart3}
      loading={loading}
      isEmpty={items.length === 0}
      emptyMessage={emptyMessage}
      headerRight={
        hoveredItem ? (
          <div className="rounded-lg border border-[#6D28D9]/25 bg-[#F3E8FF]/70 px-2.5 py-1 text-right font-mono-tech text-[10px]">
            <div className="font-bold text-[#09090B] max-w-[180px] truncate">{hoveredItem.label}</div>
            <div className="text-[#6D28D9]">
              {valueLabel}: <strong>{formatChartMetric(hoveredItem.value, valueFormat)}</strong>
              {hoveredItem.secondaryValue !== null
                ? ` · ${secondaryLabel || ''} ${formatChartMetric(hoveredItem.secondaryValue, secondaryFormat)}`
                : ''}
            </div>
          </div>
        ) : null
      }
    >
      <div className="relative w-full">
        {orientation === 'vertical' ? (
          <svg
            viewBox="0 0 540 205"
            className="h-48 w-full overflow-visible select-none"
            role="img"
            aria-label={title}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const y = 158 - step * 128;
              return (
                <g key={step}>
                  <line
                    x1="44"
                    x2="528"
                    y1={y}
                    y2={y}
                    stroke="#E5E7EB"
                    strokeDasharray={step === 0 ? undefined : '3 3'}
                    strokeWidth="1"
                  />
                  <text
                    x="38"
                    y={y + 3}
                    textAnchor="end"
                    fill="#71717A"
                    fontSize="9"
                    fontFamily="ui-monospace, monospace"
                  >
                    {formatChartMetric(computedMax * step, valueFormat)}
                  </text>
                </g>
              );
            })}

            {items.map((item, idx) => {
              const plotW = 476;
              const slotW = plotW / Math.max(1, items.length);
              const barW = Math.min(44, Math.max(16, slotW * 0.56));
              const x = 48 + idx * slotW + (slotW - barW) / 2;
              const barH = Math.max(item.value > 0 ? 4 : 0, (item.value / computedMax) * 128);
              const y = 158 - barH;
              const isActive = hoveredIdx === idx;

              return (
                <g
                  key={`${item.label}-${idx}`}
                  className="cursor-pointer transition-opacity"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(idx)}
                  tabIndex={0}
                >
                  <rect
                    x={x}
                    y={30}
                    width={barW}
                    height={128}
                    rx="6"
                    fill="#F5F5F7"
                    opacity={isActive ? 1 : 0.65}
                  />
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx="6"
                    fill={item.color}
                    opacity={hoveredIdx === null || isActive ? 1 : 0.45}
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 5}
                    textAnchor="middle"
                    fill="#09090B"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    {formatChartMetric(item.value, valueFormat)}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={176}
                    textAnchor="middle"
                    fill={isActive ? '#6D28D9' : '#52525B'}
                    fontSize="9.5"
                    fontWeight={isActive ? '700' : '500'}
                  >
                    {truncateText(item.label, items.length > 5 ? 11 : 15)}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <svg
            viewBox={`0 0 540 ${Math.max(120, items.length * 32 + 12)}`}
            className="w-full overflow-visible select-none"
            style={{ maxHeight: '230px' }}
            role="img"
            aria-label={title}
          >
            {items.map((item, idx) => {
              const y = idx * 32 + 8;
              const trackX = 166;
              const trackW = 282;
              const ratio = Math.min(1, item.value / computedMax);
              const fillW = item.value > 0 ? Math.max(6, ratio * trackW) : 0;
              const isActive = hoveredIdx === idx;

              return (
                <g
                  key={`${item.label}-${idx}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(idx)}
                  tabIndex={0}
                >
                  <rect
                    x="0"
                    y={y - 2}
                    width="540"
                    height="26"
                    rx="8"
                    fill={isActive ? '#F5F3FF' : 'transparent'}
                  />
                  <text
                    x="4"
                    y={y + 14}
                    fill={isActive ? '#6D28D9' : '#18181B'}
                    fontSize="10.5"
                    fontWeight={isActive ? '700' : '600'}
                  >
                    {truncateText(item.label, 24)}
                  </text>
                  <rect
                    x={trackX}
                    y={y + 4}
                    width={trackW}
                    height="12"
                    rx="6"
                    fill="#F3F4F6"
                  />
                  <rect
                    x={trackX}
                    y={y + 4}
                    width={fillW}
                    height="12"
                    rx="6"
                    fill={item.color}
                    opacity={hoveredIdx === null || isActive ? 1 : 0.45}
                  />
                  <text
                    x="534"
                    y={y + 14}
                    textAnchor="end"
                    fill="#09090B"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    {formatChartMetric(item.value, valueFormat)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </ChartCardShell>
  );
}

/**
 * Gráfico de dona SVG interactivo con porcentaje central y leyenda con conteos reales.
 */
export function ApexDonutChartCard({
  title,
  subtitle = '',
  badge = '',
  data = [],
  labelKey = 'label',
  valueKey = 'count',
  valueFormat = 'number',
  centerLabel = 'Total',
  colorByItem = null,
  loading = false,
  emptyMessage = 'Sin distribución registrada todavía.',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const slices = useMemo(() => {
    const rawItems = Array.isArray(data) ? data : [];
    const total = rawItems.reduce((sum, item) => sum + Math.max(0, Number(item?.[valueKey] ?? 0)), 0);
    if (total <= 0) return { items: [], total: 0 };

    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    const mapped = rawItems.map((raw, idx) => {
      const value = Math.max(0, Number(raw?.[valueKey] ?? 0));
      const pct = total > 0 ? (value / total) * 100 : 0;
      const arcLength = (value / total) * circumference;
      const offset = -cumulative;
      cumulative += arcLength;
      const color =
        typeof colorByItem === 'function'
          ? colorByItem(raw, idx)
          : APEX_CHART_PALETTE[idx % APEX_CHART_PALETTE.length];

      return {
        index: idx,
        label: String(raw?.[labelKey] ?? `Categoría ${idx + 1}`),
        value,
        pct,
        arcLength,
        offset,
        circumference,
        radius,
        color,
      };
    });

    return { items: mapped, total };
  }, [data, labelKey, valueKey, colorByItem]);

  const activeSlice =
    hoveredIdx !== null ? slices.items[hoveredIdx] || null : slices.items[0] || null;
  const centerPct = activeSlice ? Math.round(activeSlice.pct) : 0;

  return (
    <ChartCardShell
      title={title}
      subtitle={subtitle}
      badge={badge}
      icon={PieChart}
      loading={loading}
      isEmpty={slices.items.length === 0 || slices.total === 0}
      emptyMessage={emptyMessage}
      headerRight={
        slices.total > 0 ? (
          <span className="font-mono-tech text-[11px] font-bold text-[#09090B]">
            {centerLabel}: {formatChartMetric(slices.total, valueFormat)}
          </span>
        ) : null
      }
    >
      <div className="grid items-center gap-3 sm:grid-cols-12">
        <div className="flex items-center justify-center sm:col-span-5">
          <svg
            viewBox="0 0 160 160"
            className="h-40 w-40 select-none"
            role="img"
            aria-label={title}
          >
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="#F3F4F6"
              strokeWidth="20"
            />
            <g transform="rotate(-90 80 80)">
              {slices.items.map((slice) => {
                const isActive = hoveredIdx === slice.index;
                return (
                  <circle
                    key={`${slice.label}-${slice.index}`}
                    cx="80"
                    cy="80"
                    r={slice.radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isActive ? 24 : 20}
                    strokeDasharray={`${slice.arcLength} ${slice.circumference}`}
                    strokeDashoffset={slice.offset}
                    opacity={hoveredIdx === null || isActive ? 1 : 0.42}
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHoveredIdx(slice.index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                );
              })}
            </g>
            <text
              x="80"
              y="76"
              textAnchor="middle"
              fill="#09090B"
              fontSize="20"
              fontWeight="800"
              fontFamily="ui-monospace, monospace"
            >
              {centerPct}%
            </text>
            <text
              x="80"
              y="93"
              textAnchor="middle"
              fill="#52525B"
              fontSize="9.5"
              fontWeight="600"
            >
              {truncateText(activeSlice?.label || centerLabel, 14)}
            </text>
          </svg>
        </div>

        <div className="space-y-1.5 sm:col-span-7 max-h-40 overflow-y-auto apple-scroll pr-1">
          {slices.items.map((slice) => {
            const isActive = hoveredIdx === slice.index;
            return (
              <div
                key={`${slice.label}-legend-${slice.index}`}
                onMouseEnter={() => setHoveredIdx(slice.index)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                  isActive
                    ? 'border-[#6D28D9]/40 bg-[#F5F3FF]'
                    : 'border-[#E5E7EB] bg-[#F5F5F7]/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate font-medium text-[#09090B]">{slice.label}</span>
                </div>
                <div className="shrink-0 font-mono-tech text-[11px] font-bold text-[#09090B]">
                  {formatChartMetric(slice.value, valueFormat)}{' '}
                  <span className="font-normal text-[#52525B]">({Math.round(slice.pct)}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ChartCardShell>
  );
}

/**
 * Gráfico SVG de línea y área para series temporales reales con tooltip interactivo.
 */
export function ApexTrendLineChartCard({
  title,
  subtitle = '',
  badge = '',
  data = [],
  labelKey = 'label',
  valueKey = 'count',
  valueLabel = 'Registros',
  valueFormat = 'number',
  secondaryKey = null,
  secondaryLabel = '',
  secondaryFormat = 'usd',
  color = '#6D28D9',
  loading = false,
  emptyMessage = 'Sin tendencia temporal registrada todavía.',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const gradientId = useMemo(
    () => `apex-area-${String(title || 'chart').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}-${valueKey}`,
    [title, valueKey]
  );

  const series = useMemo(() => {
    const raw = Array.isArray(data) ? data : [];
    const points = raw.map((item, idx) => ({
      index: idx,
      label: String(item?.[labelKey] ?? item?.date ?? `#${idx + 1}`),
      fullDate: item?.date || item?.[labelKey] || '',
      value: Math.max(0, Number(item?.[valueKey] ?? 0)),
      secondaryValue:
        secondaryKey && item?.[secondaryKey] !== undefined && item?.[secondaryKey] !== null
          ? Number(item[secondaryKey])
          : null,
    }));

    const maxVal = points.reduce((m, p) => Math.max(m, p.value), 0);
    const safeMax = maxVal > 0 ? maxVal : 1;

    const plotLeft = 44;
    const plotRight = 524;
    const plotTop = 20;
    const plotBottom = 152;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? plotLeft + plotW / 2
          : plotLeft + (idx / (points.length - 1)) * plotW;
      const y = plotBottom - (p.value / safeMax) * plotH;
      return { ...p, x, y };
    });

    const linePath = coords
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${plotBottom} L ${coords[0].x.toFixed(
            1
          )} ${plotBottom} Z`
        : '';

    let variationLabel = null;
    let variationPositive = true;
    if (points.length >= 2) {
      const first = points[0].value;
      const last = points[points.length - 1].value;
      if (first > 0) {
        const diffPct = Math.round(((last - first) / first) * 100);
        variationPositive = diffPct >= 0;
        variationLabel = `${diffPct >= 0 ? '+' : ''}${diffPct}% vs inicio`;
      } else if (last > 0) {
        variationPositive = true;
        variationLabel = `+${formatChartMetric(last, valueFormat)} reciente`;
      } else {
        variationLabel = '0% variación';
      }
    }

    return {
      coords,
      linePath,
      areaPath,
      safeMax,
      plotLeft,
      plotRight,
      plotTop,
      plotBottom,
      variationLabel,
      variationPositive,
    };
  }, [data, labelKey, valueKey, secondaryKey, valueFormat]);

  const activePoint =
    hoveredIdx !== null ? series.coords[hoveredIdx] || null : null;

  return (
    <ChartCardShell
      title={title}
      subtitle={subtitle}
      badge={badge}
      icon={TrendingUp}
      loading={loading}
      isEmpty={series.coords.length === 0}
      emptyMessage={emptyMessage}
      headerRight={
        <div className="flex items-center gap-2">
          {activePoint ? (
            <div className="rounded-lg border border-[#6D28D9]/25 bg-[#F3E8FF]/70 px-2.5 py-1 text-right font-mono-tech text-[10px]">
              <div className="font-bold text-[#09090B]">{activePoint.fullDate || activePoint.label}</div>
              <div className="text-[#6D28D9]">
                {valueLabel}: <strong>{formatChartMetric(activePoint.value, valueFormat)}</strong>
                {activePoint.secondaryValue !== null
                  ? ` · ${secondaryLabel || ''} ${formatChartMetric(activePoint.secondaryValue, secondaryFormat)}`
                  : ''}
              </div>
            </div>
          ) : (
            series.variationLabel && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                  series.variationPositive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {series.variationLabel}
              </span>
            )
          )}
        </div>
      }
    >
      <svg
        viewBox="0 0 540 185"
        className="h-44 w-full overflow-visible select-none"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((step) => {
          const y = series.plotBottom - step * (series.plotBottom - series.plotTop);
          return (
            <g key={step}>
              <line
                x1={series.plotLeft}
                x2={series.plotRight}
                y1={y}
                y2={y}
                stroke="#E5E7EB"
                strokeDasharray={step === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text
                x={series.plotLeft - 6}
                y={y + 3}
                textAnchor="end"
                fill="#71717A"
                fontSize="9"
                fontFamily="ui-monospace, monospace"
              >
                {formatChartMetric(series.safeMax * step, valueFormat)}
              </text>
            </g>
          );
        })}

        {series.coords.length >= 2 && (
          <>
            <path d={series.areaPath} fill={`url(#${gradientId})`} />
            <path
              d={series.linePath}
              fill="none"
              stroke={color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={series.plotTop}
            y2={series.plotBottom}
            stroke={color}
            strokeDasharray="3 3"
            strokeOpacity="0.55"
            strokeWidth="1.25"
          />
        )}

        {series.coords.map((pt, idx) => {
          const isActive = hoveredIdx === idx;
          const showLabel =
            series.coords.length <= 7 ||
            idx === 0 ||
            idx === series.coords.length - 1 ||
            idx % Math.ceil(series.coords.length / 6) === 0;

          return (
            <g
              key={`${pt.label}-${idx}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isActive ? 5.5 : 3.5}
                fill={isActive ? '#FFFFFF' : color}
                stroke={color}
                strokeWidth={isActive ? 2.5 : 1.5}
              />
              {showLabel && (
                <text
                  x={pt.x}
                  y={172}
                  textAnchor="middle"
                  fill={isActive ? '#6D28D9' : '#52525B'}
                  fontSize="9.5"
                  fontFamily="ui-monospace, monospace"
                  fontWeight={isActive ? '700' : '500'}
                >
                  {truncateText(pt.label, 10)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </ChartCardShell>
  );
}
