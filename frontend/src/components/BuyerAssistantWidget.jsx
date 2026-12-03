import { useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Loader2,
  Sparkles,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { httpClient, extractApiError } from '../api/httpClient.js';

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hola, soy tu Asistente Técnico APEX. Puedo ayudarte a verificar compatibilidad OEM con tu motocicleta, explicar el cálculo aduanal en Costa Rica o resolver dudas de garantía.',
  sources: [],
};

const QUICK_PROMPTS = [
  '¿Cómo se calcula el 13% de IVA e importación?',
  '¿Cómo confirmo compatibilidad con mi moto?',
  '¿Qué respaldo tiene la garantía en talleres?',
];

export function BuyerAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const sendQuestion = async (rawQuestion) => {
    const question = rawQuestion.trim();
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

  return (
    <div className="fixed bottom-11 right-5 z-40 flex flex-col items-end gap-2.5">
      {open && (
        <section
          aria-label="Asistente APEX"
          className="ios-card-lg flex h-[450px] w-[356px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border border-[#E5E7EB] shadow-2xl"
        >
          {/* Cabecera estilo Apple Messages */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-[#F5F5F7]/90 px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#6D28D9] text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-bold text-[#09090B]">
                  Asistente Técnico APEX
                </h2>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-medium text-[#52525B]">
                    Especialista OEM y Logística CR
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

          {/* Burbujas de conversación */}
          <div
            ref={listRef}
            className="flex-1 min-h-0 space-y-2.5 overflow-y-auto bg-[#FFFFFF] px-3.5 py-3"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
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
                  <span>Consultando catálogo y normativa...</span>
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
              placeholder="Pregunta sobre piezas, envío o garantía..."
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
  );
}

export default BuyerAssistantWidget;
