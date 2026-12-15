import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Bot,
  Check,
  Copy,
  ExternalLink,
  FileBarChart2,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { catalogService } from '../services/catalogService.js';
import { paymentAndLoyaltyService } from '../services/paymentAndLoyaltyService.js';
import {
  DEFAULT_WHATSAPP_NUMBER,
  integrationService,
} from '../services/integrationService.js';

const ROLE_UI_PROFILES = {
  comprador: {
    title: 'Asistente Técnico APEX',
    sidebarLabel: 'Asistente Comprador',
    badge: 'Comprador OEM',
    subtitle: 'Catálogo OEM · Garaje · BCCR e Importación',
    greeting:
      'Hola, soy el Asistente Técnico APEX. Pregúntame por compatibilidad OEM con tu motocicleta, cotización aduanal con IVA 13% y BCCR, diagnóstico por horómetro o estado de tus órdenes.',
    placeholder: 'Ej: ¿Calza este repuesto en mi moto? o ¿Cuál es el total con BCCR?',
    quickPrompts: [
      {
        label: 'Compatibilidad OEM',
        prompt: '¿Qué repuestos OEM compatibles y torque de montaje aplican para mi moto del garaje?',
      },
      {
        label: 'Cotizar BCCR + IVA',
        prompt: 'Calcula con tipo de cambio BCCR, IVA 13% y arancel una importación OEM a la GAM.',
      },
      {
        label: 'Horómetro y mantenimiento',
        prompt: '¿Qué servicio y repuestos OEM me recomiendas según las horas actuales de mi moto?',
      },
      {
        label: 'Estado de pedidos',
        prompt: '¿Cuál es el estado actual y tracking de mis pedidos activos?',
      },
    ],
    defaultLinks: [
      { label: 'Catálogo OEM', path: '/comprador/catalogo' },
      { label: 'Mi Garaje', path: '/comprador/garaje' },
      { label: 'Visor 3D', path: '/comprador/visor-3d' },
      { label: 'Mis Órdenes', path: '/comprador/ordenes' },
    ],
  },
  colaborador: {
    title: 'Asistente Operativo Taller',
    sidebarLabel: 'Asistente Taller',
    badge: 'Taller Afiliado',
    subtitle: 'Solicitudes · Órdenes · Stock Bajo · 4=1',
    greeting:
      'Hola, soy tu Asistente de Taller CR. Consulta tus solicitudes abiertas por cotizar, órdenes en preparación, alertas de inventario bajo (<=3 uds) y vouchers de lealtad 4=1.',
    placeholder: 'Ej: ¿Qué solicitudes abiertas o ítems con stock bajo tengo hoy?',
    quickPrompts: [
      {
        label: 'Solicitudes abiertas',
        prompt: '¿Cuántas solicitudes abiertas de clientes tengo pendientes por cotizar?',
      },
      {
        label: 'Órdenes del taller',
        prompt: 'Resume mis órdenes en preparación, despacho o pendientes de entrega.',
      },
      {
        label: 'Alertas stock bajo',
        prompt: '¿Qué repuestos de mi inventario tienen stock bajo o moderación pendiente?',
      },
      {
        label: 'Vouchers 4=1',
        prompt: 'Muéstrame el estado de vouchers 4=1 emitidos y pendientes en mi taller.',
      },
    ],
    defaultLinks: [
      { label: 'Panel Taller', path: '/taller' },
      { label: 'Cotizaciones', path: '/taller/cotizaciones' },
      { label: 'Inventario OEM', path: '/taller/inventario' },
      { label: 'Pedidos', path: '/taller/pedidos' },
      { label: 'Lealtad 4=1', path: '/taller/lealtad' },
    ],
  },
  admin: {
    title: 'Copiloto Admin APEX',
    sidebarLabel: 'Copiloto Admin',
    badge: 'Administrador',
    subtitle: 'Reporte Diario · Moderación · IA · AuditLog',
    greeting:
      'Hola Administrador. Genera el Reporte Diario Ejecutivo en 1 clic o consulta talleres pendientes de aprobación, telemetría de agentes IA, órdenes hoy y bitácora AuditLog.',
    placeholder: 'Ej: Dame el reporte diario ejecutivo o talleres pendientes de aprobar...',
    quickPrompts: [
      {
        label: 'Talleres pendientes',
        prompt: '¿Cuántos talleres e ítems de inventario están pendientes de moderación?',
      },
      {
        label: 'Métricas y errores IA',
        prompt: 'Resumen de ejecuciones de agentes IA hoy, errores y bloqueos.',
      },
      {
        label: 'Bitácora AuditLog',
        prompt: 'Muéstrame los últimos eventos recientes en AuditLog.',
      },
      {
        label: 'Resumen operativo hoy',
        prompt: 'Dame el reporte diario ejecutivo completo con órdenes y tipo de cambio BCCR.',
      },
    ],
    defaultLinks: [
      { label: 'Dashboard Admin', path: '/admin' },
      { label: 'Moderación', path: '/admin/moderacion' },
      { label: 'Operaciones', path: '/admin/operaciones' },
      { label: 'Métricas IA', path: '/admin/ai-metrics' },
      { label: 'Agentes IA', path: '/ia' },
    ],
  },
  auditor: {
    title: 'Copiloto Auditoría APEX',
    sidebarLabel: 'Auditoría Lectura',
    badge: 'Solo Lectura',
    subtitle: 'Ley 8968 · Trazabilidad · Métricas IA',
    greeting:
      'Hola Auditor (modo Solo Lectura). Puedes consultar el Reporte Diario Ejecutivo, revisar la bitácora inmutable AuditLog, moderación pendiente o errores de agentes IA.',
    placeholder: 'Ej: Muéstrame el reporte diario o eventos recientes de AuditLog...',
    quickPrompts: [
      {
        label: 'Bitácora AuditLog',
        prompt: 'Muéstrame los últimos eventos en AuditLog y cumplimiento Ley 8968.',
      },
      {
        label: 'Incidentes y logs IA',
        prompt: 'Resumen de ejecuciones IA, errores, fallbacks y bloqueos por política.',
      },
      {
        label: 'Cola de moderación',
        prompt: '¿Cuántos talleres o ítems de inventario siguen pendientes de revisión?',
      },
    ],
    defaultLinks: [
      { label: 'Panel Auditoría', path: '/auditor' },
      { label: 'Métricas IA', path: '/admin/ai-metrics' },
      { label: 'Centro de Agentes', path: '/ia' },
    ],
  },
};

export function getRoleAssistantMeta(role) {
  return ROLE_UI_PROFILES[role] || ROLE_UI_PROFILES.comprador;
}

function createInitialGreetingMessage(role) {
  const profile = getRoleAssistantMeta(role);
  return {
    id: `init-${role || 'guest'}`,
    sender: 'assistant',
    agentName: profile.title,
    text: profile.greeting,
    actionLinks: profile.defaultLinks,
    sources: [],
    dailyReport: null,
  };
}

function DailyReportSummaryCard({ report, onCopy, copied }) {
  const kpis = report?.kpis;
  if (!kpis) return null;

  return (
    <div className="mt-2.5 rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] p-2.5 text-[#09090B]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-bold uppercase tracking-wide text-[#6D28D9]">
          <FileBarChart2 className="h-3.5 w-3.5" />
          Corte Ejecutivo en Vivo
        </span>
        <button
          type="button"
          onClick={() => onCopy(report.report_text)}
          className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9] transition hover:bg-[#F3E8FF]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              Copiado
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copiar reporte
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        <div className="rounded-lg bg-white/90 px-2 py-1.5 border border-[#E5E7EB]">
          <p className="text-[10px] text-[#71717A]">Órdenes hoy</p>
          <p className="font-mono-tech font-bold text-[#09090B]">
            {kpis.orders_today} · ${Number(kpis.orders_today_usd || 0).toFixed(0)}
          </p>
        </div>
        <div className="rounded-lg bg-white/90 px-2 py-1.5 border border-[#E5E7EB]">
          <p className="text-[10px] text-[#71717A]">Talleres / Inv. pend.</p>
          <p className="font-mono-tech font-bold text-[#09090B]">
            {kpis.pending_workshops} / {kpis.pending_inventory}
          </p>
        </div>
        <div className="rounded-lg bg-white/90 px-2 py-1.5 border border-[#E5E7EB]">
          <p className="text-[10px] text-[#71717A]">Solicitudes abiertas</p>
          <p className="font-mono-tech font-bold text-[#09090B]">{kpis.open_part_requests}</p>
        </div>
        <div className="rounded-lg bg-white/90 px-2 py-1.5 border border-[#E5E7EB]">
          <p className="text-[10px] text-[#71717A]">IA hoy / Errores</p>
          <p className="font-mono-tech font-bold text-[#09090B]">
            {kpis.ai_executions_today} / {kpis.ai_errors_or_blocked_today}
          </p>
        </div>
      </div>

      <p className="mt-1.5 font-mono-tech text-[10px] text-[#52525B]">
        BCCR Venta: ₡{Number(kpis.bccr_sell_rate || 0).toFixed(2)} · Compra: ₡
        {Number(kpis.bccr_buy_rate || 0).toFixed(2)}
      </p>
    </div>
  );
}

export function RoleAssistantWidget({ open: controlledOpen, onOpenChange }) {
  const { user, isAuthenticated } = useAuth();
  const role = user?.role || 'comprador';
  const profile = useMemo(() => getRoleAssistantMeta(role), [role]);
  const isPrivilegedRole = role === 'admin' || role === 'auditor';

  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = typeof controlledOpen === 'boolean' ? controlledOpen : internalOpen;

  const updateOpen = useCallback(
    (nextValue) => {
      const resolved = typeof nextValue === 'function' ? nextValue(isOpen) : Boolean(nextValue);
      if (typeof onOpenChange === 'function') {
        onOpenChange(resolved);
      } else {
        setInternalOpen(resolved);
      }
    },
    [isOpen, onOpenChange]
  );

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [buyerStats, setBuyerStats] = useState({ garageCount: 0, activeOrders: 0 });
  const [workshopContext, setWorkshopContext] = useState(null);
  const [messages, setMessages] = useState(() => [createInitialGreetingMessage(role)]);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    setMessages([createInitialGreetingMessage(role)]);
    setInput('');
    setBuyerStats({ garageCount: 0, activeOrders: 0 });
    setWorkshopContext(null);
  }, [user?.id, role]);

  useEffect(() => {
    const handleToggleEvent = () => updateOpen((prev) => !prev);
    const handleOpenEvent = () => updateOpen(true);
    window.addEventListener('apex:assistant-toggle', handleToggleEvent);
    window.addEventListener('apex:assistant-open', handleOpenEvent);
    return () => {
      window.removeEventListener('apex:assistant-toggle', handleToggleEvent);
      window.removeEventListener('apex:assistant-open', handleOpenEvent);
    };
  }, [updateOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        updateOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, updateOpen]);

  useEffect(() => {
    if (!isOpen || !isAuthenticated || role !== 'comprador') return;
    let active = true;

    async function loadBuyerSnapshot() {
      try {
        const [garage, orders] = await Promise.all([
          catalogService.listGarage(),
          paymentAndLoyaltyService.listMyOrders(),
        ]);
        if (!active) return;
        const activeOrders = (Array.isArray(orders) ? orders : []).filter(
          (o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase())
        ).length;
        setBuyerStats({
          garageCount: Array.isArray(garage) ? garage.length : 0,
          activeOrders,
        });
      } catch {
        // Silencioso si está cargando
      }
    }

    loadBuyerSnapshot();
    return () => {
      active = false;
    };
  }, [isOpen, isAuthenticated, role]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  if (!isAuthenticated || !user || !isOpen) {
    return null;
  }

  const handleCopyReport = async (msgId, reportText) => {
    try {
      await navigator.clipboard.writeText(String(reportText || ''));
      setCopiedId(msgId);
      setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 2500);
    } catch {
      // Clipboard bloqueado por navegador
    }
  };

  const handleFetchDailyReport = async () => {
    if (!isPrivilegedRole || loadingReport || sending) return;
    setLoadingReport(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-rep-${Date.now()}`, sender: 'user', text: 'Generar Reporte Diario Ejecutivo' },
    ]);

    try {
      const report = await integrationService.getAdminDailyReport();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-rep-${Date.now()}`,
          sender: 'assistant',
          agentName:
            role === 'auditor' ? 'Copiloto Auditoría · Corte Diario' : 'Copiloto Admin · Corte Diario',
          text:
            report?.report_text ||
            'No se pudo construir el reporte diario ejecutivo en este momento.',
          dailyReport: report || null,
          actionLinks: Array.isArray(report?.action_links)
            ? report.action_links
            : profile.defaultLinks,
          sources: ['Order', 'Workshop', 'WorkshopInventory', 'PartRequest', 'AiExecutionLog', 'AuditLog'],
        },
      ]);
    } catch (error) {
      const errorMsg =
        error?.response?.data?.message ||
        'No fue posible obtener el reporte diario ejecutivo en este momento.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-rep-${Date.now()}`,
          sender: 'assistant',
          agentName: profile.title,
          text: errorMsg,
          isError: true,
        },
      ]);
    } finally {
      setLoadingReport(false);
    }
  };

  const sendMessage = async (textOverride) => {
    const cleanText = String(textOverride ?? input).trim();
    if (!cleanText || sending) return;

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text: cleanText }]);
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const result = await integrationService.chatWithAssistant({ message: cleanText });

      if (result?.user_context) {
        if (role === 'comprador') {
          setBuyerStats({
            garageCount: Number(result.user_context.garage_count ?? buyerStats.garageCount),
            activeOrders: Number(result.user_context.active_orders_count ?? buyerStats.activeOrders),
          });
        } else if (role === 'colaborador') {
          setWorkshopContext(result.user_context);
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          agentName: result?.agent_name || profile.title,
          text:
            result?.reply ||
            result?.summary ||
            'Consulta procesada con datos en tiempo real.',
          sources: result?.sources_cited || [],
          dailyReport: result?.daily_report || null,
          actionLinks:
            Array.isArray(result?.action_links) && result.action_links.length > 0
              ? result.action_links
              : profile.defaultLinks,
        },
      ]);
    } catch (error) {
      const errorMsg =
        error?.response?.data?.message ||
        'No fue posible procesar tu consulta en este momento. Intenta reformularla.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          agentName: profile.title,
          text: errorMsg,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const whatsappHref = integrationService.buildWhatsAppDirectUrl({
    phone: DEFAULT_WHATSAPP_NUMBER,
    message: `Hola Soporte APEX OEM CR (${profile.badge}), necesito apoyo técnico desde la plataforma.`,
  });

  const HeaderIcon =
    role === 'colaborador' ? Wrench : isPrivilegedRole ? ShieldCheck : Bot;

  return createPortal(
    <div
      role="dialog"
      aria-label={profile.title}
      className="fixed bottom-5 right-5 z-[9990] flex w-[calc(100vw-2rem)] sm:w-[410px] max-w-[420px] max-h-[82vh] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
    >
      {/* Cabecera de marca blanca/morada */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] bg-white px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F3E8FF] text-[#6D28D9]">
              <HeaderIcon className="h-3.5 w-3.5" />
            </span>
            <p className="text-sm font-bold text-[#09090B]">{profile.title}</p>
            <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
              {profile.badge}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#52525B]">{profile.subtitle}</p>
          {role === 'comprador' && (
            <p className="mt-1 font-mono-tech text-[10px] text-[#6D28D9]">
              Garaje: {buyerStats.garageCount} moto(s) · Órdenes activas: {buyerStats.activeOrders}
            </p>
          )}
          {role === 'colaborador' && workshopContext?.workshop_name && (
            <p className="mt-1 font-mono-tech text-[10px] text-[#6D28D9]">
              {workshopContext.workshop_name} · Solicitudes: {workshopContext.open_requests_count} ·
              Stock bajo: {workshopContext.low_stock_count}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Limpiar conversación"
            onClick={() => setMessages([createInitialGreetingMessage(role)])}
            className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#F5F5F7] hover:text-[#09090B]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Cerrar asistente"
            onClick={() => updateOpen(false)}
            className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#F5F5F7] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Acciones rápidas + Reporte Diario Admin/Auditor */}
      <div className="border-b border-[#E5E7EB] bg-[#FAFAFC] px-3 py-2 space-y-2">
        {isPrivilegedRole && (
          <button
            type="button"
            onClick={handleFetchDailyReport}
            disabled={loadingReport || sending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#5B21B6] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {loadingReport ? 'Generando corte en vivo...' : 'Reporte Diario Ejecutivo'}
          </button>
        )}

        <div className="flex flex-wrap gap-1.5">
          {profile.quickPrompts.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => sendMessage(chip.prompt)}
              disabled={sending || loadingReport}
              className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B] transition hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Historial de mensajes */}
      <div className="apple-scroll flex-1 min-h-[220px] max-h-[340px] space-y-2.5 overflow-y-auto px-3 py-3 text-xs">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-2xl px-3 py-2.5 ${
              msg.sender === 'user'
                ? 'ml-8 bg-[#6D28D9] text-white'
                : msg.isError
                  ? 'mr-4 border border-red-200 bg-red-50 text-red-700'
                  : 'mr-4 border border-[#E5E7EB] bg-[#F5F5F7] text-[#09090B]'
            }`}
          >
            {msg.sender === 'assistant' && msg.agentName && (
              <p className="mb-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wide text-[#6D28D9]">
                {msg.agentName}
              </p>
            )}

            <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

            {msg.dailyReport && (
              <DailyReportSummaryCard
                report={msg.dailyReport}
                copied={copiedId === msg.id}
                onCopy={(txt) => handleCopyReport(msg.id, txt)}
              />
            )}

            {Array.isArray(msg.actionLinks) && msg.actionLinks.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-black/10 pt-2">
                {msg.actionLinks.map((lnk) => (
                  <Link
                    key={`${msg.id}-${lnk.path}`}
                    to={lnk.path}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#6D28D9] transition hover:bg-[#F3E8FF]"
                  >
                    {lnk.label} →
                  </Link>
                ))}
              </div>
            )}

            {Array.isArray(msg.sources) && msg.sources.length > 0 && (
              <p className="mt-1.5 font-mono-tech text-[9.5px] text-[#71717A]">
                Fuentes: {msg.sources.join(' · ')}
              </p>
            )}
          </div>
        ))}

        {(sending || loadingReport) && (
          <div className="mr-8 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2 text-xs text-[#52525B]">
            Consultando registros en tiempo real...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Entrada + WhatsApp soporte directo */}
      <div className="border-t border-[#E5E7EB] bg-white p-3 space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={profile.placeholder}
            className="flex-1 rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2 text-xs text-[#09090B] placeholder:text-[#71717A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || loadingReport || !input.trim()}
            aria-label="Enviar consulta al asistente"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-white transition hover:bg-[#5B21B6] disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="flex items-center justify-between text-[11px] text-[#71717A]">
          <span>Canal técnico protegido · RBAC</span>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
          >
            WhatsApp Soporte
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default RoleAssistantWidget;
