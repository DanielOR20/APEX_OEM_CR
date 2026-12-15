import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  DollarSign,
  Flame,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { extractApiError, httpClient } from '../../services/apiClient';
import { DEFAULT_WHATSAPP_NUMBER, integrationService } from '../../services/integrationService.js';
import { IosPagination, paginateItems } from '../../components/ui/IosUiControls';
import { ApexBarChartCard } from '../../components/ui/ApexCharts';

const STAGE_OPTIONS = [
  {
    value: 'nuevo',
    label: 'Nuevo',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
  },
  {
    value: 'cotizado',
    label: 'Cotizado',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    value: 'seguimiento_whatsapp',
    label: 'WhatsApp',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    value: 'postventa_horometro',
    label: 'Postventa Horómetro',
    badgeClass: 'bg-[#F3E8FF] text-[#6D28D9] border-[#6D28D9]/25',
  },
  {
    value: 'cerrado_ganado',
    label: 'Cerrado',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
];

const PRIORITY_STYLES = {
  alta: 'bg-rose-50 text-rose-700 border-rose-200',
  media: 'bg-amber-50 text-amber-700 border-amber-200',
  baja: 'bg-zinc-100 text-zinc-700 border-zinc-200',
};

const INITIAL_FORM_STATE = {
  contact_name: '',
  contact_email: '',
  contact_phone: '+506 ',
  customer_type: 'rider',
  motorcycle_summary: '',
  pipeline_stage: 'nuevo',
  priority: 'alta',
  estimated_value_usd: '250',
  next_action: '',
  notes: '',
};

function formatUsdCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

function buildWhatsAppUrl(lead) {
  const digitsOnly = String(lead?.contact_phone || '').replace(/\D/g, '');
  let waNumber = DEFAULT_WHATSAPP_NUMBER;
  if (digitsOnly.length === 8) {
    waNumber = `506${digitsOnly}`;
  } else if (digitsOnly.length >= 10) {
    waNumber = digitsOnly.startsWith('506') ? digitsOnly : `506${digitsOnly.slice(-8)}`;
  }

  const text = [
    `Hola ${lead?.contact_name || 'estimado cliente'}, te contactamos de APEX OEM CR.`,
    `Referencia técnica: ${lead?.motorcycle_summary || 'Motocicleta MX/Enduro'}.`,
    `Seguimiento OEM: ${lead?.next_action || 'Validación de repuestos originales'}.`,
    '¿Deseas que confirmemos disponibilidad y despacho en Costa Rica?',
  ].join(' ');

  return integrationService.buildWhatsAppDirectUrl({ phone: waNumber, message: text });
}

const DEFAULT_KPI = {
  pipeline_total_usd: 0,
  active_leads_count: 0,
  hourmeter_alerts_count: 0,
  closed_won_count: 0,
  closed_won_usd: 0,
  closing_rate_pct: 0,
  total_leads: 0,
  stage_counts: {},
};

export function AdminCrmTab() {
  const [leads, setLeads] = useState([]);
  const [kpi, setKpi] = useState(DEFAULT_KPI);

  const [stageFilter, setStageFilter] = useState('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const [editingNotesId, setEditingNotesId] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_FORM_STATE);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadCrmData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {};
      if (stageFilter !== 'todos') {
        params.pipeline_stage = stageFilter;
      }
      if (debouncedSearch) {
        params.q = debouncedSearch;
      }
      const { data } = await httpClient.get('/admin/crm', { params });
      const payload = data?.data ?? data;
      const nextLeads = Array.isArray(payload?.leads)
        ? payload.leads
        : Array.isArray(payload?.items)
          ? payload.items
          : [];
      setLeads(nextLeads);
      setKpi({ ...DEFAULT_KPI, ...(payload?.kpi ?? {}) });
    } catch (err) {
      const parsed = extractApiError(err);
      setErrorMsg(parsed.message || 'No se pudo cargar el embudo CRM y Postventa.');
    } finally {
      setLoading(false);
    }
  }, [stageFilter, debouncedSearch]);

  useEffect(() => {
    loadCrmData();
  }, [loadCrmData]);

  const handleSyncGarage = async () => {
    setSyncing(true);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const { data } = await httpClient.post('/admin/crm/sync-from-garage');
      const payload = data?.data ?? data;
      const syncedLeads = Array.isArray(payload?.leads)
        ? payload.leads
        : Array.isArray(payload?.created_leads)
          ? payload.created_leads
          : [];
      const syncedKpi = payload?.kpi ?? {};
      if (Object.keys(syncedKpi).length > 0) {
        setKpi((prev) => ({ ...DEFAULT_KPI, ...prev, ...syncedKpi }));
      }
      const createdCount = Number(payload?.created_count ?? syncedLeads?.length ?? 0);
      const skippedCount = Number(payload?.skipped_duplicates ?? 0);
      setFeedbackMsg(
        createdCount > 0
          ? `Sincronización completada: ${createdCount} nuevas alertas CRM detectadas desde garaje/órdenes (${skippedCount} ya registradas).`
          : `Todo al día: no se encontraron alertas pendientes sin registrar (${skippedCount} omitidas por idempotencia).`
      );
      await loadCrmData();
    } catch (err) {
      const parsed = extractApiError(err);
      setErrorMsg(parsed.message || 'Error al sincronizar alertas desde garaje y órdenes.');
    } finally {
      setSyncing(false);
    }
  };

  const handleStageChange = async (leadId, nextStage) => {
    setSavingId(leadId);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await httpClient.patch(`/admin/crm/${leadId}`, { pipeline_stage: nextStage });
      setFeedbackMsg('Etapa del embudo actualizada correctamente.');
      await loadCrmData();
    } catch (err) {
      const parsed = extractApiError(err);
      setErrorMsg(parsed.message || 'No fue posible actualizar la etapa CRM.');
    } finally {
      setSavingId(null);
    }
  };

  const handleStartEditNotes = (lead) => {
    setEditingNotesId(lead.id);
    setNotesDraft(lead.notes || '');
  };

  const handleSaveNotes = async (leadId) => {
    setSavingId(leadId);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await httpClient.patch(`/admin/crm/${leadId}`, { notes: notesDraft });
      setEditingNotesId(null);
      setFeedbackMsg('Notas de seguimiento guardadas.');
      await loadCrmData();
    } catch (err) {
      const parsed = extractApiError(err);
      setErrorMsg(parsed.message || 'No fue posible guardar las notas.');
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await httpClient.post('/admin/crm', {
        ...createForm,
        estimated_value_usd: Number(createForm.estimated_value_usd || 0),
      });
      setCreateOpen(false);
      setCreateForm(INITIAL_FORM_STATE);
      setFeedbackMsg('Nuevo seguimiento CRM creado correctamente.');
      await loadCrmData();
    } catch (err) {
      const parsed = extractApiError(err);
      setErrorMsg(parsed.message || 'No fue posible crear el seguimiento CRM.');
    } finally {
      setCreating(false);
    }
  };

  const safeLeads = Array.isArray(leads) ? leads : [];
  const crmPipelineChartData = useMemo(() => {
    if (safeLeads.length === 0) return [];
    return STAGE_OPTIONS.map((stageOpt) => {
      const matched = safeLeads.filter((item) => item?.pipeline_stage === stageOpt.value);
      const totalUsd = matched.reduce(
        (sum, item) => sum + Number(item?.estimated_value_usd || 0),
        0
      );
      return {
        stage: stageOpt.value,
        label: stageOpt.label,
        count: matched.length,
        total_usd: Math.round((totalUsd + Number.EPSILON) * 100) / 100,
      };
    });
  }, [safeLeads]);

  const pagination = paginateItems(safeLeads, currentPage, 6);
  const paged = {
    ...pagination,
    items: Array.isArray(pagination?.items)
      ? pagination.items
      : Array.isArray(pagination?.pageItems)
        ? pagination.pageItems
        : [],
  };

  return (
    <div className="flex flex-1 flex-col gap-3 pb-4">
      {/* 4 Tarjetas KPI Superiores */}
      <section className="grid shrink-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="ios-card p-4 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#52525B]">Valor Pipeline USD</span>
            <DollarSign className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : formatUsdCurrency(kpi?.pipeline_total_usd)}
          </div>
          <p className="mt-0.5 text-[11px] text-[#52525B]">
            Tasa de cierre: <strong className="font-mono-tech text-[#6D28D9]">{kpi?.closing_rate_pct ?? 0}%</strong>
          </p>
        </div>

        <div className="ios-card p-4 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#52525B]">Clientes en Seguimiento</span>
            <Users className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : kpi?.active_leads_count ?? 0}
          </div>
          <p className="mt-0.5 text-[11px] text-[#52525B]">
            Total en cartera: <strong className="font-mono-tech">{kpi?.total_leads ?? leads?.length ?? 0}</strong> registros
          </p>
        </div>

        <div className="ios-card p-4 bg-white border-[#6D28D9]/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#52525B]">Alertas Horómetro MX/Enduro</span>
            <Clock className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#6D28D9]">
            {loading ? '—' : kpi?.hourmeter_alerts_count ?? 0}
          </div>
          <p className="mt-0.5 text-[11px] text-[#52525B]">
            Motos próximas a servicio 25h / 40h+
          </p>
        </div>

        <div className="ios-card p-4 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#52525B]">Ventas Cerradas</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : kpi?.closed_won_count ?? 0}
          </div>
          <p className="mt-0.5 text-[11px] text-emerald-700 font-medium">
            {formatUsdCurrency(kpi?.closed_won_usd)} facturados OEM
          </p>
        </div>
      </section>

      {/* Gráficas Dinámicas del Embudo CRM desde oportunidades reales */}
      <section className="grid shrink-0 gap-3 lg:grid-cols-2">
        <ApexBarChartCard
          title="Embudo CRM por Etapa"
          subtitle="Conteo real de oportunidades en seguimiento MX/Enduro"
          badge={`${safeLeads.length} cargadas`}
          data={crmPipelineChartData}
          labelKey="label"
          valueKey="count"
          valueLabel="Oportunidades"
          secondaryKey="total_usd"
          secondaryLabel="Valor"
          secondaryFormat="usd"
          orientation="horizontal"
          loading={loading}
          emptyMessage="Sin oportunidades CRM para graficar."
        />

        <ApexBarChartCard
          title="Valor Pipeline por Etapa (USD)"
          subtitle="Suma estimada USD calculada desde oportunidades cargadas"
          badge={formatUsdCurrency(
            crmPipelineChartData.reduce((acc, s) => acc + Number(s.total_usd || 0), 0)
          )}
          data={crmPipelineChartData}
          labelKey="label"
          valueKey="total_usd"
          valueLabel="Pipeline"
          valueFormat="usd"
          secondaryKey="count"
          secondaryLabel="Casos"
          secondaryFormat="number"
          orientation="vertical"
          loading={loading}
          emptyMessage="Sin montos CRM en el filtro actual."
        />
      </section>

      {/* Controles, Filtros por Etapa y Acciones */}
      <section className="ios-card-lg shrink-0 p-4 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Sparkles className="h-3.5 w-3.5" />
              CRM & Postventa MX/Enduro CR
            </div>
            <h2 className="mt-1 text-base font-bold text-[#09090B]">
              Embudo Comercial, Convenios 4+1 y Alertas por Horómetro
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncGarage}
              disabled={syncing}
              className="ios-btn-secondary px-3 py-2 text-xs"
            >
              {syncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              Sincronizar Alertas de Garaje y Órdenes
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="ios-btn-primary px-3.5 py-2 text-xs"
            >
              + Nuevo Seguimiento
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-zinc-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStageFilter('todos');
                setCurrentPage(1);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                stageFilter === 'todos'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'bg-[#F5F5F7] text-[#52525B] hover:text-[#09090B]'
              }`}
            >
              Todos ({kpi?.total_leads ?? leads?.length ?? 0})
            </button>
            {STAGE_OPTIONS.map((st) => (
              <button
                key={st.value}
                type="button"
                onClick={() => {
                  setStageFilter(st.value);
                  setCurrentPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  stageFilter === st.value
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'bg-[#F5F5F7] text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {st.label} ({kpi?.stage_counts?.[st.value] ?? 0})
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar cliente, moto o kit OEM..."
              className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] py-1.5 pl-8 pr-3 text-xs text-[#09090B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {feedbackMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feedbackMsg}</span>
          </div>
        )}
      </section>

      {/* Tabla / Embudo Interactivo */}
      <section className="ios-card-lg bg-white p-4">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#52525B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#6D28D9]" />
            Cargando cartera CRM y telemetría MX/Enduro...
          </div>
        ) : (paged?.items?.length ?? 0) === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-[#F5F5F7]/70 p-8 text-center">
            <p className="text-sm font-semibold text-[#09090B]">
              Sin oportunidades para este filtro
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              Cambia la etapa seleccionada o sincroniza alertas automáticas desde garaje y órdenes.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wide text-[#71717A]">
                  <th className="pb-2.5 pr-3">Cliente / Taller</th>
                  <th className="pb-2.5 pr-3">Moto / Referencia</th>
                  <th className="pb-2.5 pr-3">Etapa Embudo</th>
                  <th className="pb-2.5 pr-3">Valor Est.</th>
                  <th className="pb-2.5 pr-3">Próxima Acción y Notas</th>
                  <th className="pb-2.5 text-right">Contacto Directo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(paged?.items || []).map((lead) => {
                  const stageMeta =
                    STAGE_OPTIONS.find((s) => s.value === lead.pipeline_stage) ||
                    STAGE_OPTIONS[0];
                  const isEditingNotes = editingNotesId === lead.id;
                  const isSavingThis = savingId === lead.id;

                  return (
                    <tr key={lead.id} className="align-top transition hover:bg-[#F5F5F7]/60">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5 font-semibold text-[#09090B]">
                          {lead.customer_type === 'workshop' ? (
                            <Wrench className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                          ) : (
                            <Flame className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                          )}
                          <span>{lead.contact_name}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#52525B]">
                          {lead.customer_type === 'workshop' ? 'Taller Aliado B2B' : 'Piloto MX/Enduro'}
                          {lead.contact_phone ? ` · ${lead.contact_phone}` : ''}
                        </div>
                        {lead.contact_email && (
                          <div className="font-mono-tech text-[10px] text-[#71717A]">
                            {lead.contact_email}
                          </div>
                        )}
                      </td>

                      <td className="py-3 pr-3 max-w-[210px]">
                        <div className="font-medium text-[#09090B]">
                          {lead.motorcycle_summary}
                        </div>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            PRIORITY_STYLES[lead.priority] || PRIORITY_STYLES.media
                          }`}
                        >
                          Prioridad {lead.priority}
                        </span>
                      </td>

                      <td className="py-3 pr-3">
                        <select
                          aria-label={`Etapa de ${lead.contact_name}`}
                          value={lead.pipeline_stage}
                          disabled={isSavingThis}
                          onChange={(e) => handleStageChange(lead.id, e.target.value)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold focus:border-[#6D28D9] focus:outline-none ${stageMeta.badgeClass}`}
                        >
                          {STAGE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="font-mono-tech font-bold text-[#09090B]">
                          {formatUsdCurrency(lead.estimated_value_usd)}
                        </span>
                      </td>

                      <td className="py-3 pr-3 max-w-[290px]">
                        <div className="font-medium text-[#18181B]">{lead.next_action}</div>

                        {isEditingNotes ? (
                          <div className="mt-1.5 space-y-1.5">
                            <textarea
                              rows={2}
                              value={notesDraft}
                              onChange={(e) => setNotesDraft(e.target.value)}
                              className="w-full rounded-xl border border-[#6D28D9]/40 bg-white p-2 text-[11px] text-[#09090B] focus:border-[#6D28D9] focus:outline-none"
                              placeholder="Registrar bitácora técnica o respuesta del cliente..."
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => handleSaveNotes(lead.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#5B21B6]"
                              >
                                <Save className="h-3 w-3" />
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNotesId(null)}
                                className="rounded-lg bg-zinc-100 px-2 py-1 text-[11px] font-medium text-[#52525B] hover:bg-zinc-200"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1 flex items-start justify-between gap-2">
                            <p className="text-[11px] leading-snug text-[#52525B]">
                              {lead.notes || 'Sin notas registradas aún.'}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleStartEditNotes(lead)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]/60"
                              title="Editar notas"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              Nota
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3 text-right whitespace-nowrap">
                        <a
                          href={buildWhatsAppUrl(lead)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {(paged?.totalPages ?? 1) > 1 && (
          <div className="mt-4 border-t border-zinc-100 pt-3">
            <IosPagination
              currentPage={paged?.currentPage ?? currentPage}
              totalPages={paged?.totalPages ?? 1}
              totalItems={paged?.totalItems ?? safeLeads?.length ?? 0}
              itemLabel="seguimientos"
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </section>

      {/* Modal Nuevo Seguimiento Manual */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm">
          <div className="ios-card-lg w-full max-w-lg bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                  Alta Manual CRM
                </span>
                <h3 className="text-base font-bold text-[#09090B]">
                  Nuevo Seguimiento MX/Enduro o Taller
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-[#71717A] hover:bg-zinc-100 hover:text-[#09090B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">
                    Nombre del Piloto o Taller *
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.contact_name}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, contact_name: e.target.value }))
                    }
                    placeholder="Ej. Luis Fernando Rojas"
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">
                    Tipo de Cliente
                  </label>
                  <select
                    value={createForm.customer_type}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, customer_type: e.target.value }))
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  >
                    <option value="rider">Piloto / Rider</option>
                    <option value="workshop">Taller Colaborador B2B</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">
                    Teléfono WhatsApp CR
                  </label>
                  <input
                    type="text"
                    value={createForm.contact_phone}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, contact_phone: e.target.value }))
                    }
                    placeholder="+506 8888-0000"
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    value={createForm.contact_email}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, contact_email: e.target.value }))
                    }
                    placeholder="piloto@correo.cr"
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#18181B]">
                  Motocicleta / Flota y Horómetro *
                </label>
                <input
                  type="text"
                  required
                  value={createForm.motorcycle_summary}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, motorcycle_summary: e.target.value }))
                  }
                  placeholder="Ej. Yamaha YZ450F (2024) · 42h motor"
                  className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">Etapa</label>
                  <select
                    value={createForm.pipeline_stage}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, pipeline_stage: e.target.value }))
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-2.5 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  >
                    {STAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">Prioridad</label>
                  <select
                    value={createForm.priority}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, priority: e.target.value }))
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-2.5 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Media</option>
                    <option value="baja">Baja</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#18181B]">
                    Valor Estimado (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={createForm.estimated_value_usd}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, estimated_value_usd: e.target.value }))
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 font-mono-tech text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#18181B]">
                  Próxima Acción Comercial / Técnica *
                </label>
                <input
                  type="text"
                  required
                  value={createForm.next_action}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, next_action: e.target.value }))
                  }
                  placeholder="Ej. Cotizar Kit Top-End 40h OEM y confirmar envío a Alajuela"
                  className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#18181B]">Notas</label>
                <textarea
                  rows={2}
                  value={createForm.notes}
                  onChange={(e) => setCreateForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Contexto técnico, códigos OEM o fecha de próximo servicio..."
                  className="w-full rounded-xl border border-zinc-200 bg-[#F5F5F7] px-3 py-2 text-[#09090B] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="ios-btn-secondary px-4 py-2 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="ios-btn-primary px-4 py-2 text-xs"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Guardar Seguimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminCrmTab;
