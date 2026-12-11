import { AlertTriangle, CheckCircle2, Cpu, ShieldAlert, Sparkles } from 'lucide-react';

const PRIORITY_STYLES = {
  critica: {
    pill: 'border-red-300 bg-red-50 text-red-800',
    label: 'Prioridad Crítica',
  },
  alta: {
    pill: 'border-amber-300 bg-amber-50 text-amber-800',
    label: 'Prioridad Alta',
  },
  media: {
    pill: 'border-[#DDD6FE] bg-[#F3E8FF] text-[#6D28D9]',
    label: 'Prioridad Media',
  },
  baja: {
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    label: 'Prioridad Baja',
  },
};

export function AiDecisionCard({
  decision,
  actionApplied = null,
  executionMode = '',
  title = 'Decisión Estructurada del Motor IA',
  className = '',
}) {
  if (!decision || typeof decision !== 'object') return null;

  const priorityKey = String(decision.prioridad || 'media').toLowerCase();
  const priorityStyle = PRIORITY_STYLES[priorityKey] || PRIORITY_STYLES.media;
  const confidencePct = Number.isFinite(Number(decision.confianza))
    ? Math.round(Number(decision.confianza) * 100)
    : null;
  const recommendations = Array.isArray(decision.recomendaciones_accionables)
    ? decision.recomendaciones_accionables
    : [];
  const alertCreated = Boolean(
    actionApplied?.persisted && actionApplied?.type === 'PRIORITY_ALERT_CREATED'
  );

  return (
    <div
      className={`rounded-2xl border border-[#DDD6FE] bg-white p-3.5 text-xs space-y-2.5 shadow-sm ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-bold text-[#6D28D9]">
            <Cpu className="h-3 w-3" />
            {title}
          </span>
          {executionMode && (
            <span className="font-mono-tech rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] text-[#52525B]">
              {executionMode}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${priorityStyle.pill}`}
          >
            {(priorityKey === 'alta' || priorityKey === 'critica') && (
              <AlertTriangle className="h-3 w-3" />
            )}
            {priorityStyle.label}
          </span>
          {confidencePct !== null && (
            <span className="font-mono-tech rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-bold text-[#09090B]">
              Confianza {confidencePct}%
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2">
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#71717A]">
            Clasificación
          </span>
          <span className="font-mono-tech font-bold text-[#09090B]">
            {decision.clasificacion || 'consulta_tecnica_oem'}
          </span>
        </div>

        {alertCreated ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900">
            <ShieldAlert className="h-3 w-3 text-amber-700" />
            Alerta AuditLog #{actionApplied.alert_id ?? 'Registrada'} (PRIORITY_ALERT_CREATED)
          </span>
        ) : actionApplied?.type ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#52525B]">
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            Estado sistema: {actionApplied.type}
          </span>
        ) : null}
      </div>

      {decision.analisis_tecnico && (
        <p className="leading-relaxed text-[#18181B]">{decision.analisis_tecnico}</p>
      )}

      {recommendations.length > 0 && (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#6D28D9]">
            <Sparkles className="h-3 w-3" />
            Recomendaciones accionables
          </span>
          <ul className="space-y-1 pl-1">
            {recommendations.map((rec, idx) => (
              <li key={idx} className="flex items-start gap-1.5 text-[11px] text-[#18181B]">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default AiDecisionCard;
