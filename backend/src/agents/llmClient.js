import axios from 'axios';
import { env } from '../config/env.js';

const LLM_TIMEOUT_MS = 8000;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_REGEX = /(?:\+506[\s-]?)?\b\d{4}[\s-]?\d{4}\b/g;

function sanitizePromptText(text) {
  return String(text ?? '')
    .replace(EMAIL_REGEX, '[EMAIL_REDACTED]')
    .replace(PHONE_REGEX, '[PHONE_REDACTED]')
    .slice(0, 3000);
}

function resolveProviderConfig(aiConfig) {
  if (aiConfig.openrouterApiKey && aiConfig.openrouterApiKey.trim()) {
    return {
      provider: 'openrouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: aiConfig.openrouterApiKey.trim(),
      model: 'openai/gpt-4o-mini',
    };
  }
  if (aiConfig.deepseekApiKey && aiConfig.deepseekApiKey.trim()) {
    return {
      provider: 'deepseek',
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      apiKey: aiConfig.deepseekApiKey.trim(),
      model: 'deepseek-chat',
    };
  }
  return null;
}

export function createLlmClient({
  httpClient = axios,
  aiConfig = env.ai,
} = {}) {
  return {
    async refineSummaryIfAvailable({
      agentName,
      deterministicSummary,
      citations = [],
    }) {
      if (aiConfig.provider === 'hybrid_local') {
        return {
          ok: false,
          usedFallback: true,
          provider: 'deterministic_local',
          text: deterministicSummary,
          reason: 'Modo hybrid_local activo: síntesis determinista local.',
        };
      }

      const target = resolveProviderConfig(aiConfig);
      if (!target) {
        return {
          ok: false,
          usedFallback: true,
          provider: 'deterministic_local',
          text: deterministicSummary,
          reason: 'Sin OPENROUTER_API_KEY ni DEEPSEEK_API_KEY configuradas; fallback determinista.',
        };
      }

      try {
        const sanitizedSummary = sanitizePromptText(deterministicSummary);
        const safeCitations = citations.map((c) => sanitizePromptText(c)).join(', ');

        const response = await httpClient.post(
          target.endpoint,
          {
            model: target.model,
            temperature: 0.1,
            max_tokens: 350,
            messages: [
              {
                role: 'system',
                content:
                  'Eres el sintetizador técnico de APEX OEM CR. No inventes cifras, códigos ni políticas. Preserva literalmente todas las cifras y citas proporcionadas.',
              },
              {
                role: 'user',
                content: `Agente: ${sanitizePromptText(agentName)}\nResumen determinista: ${sanitizedSummary}\nFuentes obligatorias: ${safeCitations}`,
              },
            ],
          },
          {
            headers: {
              Authorization: `Bearer ${target.apiKey}`,
              'Content-Type': 'application/json',
            },
            timeout: LLM_TIMEOUT_MS,
          }
        );

        const content = response?.data?.choices?.[0]?.message?.content?.trim();
        if (!content) {
          return {
            ok: false,
            usedFallback: true,
            provider: 'deterministic_local',
            text: deterministicSummary,
            reason: 'Respuesta vacía del proveedor LLM; fallback determinista.',
          };
        }

        return {
          ok: true,
          usedFallback: false,
          provider: target.provider,
          text: content,
        };
      } catch (error) {
        return {
          ok: false,
          usedFallback: true,
          provider: 'deterministic_local',
          text: deterministicSummary,
          reason: `Fallback determinista ante error de red LLM: ${error?.message || 'error desconocido'}`,
        };
      }
    },
  };
}

export const llmClient = createLlmClient();
export default llmClient;
