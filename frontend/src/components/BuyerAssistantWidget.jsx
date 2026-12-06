import { useEffect, useRef, useState } from 'react';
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
import { httpClient, extractApiError } from '../api/httpClient.js';

const WHATSAPP_WA_NUMBER = '50680002739';

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hola, soy tu Asistente Técnico APEX. Puedo ayudarte a verificar compatibilidad OEM con tu motocicleta, explicar el cálculo aduanal en Costa Rica o resolver dudas de garantía.',
  sources: [],
};

const INITIAL_WA_MESSAGE = {
  id: 'wa-welcome',
  role: 'assistant',
  text: 'Canal WhatsApp oficial conectado al catálogo de repuestos OEM, inventario en talleres y tipo de cambio BCCR. Escribe un código OEM o pieza (ej. "Precio pistón Yamaha YZ450F" o "B2W-15100-00-00").',
  sources: [],
};

const QUICK_PROMPTS = [
  '¿Cómo se calcula el 13% de IVA e importación?',
  '¿Cómo confirmo compatibilidad con mi moto?',
  '¿Qué respaldo tiene la garantía en talleres?',
];

const QUICK_WA_PROMPTS = [
  'Pistón Yamaha YZ450F',
  'Horquilla Honda CRF450R',
  'B2W-15100-00-00',
];

export function BuyerAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [channelMode, setChannelMode] = useState('assistant'); // 'assistant' | 'whatsapp'
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [waMessages, setWaMessages] = useState([INITIAL_WA_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);

  const activeMessages = channelMode === 'whatsapp' ? waMessages : messages;

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [activeMessages, open, loading, channelMode]);

  const sendQuestion = async (rawQuestion, forcedChannel = channelMode) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: question,
      sources: [],
    };

    const setTargetMessages = forcedChannel === 'whatsapp' ? setWaMessages : setMessages;
    setTargetMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      if (forcedChannel === 'whatsapp') {
        const { data } = await httpClient.post('/integrations/whatsapp/webhook', {
          phone: '50688880000',
          sender_name: 'Comprador APEX',
          message: question,
          channel: 'web_chat',
        });
        const payload = data?.data || {};
        const matches = Array.isArray(payload.matched_parts) ? payload.matched_parts : [];
        setWaMessages((prev) => [
          ...prev,
          {
            id: `wa-${Date.now()}`,
            role: 'assistant',
            text:
              payload.reply_text ||
              'Consulta procesada por el bot oficial de WhatsApp APEX OEM CR.',
            sources:
              matches.length > 0
                ? matches.map((m) => `${m.oem_code} · ₡${Number(m.price_crc || 0).toLocaleString('es-CR')}`)
                : [`TC BCCR ₡${Number(payload.exchange_rate_used || 512.8).toFixed(2)}`],
          },
        ]);
      } else {
        const { data } = await httpClient.post('/ai/agents/8/execute', {
          question,
        });
        const payload = data?.data || {};
        const replyText =
          payload.summary ||
          payload.answer ||
          payload.message ||
          'Aquí tienes la información técnica solicitada para tu consulta OEM.';
        const sources = Array.isArray(payload.sources_cited)
          ? payload.sources_cited
          : [];

        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            text: replyText,
            sources,
          },
        ]);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setTargetMessages((prev) => [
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
    if (channelMode === 'whatsapp') {
      setWaMessages([INITIAL_WA_MESSAGE]);
    } else {
      setMessages([INITIAL_MESSAGE]);
    }
    setInput('');
  };

  const directWaUrl = `https://wa.me/${WHATSAPP_WA_NUMBER}?text=${encodeURIComponent(
    'Hola APEX OEM CR, necesito consultar precio y disponibilidad de repuestos OEM.'
  )}`;

  return (
    <div className="fixed bottom-14 right-5 z-40 flex flex-col items-end gap-2.5">
      {open && (
        <section
          aria-label="Asistente APEX"
          className="ios-card-lg flex h-[475px] w-[364px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border border-[#E5E7EB] shadow-2xl"
        >
          {/* Cabecera estilo Apple Messages */}
          <div className="shrink-0 space-y-2 border-b border-[#E5E7EB] bg-[#F5F5F7]/90 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm ${
                    channelMode === 'whatsapp' ? 'bg-emerald-600' : 'bg-[#6D28D9]'
                  }`}
                >
                  {channelMode === 'whatsapp' ? (
                    <Smartphone className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h2 className="text-xs font-bold text-[#09090B]">
                    {channelMode === 'whatsapp'
                      ? 'WhatsApp Bot APEX CR'
                      : 'Asistente Técnico APEX'}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span className="text-[10px] font-medium text-[#52525B]">
                      {channelMode === 'whatsapp'
                        ? 'En vivo · Catálogo OEM + BCCR'
                        : 'Especialista OEM y Logística CR'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Nueva conversación"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-white hover:text-[#09090B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Cerrar asistente"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-white hover:text-[#09090B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Selector Asistente Técnico / Bot WhatsApp en Vivo + Enlace Directo */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex rounded-full border border-[#E5E7EB] bg-white p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setChannelMode('assistant')}
                  className={`rounded-full px-2.5 py-1 transition ${
                    channelMode === 'assistant'
                      ? 'bg-[#6D28D9] text-white'
                      : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  Asistente APEX
                </button>
                <button
                  type="button"
                  onClick={() => setChannelMode('whatsapp')}
                  className={`rounded-full px-2.5 py-1 transition ${
                    channelMode === 'whatsapp'
                      ? 'bg-emerald-600 text-white'
                      : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  WhatsApp en Vivo
                </button>
              </div>

              <a
                href={directWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
              >
                Hablar por WhatsApp
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          </div>

          {/* Burbujas de conversación */}
          <div
            ref={listRef}
            className="flex-1 min-h-0 space-y-2.5 overflow-y-auto bg-[#FFFFFF] px-3.5 py-3"
          >
            {activeMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-line ${
                      isUser
                        ? channelMode === 'whatsapp'
                          ? 'rounded-br-sm bg-emerald-600 text-white shadow-sm'
                          : 'rounded-br-sm bg-[#6D28D9] text-white shadow-sm'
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

            {activeMessages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(channelMode === 'whatsapp' ? QUICK_WA_PROMPTS : QUICK_PROMPTS).map(
                  (prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendQuestion(prompt, channelMode)}
                      className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 text-left text-[11px] font-medium text-[#18181B] transition-colors hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF] hover:text-[#6D28D9]"
                    >
                      {prompt}
                    </button>
                  )
                )}
              </div>
            )}

            {loading && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#E5E7EB] bg-[#F5F5F7] px-3.5 py-2 text-xs text-[#52525B]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                  <span>
                    {channelMode === 'whatsapp'
                      ? 'Bot WhatsApp consultando stock y BCCR...'
                      : 'Consultando catálogo y normativa...'}
                  </span>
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
              placeholder={
                channelMode === 'whatsapp'
                  ? 'Prueba el bot: "Precio pistón Yamaha"...'
                  : 'Pregunta sobre piezas, envío o garantía...'
              }
              className="flex-1 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs text-[#09090B] placeholder-[#52525B] focus:border-[#6D28D9] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Enviar consulta"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-45 ${
                channelMode === 'whatsapp'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#6D28D9] hover:bg-[#5B21B6]'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}

      <div className="flex items-center gap-2">
        <a
          href={directWaUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Contacto directo WhatsApp APEX OEM CR"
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
}

export default BuyerAssistantWidget;
