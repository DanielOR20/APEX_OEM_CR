import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  FileBarChart2,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { catalogService } from '../services/catalogService.js';
import { paymentAndLoyaltyService } from '../services/paymentAndLoyaltyService.js';
import {
  DEFAULT_WHATSAPP_NUMBER,
  integrationService,
} from '../services/integrationService.js';
import { YezzeniaAvatar } from './YezzeniaAvatar.jsx';

const ROLE_UI_PROFILES = {
  comprador: {
    title: 'Yezzenia',
    sidebarLabel: 'Yezzenia',
    badge: 'Asistente APEX OEM CR',
    subtitle: 'Catálogo OEM · Garaje · Envíos y BCCR',
    greeting:
      '¡Hola! Soy Yezzenia, tu asistente técnica en APEX OEM CR. Puedo ayudarte a encontrar repuestos originales compatibles con tu moto, explicarte la diferencia entre OEM y genéricos, calcular precios en USD y colones con tipo de cambio BCCR, revisar mantenimiento por horas, envíos, garantías o el estado de tus pedidos.',
    placeholder: 'Ej: ¿Calza este repuesto en mi moto? o ¿Cuál es la diferencia OEM vs genérico?',
    quickPrompts: [
      {
        label: 'Compatibilidad OEM',
        prompt: '¿Qué repuestos OEM compatibles y torque de montaje aplican para mi moto del garaje?',
      },
      {
        label: 'OEM vs Genéricos',
        prompt: '¿Cuál es la diferencia entre un repuesto original OEM y uno genérico o aftermarket?',
      },
      {
        label: 'Envíos y BCCR',
        prompt: '¿Cómo funcionan los envíos en Costa Rica, tiempos de entrega y tipo de cambio BCCR?',
      },
      {
        label: 'Garantías y Privacidad',
        prompt: '¿Qué garantía tienen los repuestos OEM y cómo protegen mis datos personales?',
      },
      {
        label: 'Horómetro y pedidos',
        prompt: '¿Qué servicio y repuestos OEM me recomiendas según las horas actuales de mi moto?',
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
    title: 'Yezzenia Taller',
    sidebarLabel: 'Yezzenia Taller',
    badge: 'Asistente Taller',
    subtitle: 'Solicitudes · Órdenes · Stock Bajo · Lealtad 4=1',
    greeting:
      '¡Hola! Soy Yezzenia, asistente de tu taller en APEX OEM CR. Consulta tus solicitudes abiertas por cotizar, órdenes en preparación, alertas de inventario bajo (<=3 uds), moderación y beneficios 4=1.',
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
    title: 'Yezzenia Admin',
    sidebarLabel: 'Yezzenia Admin',
    badge: 'Modo Administración',
    subtitle: 'Ejecución Directa · Moderación · Órdenes · IA',
    greeting:
      '¡Hola Administrador! Soy Yezzenia en Modo Administración. Genera el Reporte Diario Ejecutivo o pídemelo directamente: aprobar o rechazar talleres, moderar inventario, actualizar estados de órdenes, consultar usuarios, pedidos o métricas de IA (entradas y salidas).',
    placeholder: 'Ej: Muéstrame talleres pendientes, usuarios o "Aprobar taller #5"...',
    quickPrompts: [
      {
        label: 'Talleres por aprobar',
        prompt: '¿Qué talleres e ítems de inventario están pendientes de moderación?',
      },
      {
        label: 'Órdenes recientes',
        prompt: 'Muéstrame las órdenes recientes y su estado logístico actual.',
      },
      {
        label: 'Usuarios',
        prompt: 'Muéstrame el resumen y listado reciente de usuarios registrados.',
      },
      {
        label: 'Métricas IA (I/O)',
        prompt: 'Muéstrame las métricas de IA con entradas, salidas, latencia y errores.',
      },
      {
        label: 'Bitácora',
        prompt: 'Muéstrame los últimos eventos recientes en bitácora de auditoría.',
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
    title: 'Yezzenia Auditoría',
    sidebarLabel: 'Yezzenia Lectura',
    badge: 'Solo Lectura',
    subtitle: 'Ley 8968 · Trazabilidad · Métricas IA',
    greeting:
      '¡Hola! Soy Yezzenia en modo Auditoría (Solo Lectura). Puedes consultar el Reporte Diario Ejecutivo, revisar la bitácora inmutable de auditoría, colas de moderación y métricas de IA.',
    placeholder: 'Ej: Muéstrame el reporte diario o eventos recientes de bitácora...',
    quickPrompts: [
      {
        label: 'Bitácora',
        prompt: 'Muéstrame los últimos eventos en bitácora de auditoría y cumplimiento Ley 8968.',
      },
      {
        label: 'Métricas IA (I/O)',
        prompt: 'Resumen de ejecuciones IA, entradas, salidas, fallbacks y bloqueos.',
      },
      {
        label: 'Cola moderación',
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
  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const updateOpen = useCallback(
    (nextValue) => {
      const resolved =
        typeof nextValue === 'function' ? nextValue(isOpenRef.current) : Boolean(nextValue);
      if (typeof onOpenChange === 'function') {
        onOpenChange(resolved);
      } else {
        setInternalOpen(resolved);
      }
    },
    [onOpenChange]
  );

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [executingActionId, setExecutingActionId] = useState(null);
  const [executedActionIds, setExecutedActionIds] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [buyerStats, setBuyerStats] = useState({ garageCount: 0, activeOrders: 0 });
  const [workshopContext, setWorkshopContext] = useState(null);
  const [engineStatus, setEngineStatus] = useState({
    checked: false,
    connected: false,
    provider: null,
    model: null,
    hasOpenrouterKey: null,
    hasGeminiKey: null,
    lastError: null,
  });
  const [messages, setMessages] = useState(() => [createInitialGreetingMessage(role)]);
  const messagesEndRef = useRef(null);

  const resetWidgetConversation = useCallback(
    (targetRole) => {
      setMessages([createInitialGreetingMessage(targetRole)]);
      setInput('');
      setExecutedActionIds({});
      setExecutingActionId(null);
      setBuyerStats({ garageCount: 0, activeOrders: 0 });
      setWorkshopContext(null);
      setEngineStatus({
        checked: false,
        connected: false,
        provider: null,
        model: null,
        hasOpenrouterKey: null,
        hasGeminiKey: null,
        lastError: null,
      });
      updateOpen(false);
    },
    [updateOpen]
  );

  useEffect(() => {
    resetWidgetConversation(role);
  }, [user?.id, role, isAuthenticated, resetWidgetConversation]);

  useEffect(() => {
    const handleToggleEvent = () => {
      if (!isAuthenticated || !user) return;
      updateOpen((prev) => !prev);
    };
    const handleOpenEvent = () => {
      if (!isAuthenticated || !user) return;
      updateOpen(true);
    };
    const handleForceClose = () => {
      resetWidgetConversation(role);
    };
    window.addEventListener('apex:assistant-toggle', handleToggleEvent);
    window.addEventListener('apex:assistant-open', handleOpenEvent);
    window.addEventListener('apex:assistant-close', handleForceClose);
    window.addEventListener('apex:auth-logout', handleForceClose);
    window.addEventListener('apex:auth-expired', handleForceClose);
    return () => {
      window.removeEventListener('apex:assistant-toggle', handleToggleEvent);
      window.removeEventListener('apex:assistant-open', handleOpenEvent);
      window.removeEventListener('apex:assistant-close', handleForceClose);
      window.removeEventListener('apex:auth-logout', handleForceClose);
      window.removeEventListener('apex:auth-expired', handleForceClose);
    };
  }, [isAuthenticated, user, role, updateOpen, resetWidgetConversation]);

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
            role === 'auditor' ? 'Yezzenia Auditoría · Corte Diario' : 'Yezzenia Admin · Corte Diario',
          text:
            report?.report_text ||
            'No se pudo construir el reporte diario ejecutivo en este momento.',
          dailyReport: report || null,
          actionLinks: Array.isArray(report?.action_links)
            ? report.action_links
            : profile.defaultLinks,
          sources: ['Órdenes APEX', 'Red de Talleres CR', 'Bitácora de Auditoría', 'Telemetría IA'],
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

      if (result?.llm_metadata) {
        const flowType = result.llm_metadata.flow;
        if (flowType !== 'scope_guard_blocked' && flowType !== 'rbac_blocked') {
          setEngineStatus({
            checked: true,
            connected: Boolean(result.llm_metadata.connected),
            provider: result.llm_metadata.provider || null,
            model: result.llm_metadata.model || null,
            hasOpenrouterKey:
              typeof result.llm_metadata.has_openrouter_key === 'boolean'
                ? result.llm_metadata.has_openrouter_key
                : null,
            hasGeminiKey:
              typeof result.llm_metadata.has_gemini_key === 'boolean'
                ? result.llm_metadata.has_gemini_key
                : null,
            lastError: result.llm_metadata.last_error || result.llm_metadata.error_reason || null,
          });
        }
      }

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
          sources: Array.isArray(result?.sources_cited) ? result.sources_cited : [],
          dailyReport: result?.daily_report || null,
          executableActions:
            role === 'admin' && Array.isArray(result?.executable_actions)
              ? result.executable_actions
              : [],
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

  const handleExecuteAdminAction = async (msgId, act) => {
    if (role !== 'admin' || !act?.action_type || executingActionId) return;
    const actionKey = `${msgId}-${act.id}`;
    setExecutingActionId(actionKey);
    try {
      const execRes = await integrationService.executeAdminAssistantAction({
        action_type: act.action_type,
        ...(act.payload || {}),
      });
      setExecutedActionIds((prev) => ({ ...prev, [actionKey]: true }));
      setMessages((prev) => [
        ...prev,
        {
          id: `a-exec-${Date.now()}`,
          sender: 'assistant',
          agentName: 'Yezzenia Admin · Acción Ejecutada',
          text:
            execRes?.summary ||
            `Acción "${act.label}" aplicada correctamente y registrada en auditoría.`,
          sources: ['Administración APEX', 'Bitácora de Auditoría'],
          actionLinks: profile.defaultLinks,
        },
      ]);
    } catch (error) {
      const errText =
        error?.response?.data?.message ||
        `No se pudo completar "${act.label}". Verifica los datos o usa el panel directo.`;
      setMessages((prev) => [
        ...prev,
        {
          id: `err-exec-${Date.now()}`,
          sender: 'assistant',
          agentName: 'Yezzenia Admin',
          text: errText,
          isError: true,
        },
      ]);
    } finally {
      setExecutingActionId(null);
    }
  };

  const whatsappHref = integrationService.buildWhatsAppDirectUrl({
    phone: DEFAULT_WHATSAPP_NUMBER,
    message: `Hola Soporte APEX OEM CR (${profile.badge}), necesito apoyo técnico desde la plataforma.`,
  });

  return createPortal(
    <div
      role="dialog"
      aria-label={profile.title}
      className="fixed bottom-16 right-4 md:right-5 z-[9990] flex w-[calc(100vw-2rem)] sm:w-[410px] max-w-[420px] max-h-[calc(100vh-7rem)] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
    >
      {/* Cabecera de identidad Yezzenia */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] bg-white px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <YezzeniaAvatar size={36} animated />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-bold text-[#09090B]">{profile.title}</p>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                  role === 'admin'
                    ? 'bg-[#EDE9FE] text-[#5B21B6] border border-[#DDD6FE]'
                    : 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                }`}
              >
                {role === 'admin' && <ShieldCheck className="h-2.5 w-2.5" />}
                {profile.badge}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#52525B]">{profile.subtitle}</p>
            {role === 'comprador' && (
              <p className="mt-1 font-mono-tech text-[10px] text-[#2563EB]">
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
      <div className="apple-scroll flex-1 min-h-[150px] max-h-[300px] space-y-2.5 overflow-y-auto px-3 py-3 text-xs">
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
            {msg.sender === 'assistant' && (
              <div className="mb-1.5 flex items-center gap-1.5">
                <YezzeniaAvatar size={20} animated={false} />
                <p className="font-mono-tech text-[10px] font-semibold uppercase tracking-wide text-[#2563EB]">
                  {msg.agentName || profile.title}
                </p>
              </div>
            )}

            <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

            {msg.dailyReport && (
              <DailyReportSummaryCard
                report={msg.dailyReport}
                copied={copiedId === msg.id}
                onCopy={(txt) => handleCopyReport(msg.id, txt)}
              />
            )}

            {role === 'admin' &&
              Array.isArray(msg.executableActions) &&
              msg.executableActions.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-black/10 pt-2">
                  {msg.executableActions.map((act) => {
                    const actionKey = `${msg.id}-${act.id}`;
                    const done = Boolean(executedActionIds[actionKey]);
                    const busy = executingActionId === actionKey;
                    const variantClass = done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : act.variant === 'danger'
                        ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                        : act.variant === 'primary'
                          ? 'border-[#6D28D9] bg-[#6D28D9] text-white hover:bg-[#5B21B6]'
                          : 'border-[#E5E7EB] bg-white text-[#09090B] hover:bg-[#F5F5F7]';
                    return (
                      <button
                        key={actionKey}
                        type="button"
                        disabled={done || Boolean(executingActionId)}
                        onClick={() => handleExecuteAdminAction(msg.id, act)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition disabled:opacity-60 ${variantClass}`}
                      >
                        {busy ? 'Ejecutando...' : done ? `${act.label} ✓` : act.label}
                      </button>
                    );
                  })}
                </div>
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
                Respaldo: {msg.sources.join(' · ')}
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

        {engineStatus.checked && !engineStatus.connected && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10.5px] font-medium text-amber-900 space-y-0.5">
            <p>Motor LLM pendiente de API Key en servidor — mostrando respuesta base.</p>
            {(engineStatus.hasOpenrouterKey !== null ||
              engineStatus.hasGeminiKey !== null ||
              engineStatus.lastError) && (
              <p className="font-mono-tech text-[9.5px] text-amber-800 break-words">
                OpenRouter: {engineStatus.hasOpenrouterKey ? 'Sí' : 'No'} · Gemini:{' '}
                {engineStatus.hasGeminiKey ? 'Sí' : 'No'}
                {engineStatus.lastError ? ` · Error: ${engineStatus.lastError}` : ''}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
          <span className="inline-flex items-center gap-1.5 truncate">
            <span
              className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                !engineStatus.checked
                  ? 'bg-[#2563EB]'
                  : engineStatus.connected
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
              }`}
            />
            <span className="truncate">
              {!engineStatus.checked
                ? 'Canal protegido · Datos en vivo · RBAC'
                : engineStatus.connected
                  ? `IA Conectada (${engineStatus.provider || 'LLM'}) · Datos en vivo`
                  : 'Respuesta base · Datos Sequelize en vivo'}
            </span>
          </span>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-700 hover:underline"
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
