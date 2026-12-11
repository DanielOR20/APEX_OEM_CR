import axios from 'axios';
import { env } from '../config/env.js';

const LLM_TIMEOUT_MS = 8000;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_REGEX = /(?:\+506[\s-]?)?\b\d{4}[\s-]?\d{4}\b/g;
const PII_SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'token',
  'secret',
  'national_id',
  'exact_address',
  'cedula',
  'contact_email',
  'contact_phone',
]);

function sanitizePromptText(text) {
  return String(text ?? '')
    .replace(EMAIL_REGEX, '[EMAIL_REDACTED]')
    .replace(PHONE_REGEX, '[PHONE_REDACTED]')
    .slice(0, 3000);
}

function sanitizeStructuredData(value, depth = 0) {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizePromptText(value).slice(0, 600);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 12).map((item) => sanitizeStructuredData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const cleanObj = {};
    for (const [k, v] of Object.entries(value).slice(0, 25)) {
      if (PII_SENSITIVE_KEYS.has(String(k).toLowerCase())) {
        cleanObj[k] = '[REDACTED]';
      } else {
        cleanObj[k] = sanitizeStructuredData(v, depth + 1);
      }
    }
    return cleanObj;
  }
  return sanitizePromptText(String(value));
}

function serializeStructuredContext(structuredSystemData) {
  if (structuredSystemData === null || structuredSystemData === undefined) {
    return '{}';
  }
  const sanitized = sanitizeStructuredData(structuredSystemData);
  try {
    return JSON.stringify(sanitized).slice(0, 3500);
  } catch {
    return '{}';
  }
}

function resolveProviderConfig(aiConfig) {
  const preferred = String(aiConfig?.provider || 'openrouter').toLowerCase();

  const candidates = {
    openrouter:
      aiConfig?.openrouterApiKey && aiConfig.openrouterApiKey.trim()
        ? {
            provider: 'openrouter',
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: aiConfig.openrouterApiKey.trim(),
            model: 'openai/gpt-4o-mini',
          }
        : null,
    deepseek:
      aiConfig?.deepseekApiKey && aiConfig.deepseekApiKey.trim()
        ? {
            provider: 'deepseek',
            endpoint: 'https://api.deepseek.com/v1/chat/completions',
            apiKey: aiConfig.deepseekApiKey.trim(),
            model: 'deepseek-chat',
          }
        : null,
    openai:
      aiConfig?.openaiApiKey && aiConfig.openaiApiKey.trim()
        ? {
            provider: 'openai',
            endpoint: 'https://api.openai.com/v1/chat/completions',
            apiKey: aiConfig.openaiApiKey.trim(),
            model: 'gpt-4o-mini',
          }
        : null,
  };

  if (candidates[preferred]) {
    return candidates[preferred];
  }
  return candidates.openrouter || candidates.deepseek || candidates.openai || null;
}

export function createLlmClient({
  httpClient = axios,
  aiConfig = env.ai,
  allowNetworkInTest = httpClient !== axios,
} = {}) {
  async function generateGroundedAgentAnalysis({
    agentName,
    layerName = '',
    userQuery = '',
    structuredSystemData = null,
    deterministicSummary = '',
    citations = [],
  }) {
    if (aiConfig?.provider === 'hybrid_local') {
      return {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        text: deterministicSummary,
        reason: 'Modo hybrid_local activo: síntesis determinista local.',
      };
    }

    const activeNodeEnv = process.env.NODE_ENV || env.nodeEnv;
    if (activeNodeEnv === 'test' && !allowNetworkInTest) {
      return {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        text: deterministicSummary,
        reason: 'Entorno NODE_ENV=test activo: respaldo determinista sin llamadas externas LLM.',
      };
    }

    const target = resolveProviderConfig(aiConfig);
    if (!target) {
      return {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        text: deterministicSummary,
        reason:
          'Sin OPENROUTER_API_KEY, DEEPSEEK_API_KEY ni OPENAI_API_KEY configuradas; respaldo determinista.',
      };
    }

    try {
      const sanitizedSummary = sanitizePromptText(deterministicSummary);
      const sanitizedQuery = sanitizePromptText(userQuery);
      const safeLayer = sanitizePromptText(layerName);
      const safeCitations = citations.map((c) => sanitizePromptText(c)).join(', ');
      const contextJson = serializeStructuredContext(structuredSystemData);

      const userPromptParts = [
        `Agente: ${sanitizePromptText(agentName)}`,
        ...(safeLayer ? [`Capa arquitectónica: ${safeLayer}`] : []),
        ...(sanitizedQuery ? [`Consulta del usuario: ${sanitizedQuery}`] : []),
        `Resumen determinista calculado en servidor: ${sanitizedSummary}`,
        `Contexto de datos reales de MySQL (structuredSystemData): ${contextJson}`,
        `Fuentes verificadas obligatorias: ${safeCitations || 'Base de datos Sequelize APEX OEM CR'}`,
      ];

      const headers = {
        Authorization: `Bearer ${target.apiKey}`,
        'Content-Type': 'application/json',
        ...(target.provider === 'openrouter'
          ? {
              'HTTP-Referer': 'https://apex-oem-cr.vercel.app',
              'X-Title': 'APEX OEM CR',
            }
          : {}),
      };

      const response = await httpClient.post(
        target.endpoint,
        {
          model: target.model,
          temperature: 0.1,
          max_tokens: 450,
          messages: [
            {
              role: 'system',
              content:
                'Eres el analista técnico fundamentado de APEX OEM CR. Razona exclusivamente sobre structuredSystemData extraído de MySQL y el resumen determinista. No inventes cifras, precios, códigos OEM ni citas legales; preserva literalmente todos los montos y fuentes.',
            },
            {
              role: 'user',
              content: userPromptParts.join('\n'),
            },
          ],
        },
        {
          headers,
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
        model: target.model,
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
  }

  return {
    generateGroundedAgentAnalysis,
    async refineSummaryIfAvailable({
      agentName,
      layerName = '',
      userQuery = '',
      structuredSystemData = null,
      deterministicSummary,
      citations = [],
    }) {
      return generateGroundedAgentAnalysis({
        agentName,
        layerName,
        userQuery,
        structuredSystemData,
        deterministicSummary,
        citations,
      });
    },
  };
}

export const llmClient = createLlmClient();
export const generateGroundedAgentAnalysis = (...args) =>
  llmClient.generateGroundedAgentAnalysis(...args);
export default llmClient;
