import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageCircle,
  X,
  Send,
  Loader2,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  ExternalLink,
  Smartphone,
} from 'lucide-react';
import { extractApiError } from '../api/httpClient.js';
import { catalogService } from '../services/catalogService.js';
import { paymentAndLoyaltyService } from '../services/paymentAndLoyaltyService.js';
import {
  DEFAULT_WHATSAPP_NUMBER,
  integrationService,
} from '../services/integrationService.js';

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hola, soy tu Asistente Técnico APEX. Consulto en tiempo real tus motos en Mi Garaje, tus órdenes activas, cotizaciones aduanales BCCR e intervalos de mantenimiento OEM.',
  sources: [],
};

const QUICK_PROMPTS = [
  '¿Qué mantenimiento toca ahora según mi horómetro?',
  '¿Cómo se calcula el 13% de IVA y arancel en Costa Rica?',
  '¿Cómo confirmo compatibilidad y torque OEM para mi moto?',
  '¿Cuál es el estado actual de mis órdenes?',
];

export function BuyerAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [garageContext, setGarageContext] = useState([]);
  const [activeOrdersContext, setActiveOrdersContext] = useState([]);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;

    async function loadLiveUserContext() {
      const [garageRes, ordersRes] = await Promise.allSettled([
        catalogService.listGarage(),
        paymentAndLoyaltyService.listMyOrders(),
      ]);

      if (!active) return;

      if (garageRes.status === 'fulfilled') {
        const bikes = Array.isArray(garageRes.value) ? garageRes.value : [];
        setGarageContext(
          bikes.map((g) => ({
            motorcycle_id: g.motorcycle_id,
            brand: g.motorcycle?.brand || '',
            model: g.motorcycle?.model || '',
            year: g.motorcycle?.year || null,
            total_engine_hours: Number(g.total_engine_hours || 0),
          }))
        );
      }

      if (ordersRes.status === 'fulfilled') {
        const orders = Array.isArray(ordersRes.value) ? ordersRes.value : [];
        setActiveOrdersContext(
          orders
            .filter((o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase()))
            .map((o) => ({
              id: o.id,
              order_code: o.order_code,
              status: o.status,
              tracking_number: o.tracking_number || null,
            }))
        );
      }
    }

    loadLiveUserContext();
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const sendQuestion = async (rawQuestion) => {
    const question = String(rawQuestion || '').trim();
    if (!question || loading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: question,
      sources: [],
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const payload = await integrationService.chatWithAssistant({
        message: question,
        motorcycle_id: garageContext[0]?.motorcycle_id || undefined,
        garage_vehicles: garageContext,
        active_orders: activeOrdersContext,
      });

      const replyText =
        payload?.reply ||
        payload?.summary ||
        'Consulta procesada con información real de tu cuenta APEX OEM CR.';
      const sources = Array.isArray(payload?.sources_cited) ? payload.sources_cited : [];

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          sources,
        },
      ]);
    } catch (err) {
      const apiErr = extractApiError(err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            apiErr.message ||
            'En este momento no fue posible responder tu consulta. Intenta nuevamente en unos segundos.',
          sources: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const handleReset = () => {
    setMessages([INITIAL_MESSAGE]);
    setInput('');
  };

  const directWaUrl = `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Hola APEX OEM CR, necesito consultar precio y disponibilidad de repuestos OEM.'
  )}`;

  const widgetLayer = (
    <div className="fixed bottom-14 right-5 z-40 flex flex-col items-end gap-2.5">
      {open && (
        <section
          aria-label="Asistente Técnico APEX"
          className="ios-card-lg flex h-[475px] w-[364px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border border-[#E5E7EB] shadow-2xl"
        >
          {/* Cabecera limpia Apple Messages */}
          <div className="shrink-0 space-y-2 border-b border-[#E5E7EB] bg-[#F5F5F7]/90 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-white shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold text-[#09090B]">
                    Asistente Técnico APEX
                  </h2>
                  <p className="truncate text-[10px] font-medium text-[#52525B]">
                    Especialista OEM y Logística CR
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Limpiar conversación"
                  aria-label="Limpiar conversación"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-white hover:text-[#09090B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Cerrar asistente"
                  aria-label="Cerrar asistente"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-white hover:text-[#09090B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono-tech text-[10px] text-[#52525B]">
                Garaje: {garageContext.length} moto(s) · Órdenes activas: {activeOrdersContext.length}
              </span>

              <a
                href={directWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-100"
              >
                Hablar por WhatsApp
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          </div>

          {/* Burbujas de conversación */}
          <div
            ref={listRef}
            className="flex-1 min-h-0 space-y-2.5 apple-scroll bg-[#FFFFFF] px-3.5 py-3"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'rounded-br-sm bg-[#6D28D9] text-white shadow-sm'
                        : 'rounded-bl-sm border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {!isUser && msg.sources?.length > 0 && (
                      <div className="mt-2 flex items-start gap-1 border-t border-[#E5E7EB] pt-1.5 text-[10px] text-[#6D28D9]">
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>Referencias: {msg.sources.join(' · ')}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendQuestion(prompt)}
                    className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 text-left text-[11px] font-medium text-[#18181B] transition-colors hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF] hover:text-[#6D28D9]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#E5E7EB] bg-[#F5F5F7] px-3.5 py-2 text-xs text-[#52525B]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                  <span>Consultando garaje, catálogo OEM y BCCR...</span>
                </div>
              </div>
            )}
          </div>

          {/* Barra de envío */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2 border-t border-[#E5E7EB] bg-[#F5F5F7]/80 px-3 py-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Consulta compatibilidad OEM, IVA/BCCR o mantenimiento..."
              className="flex-1 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs text-[#09090B] placeholder-[#52525B] focus:border-[#6D28D9] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Enviar consulta"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-white shadow-sm transition hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}

      <div className="flex flex-col items-end gap-2.5">
        <a
          href={directWaUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Hablar por WhatsApp"
          className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-emerald-700 shadow-lg transition hover:-translate-y-0.5 hover:bg-emerald-50"
        >
          <Smartphone className="h-4 w-4" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-2 rounded-full bg-[#6D28D9] px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#5B21B6]"
        >
          {open ? (
            <X className="h-4 w-4" />
          ) : (
            <MessageCircle className="h-4 w-4" />
          )}
          <span>Asistente APEX</span>
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(widgetLayer, document.body) : widgetLayer;
}

export default BuyerAssistantWidget;
