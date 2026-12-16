import axios from 'axios';
import { env } from '../../config/env.js';

const LLM_TIMEOUT_MS = 15000;
const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_FALLBACK_MODEL = 'gemini-2.0-flash';
const OPENROUTER_DEFAULT_MODEL = 'openai/gpt-4o-mini';
const OPENROUTER_FREE_FALLBACK_MODELS = ['openrouter/free', 'meta-llama/llama-3.3-70b-instruct:free'];

function cleanKeyString(val, fallback = '') {
  const cleaned = String(val ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
  return cleaned || fallback;
}
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_REGEX = /(?:\+506[\s-]?)?\b\d{4}[\s-]?\d{4}\b/g;
const VALID_PRIORITIES = new Set(['alta', 'critica', 'media', 'baja']);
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

function clampConfidence(rawValue, fallback = 0.85) {
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, Math.round(num * 100) / 100));
}

function normalizePriority(rawValue, fallback = 'media') {
  const clean = String(rawValue || '').trim().toLowerCase();
  return VALID_PRIORITIES.has(clean) ? clean : fallback;
}

/**
 * Construye una decisión estructurada determinista a partir de los registros
 * reales de MySQL cuando el entorno es test o no existe API key LLM.
 */
function buildStructuredFallbackDecision({
  agentNumber = null,
  agentName = '',
  structuredSystemData = null,
  deterministicSummary = '',
  citations = [],
}) {
  const d =
    structuredSystemData && typeof structuredSystemData === 'object' ? structuredSystemData : {};
  let clasificacion = 'consulta_tecnica_oem';
  let prioridad = 'media';
  const recomendaciones = [];

  if (d.high_risk_count > 0 || d.anomalies_count > 0 || d.critical_count > 0 || d.risk_level === 'alto') {
    clasificacion = 'alerta_riesgo_operativo';
    prioridad = 'alta';
    recomendaciones.push('Revisar manualmente los registros marcados antes de aprobar o liquidar.');
  } else if (Array.isArray(d.urgent_services) && d.urgent_services.length > 0) {
    clasificacion = 'mantenimiento_preventivo_urgente';
    prioridad = 'alta';
    recomendaciones.push(
      `Programar servicio inmediato para ${d.urgent_services[0]?.task_title || 'mantenimiento vencido'} y cotizar repuestos OEM.`
    );
  } else if (d.verdict === 'compatible' || d.compatibility === 'compatible_exacto' || d.verdict === 'compatible_exacto') {
    clasificacion = 'compatibilidad_confirmada';
    prioridad = 'baja';
    recomendaciones.push('Verificar disponibilidad inmediata en Costa Rica y par de apriete OEM antes de instalar.');
  } else if (d.verdict === 'no_compatible' || d.compatibility === 'no_compatible') {
    clasificacion = 'incompatibilidad_detectada';
    prioridad = 'alta';
    recomendaciones.push('Evitar la compra de esta referencia y buscar el reemplazo OEM exacto del año/cilindraje.');
  } else if (d.customs_breakdown || d.cheapest_offer || d.fastest_offer) {
    clasificacion = 'optimizacion_precio_y_logistica';
    prioridad = 'media';
    recomendaciones.push('Comparar tiempo de entrega local CR vs. costo total de importación con IVA 13% y BCCR.');
  } else if (Array.isArray(d.recommendations) || d.discountEligible !== undefined) {
    clasificacion = d.discountEligible ? 'compra_complementaria_con_beneficio' : 'compra_complementaria_oem';
    prioridad = d.discountEligible ? 'alta' : 'media';
    recomendaciones.push(
      d.discountEligible
        ? 'Aplicar el beneficio de 12% por cliente frecuente en repuestos complementarios.'
        : 'Agrupar repuestos complementarios para optimizar flete y avanzar hacia el descuento por cliente frecuente.'
    );
  } else if (d.compliance_score !== undefined) {
    clasificacion = Number(d.compliance_score) >= 85 ? 'cumplimiento_optimo_ley8968' : 'requiere_atencion_arco';
    prioridad = Number(d.compliance_score) >= 85 ? 'baja' : 'alta';
    recomendaciones.push('Auditar solicitudes ARCO pendientes/retenidas y verificar vigencia de políticas activas.');
  } else if (d.catalog_coverage_pct !== undefined) {
    clasificacion = 'diagnostico_ejecutivo_operativo';
    prioridad = 'media';
    recomendaciones.push('Priorizar cobertura de sistemas OEM con menor stock en talleres aprobados.');
  } else if (Array.isArray(d.offers) && d.offers.length === 0) {
    clasificacion = 'reposicion_stock_requerida';
    prioridad = 'alta';
    recomendaciones.push('Canalizar solicitud abierta hacia talleres colaboradores o cotización por importación.');
  }

  if (recomendaciones.length === 0) {
    const labelList = citations.slice(0, 2).map((c) =>
      typeof c === 'string' ? c : `${c.title} ${c.version}`.trim()
    );
    recomendaciones.push(
      `Validar respaldo en ${labelList.join(' y ') || `Agente #${agentNumber || agentName || 'APEX'}`}.`
    );
  }

  return {
    clasificacion,
    prioridad,
    recomendaciones_accionables: recomendaciones.slice(0, 4),
    confianza: citations.length > 0 ? 0.88 : 0.72,
    analisis_tecnico: String(deterministicSummary || '').trim() || 'Análisis determinista generado sin hallazgos.',
  };
}

function normalizeStructuredDecision(rawObj, fallbackDecision) {
  const source = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const recs = Array.isArray(source.recomendaciones_accionables)
    ? source.recomendaciones_accionables.map((r) => String(r || '').trim()).filter(Boolean).slice(0, 5)
    : [];

  return {
    clasificacion: String(source.clasificacion || fallbackDecision.clasificacion).trim(),
    prioridad: normalizePriority(source.prioridad, fallbackDecision.prioridad),
    recomendaciones_accionables:
      recs.length > 0 ? recs : fallbackDecision.recomendaciones_accionables,
    confianza: clampConfidence(source.confianza, fallbackDecision.confianza),
    analisis_tecnico:
      String(source.analisis_tecnico || fallbackDecision.analisis_tecnico).trim() ||
      fallbackDecision.analisis_tecnico,
  };
}

function parseLlmJsonDecision(rawContent, fallbackDecision) {
  const text = String(rawContent || '').trim();
  if (!text) return fallbackDecision;

  const cleanedFence = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonStart = cleanedFence.indexOf('{');
  const jsonEnd = cleanedFence.lastIndexOf('}');
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(cleanedFence.slice(jsonStart, jsonEnd + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return normalizeStructuredDecision(parsed, fallbackDecision);
      }
    } catch {
      // Si el modelo respondió texto plano válido sin JSON estricto, se conserva el análisis textual
    }
  }

  return {
    ...fallbackDecision,
    analisis_tecnico: text,
  };
}

function resolveProviderQueue(aiConfig) {
  const preferred = String(aiConfig?.provider || 'openrouter').toLowerCase();

  const candidates = {
    gemini:
      cleanKeyString(aiConfig?.geminiApiKey)
        ? {
            provider: 'gemini',
            apiKey: cleanKeyString(aiConfig.geminiApiKey),
            model: cleanKeyString(aiConfig.geminiModel, GEMINI_DEFAULT_MODEL),
            fallbackModel: GEMINI_FALLBACK_MODEL,
          }
        : null,
    openrouter:
      cleanKeyString(aiConfig?.openrouterApiKey)
        ? {
            provider: 'openrouter',
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: cleanKeyString(aiConfig.openrouterApiKey),
            model: cleanKeyString(aiConfig.openrouterModel, OPENROUTER_DEFAULT_MODEL),
            fallbackModels: OPENROUTER_FREE_FALLBACK_MODELS,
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

  const orderedKeys = [preferred, 'gemini', 'openrouter', 'deepseek', 'openai'];
  const queue = [];
  const seen = new Set();
  for (const key of orderedKeys) {
    if (seen.has(key) || !candidates[key]) continue;
    seen.add(key);
    queue.push(candidates[key]);
  }
  return queue;
}

function formatSafeLlmErrorReason(err, provider = 'llm') {
  const status = err?.response?.status;
  const rawMsg =
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    'Error de comunicación HTTP';
  const cleanMsg = String(rawMsg)
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\b(AIza[0-9A-Za-z_-]{8,}|AQ\.[0-9A-Za-z._-]{8,}|sk-[0-9A-Za-z._-]{8,})/g, '[KEY_REDACTED]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .trim()
    .slice(0, 180);
  return `[${provider}${status ? ` HTTP ${status}` : ''}] ${cleanMsg}`;
}

async function callSingleProviderCompletion(
  httpClient,
  target,
  { systemPrompt, userPrompt, temperature = 0.2, maxTokens = 650 }
) {
  if (target.provider === 'gemini') {
    const apiKey = String(target.apiKey || '').trim();
    const isVertexKey = apiKey.startsWith('AQ.');
    const modelsToTry = Array.from(new Set([target.model, target.fallbackModel].filter(Boolean)));
    let lastError = null;
    for (const modelName of modelsToTry) {
      try {
        const endpoint = isVertexKey
          ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
              modelName
            )}:generateContent?key=${encodeURIComponent(apiKey)}`
          : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
              modelName
            )}:generateContent`;
        const headers = isVertexKey
          ? { 'Content-Type': 'application/json' }
          : { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };

        const response = await httpClient.post(
          endpoint,
          {
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: userPrompt }],
              },
            ],
            generationConfig: {
              temperature,
              maxOutputTokens: maxTokens,
            },
          },
          {
            headers,
            timeout: LLM_TIMEOUT_MS,
          }
        );
        const parts = response?.data?.candidates?.[0]?.content?.parts;
        const text = Array.isArray(parts)
          ? parts
              .map((p) => String(p?.text || ''))
              .join('')
              .trim()
          : '';
        if (text) {
          return { content: text, provider: 'gemini', model: modelName };
        }
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('Gemini devolvió respuesta vacía.');
  }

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

  if (target.provider === 'openrouter') {
    const modelsToTry = Array.from(
      new Set([target.model, ...(Array.isArray(target.fallbackModels) ? target.fallbackModels : [])])
    );
    let lastOrErr = null;
    for (const modelName of modelsToTry) {
      try {
        const response = await httpClient.post(
          target.endpoint,
          {
            model: modelName,
            temperature,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          },
          {
            headers,
            timeout: LLM_TIMEOUT_MS,
          }
        );
        const content = response?.data?.choices?.[0]?.message?.content?.trim() || '';
        if (content) {
          return { content, provider: 'openrouter', model: modelName };
        }
      } catch (err) {
        lastOrErr = err;
        const status = Number(err?.response?.status || 0);
        // Solo reintentar con modelos :free si el modelo principal falla por cuota/créditos/no-disponibilidad
        if (![400, 402, 404, 429, 502, 503].includes(status)) {
          throw err;
        }
      }
    }
    throw lastOrErr || new Error('OpenRouter devolvió respuesta vacía.');
  }

  const response = await httpClient.post(
    target.endpoint,
    {
      model: target.model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    },
    {
      headers,
      timeout: LLM_TIMEOUT_MS,
    }
  );

  const content = response?.data?.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    throw new Error(`Respuesta vacía de ${target.provider}.`);
  }
  return { content, provider: target.provider, model: target.model };
}

export function createLlmClient({
  httpClient = axios,
  aiConfig = env.ai,
  allowNetworkInTest = httpClient !== axios,
} = {}) {
  let lastError = null;
  let lastSuccessAt = null;
  const usesGlobalEnv = aiConfig === env.ai;

  function getEffectiveAiConfig() {
    if (!usesGlobalEnv) {
      return aiConfig || {};
    }
    return {
      provider: cleanKeyString(process.env.AI_PROVIDER, aiConfig?.provider || 'openrouter').toLowerCase(),
      geminiApiKey: cleanKeyString(process.env.GEMINI_API_KEY, aiConfig?.geminiApiKey || ''),
      geminiModel: cleanKeyString(process.env.GEMINI_MODEL, aiConfig?.geminiModel || GEMINI_DEFAULT_MODEL),
      openrouterApiKey: cleanKeyString(
        process.env.OPENROUTER_API_KEY,
        aiConfig?.openrouterApiKey || ''
      ),
      openrouterModel: cleanKeyString(
        process.env.OPENROUTER_MODEL,
        aiConfig?.openrouterModel || OPENROUTER_DEFAULT_MODEL
      ),
      deepseekApiKey: cleanKeyString(process.env.DEEPSEEK_API_KEY, aiConfig?.deepseekApiKey || ''),
      openaiApiKey: cleanKeyString(process.env.OPENAI_API_KEY, aiConfig?.openaiApiKey || ''),
    };
  }

  function getDiagnostics() {
    const cfg = getEffectiveAiConfig();
    return {
      has_openrouter_key: Boolean(cleanKeyString(cfg.openrouterApiKey)),
      has_gemini_key: Boolean(cleanKeyString(cfg.geminiApiKey)),
      has_deepseek_key: Boolean(cleanKeyString(cfg.deepseekApiKey)),
      has_openai_key: Boolean(cleanKeyString(cfg.openaiApiKey)),
      provider: cfg.provider || 'openrouter',
      openrouter_model: cfg.openrouterModel || OPENROUTER_DEFAULT_MODEL,
      gemini_model: cfg.geminiModel || GEMINI_DEFAULT_MODEL,
      last_error: lastError,
      last_success_at: lastSuccessAt,
    };
  }

  async function executeWithFailover({ systemPrompt, userPrompt, temperature, maxTokens }) {
    const effectiveConfig = getEffectiveAiConfig();
    const queue = resolveProviderQueue(effectiveConfig);

    // Si el servidor dejó AI_PROVIDER=hybrid_local pero hay API keys reales configuradas, priorizar las claves reales
    if (effectiveConfig?.provider === 'hybrid_local' && queue.length === 0) {
      const reason = 'Modo hybrid_local activo sin API Keys configuradas.';
      lastError = reason;
      return {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        model: null,
        reason,
        error_reason: reason,
        diagnostics: getDiagnostics(),
      };
    }

    const activeNodeEnv = process.env.NODE_ENV || env.nodeEnv;
    if (activeNodeEnv === 'test' && !allowNetworkInTest) {
      const reason = 'Entorno NODE_ENV=test activo: respaldo determinista sin llamadas externas LLM.';
      return {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        model: null,
        reason,
        error_reason: reason,
        diagnostics: getDiagnostics(),
      };
    }

    if (queue.length === 0) {
      const reason =
        'Sin GEMINI_API_KEY, OPENROUTER_API_KEY, DEEPSEEK_API_KEY ni OPENAI_API_KEY configuradas.';
      lastError = reason;
      return {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        model: null,
        reason,
        error_reason: reason,
        diagnostics: getDiagnostics(),
      };
    }

    const failureReasons = [];
    for (const target of queue) {
      try {
        const res = await callSingleProviderCompletion(httpClient, target, {
          systemPrompt,
          userPrompt,
          temperature,
          maxTokens,
        });
        lastError = null;
        lastSuccessAt = new Date().toISOString();
        return {
          ok: true,
          usedFallback: false,
          provider: res.provider,
          model: res.model,
          content: res.content,
          error_reason: null,
          diagnostics: getDiagnostics(),
        };
      } catch (err) {
        failureReasons.push(formatSafeLlmErrorReason(err, target.provider));
      }
    }

    const combinedReason = failureReasons.join(' | ') || 'Error desconocido consultando proveedor LLM.';
    lastError = combinedReason;
    return {
      ok: false,
      usedFallback: true,
      provider: 'deterministic_local',
      model: null,
      reason: `Respaldo determinista ante fallo LLM: ${combinedReason}`,
      error_reason: combinedReason,
      diagnostics: getDiagnostics(),
    };
  }

  async function generateGroundedAgentAnalysis({
    agentNumber = null,
    agentName,
    layerName = '',
    userQuery = '',
    structuredSystemData = null,
    deterministicSummary = '',
    citations = [],
  }) {
    const fallbackDecision = buildStructuredFallbackDecision({
      agentNumber,
      agentName,
      structuredSystemData,
      deterministicSummary,
      citations,
    });

    const sanitizedSummary = sanitizePromptText(deterministicSummary);
    const sanitizedQuery = sanitizePromptText(userQuery);
    const safeLayer = sanitizePromptText(layerName);
    const safeCitations = citations
      .map((c) =>
        sanitizePromptText(
          typeof c === 'string' ? c : `${c?.title || ''} ${c?.version || ''} (${c?.source || 'RAG'})`.trim()
        )
      )
      .join(', ');
    const contextJson = serializeStructuredContext(structuredSystemData);

    const userPromptParts = [
      `Agente: ${sanitizePromptText(agentName)}${agentNumber ? ` (#${agentNumber})` : ''}`,
      ...(safeLayer ? [`Capa arquitectónica: ${safeLayer}`] : []),
      ...(sanitizedQuery ? [`Consulta del usuario: ${sanitizedQuery}`] : []),
      `Contexto de datos reales de MySQL (structuredSystemData): ${contextJson}`,
      `Referencia numérica base verificada: ${sanitizedSummary}`,
      `Fuentes verificadas obligatorias: ${safeCitations || 'Base de datos Sequelize APEX OEM CR'}`,
      'Responde ÚNICAMENTE con un objeto JSON válido con estas 5 llaves exactas: ' +
        '{"clasificacion":"<etiqueta_corta>","prioridad":"alta|media|baja","recomendaciones_accionables":["..."],"confianza":0.92,"analisis_tecnico":"..."}',
    ];

    const completion = await executeWithFailover({
      systemPrompt:
        'Eres el motor de decisión y clasificación técnica de APEX OEM CR. Evalúa directamente los registros de structuredSystemData extraídos de MySQL (compatibilidad vehicular, riesgo de garantía/fraude, urgencia de mantenimiento por horas-motor, reposición de stock y optimización de precios). Emite un objeto JSON con clasificacion, prioridad (alta|media|baja), recomendaciones_accionables, confianza (0-1) y analisis_tecnico sin inventar precios, códigos OEM ni citas legales.',
      userPrompt: userPromptParts.join('\n'),
      temperature: 0.1,
      maxTokens: 550,
    });

    if (!completion.ok) {
      return {
        ok: false,
        usedFallback: true,
        provider: completion.provider,
        execution_mode: 'determinista_respaldo_estructurado',
        text: fallbackDecision.analisis_tecnico,
        decision: fallbackDecision,
        reason: completion.reason,
      };
    }

    const decision = parseLlmJsonDecision(completion.content, fallbackDecision);
    return {
      ok: true,
      usedFallback: false,
      provider: completion.provider,
      model: completion.model,
      execution_mode: 'razonamiento_llm_con_datos',
      text: decision.analisis_tecnico,
      decision,
    };
  }

  async function synthesizeYezzeniaChat({
    role = 'comprador',
    readOnly = false,
    userQuery = '',
    agentName = 'Yezzenia · Asistente APEX OEM CR',
    structuredContext = null,
    deterministicSummary = '',
    systemKnowledge = '',
  }) {
    const cleanFallback = String(deterministicSummary || '').trim();
    const safeQuery = sanitizePromptText(userQuery);
    const contextJson = serializeStructuredContext(structuredContext);
    const safeKnowledge = sanitizePromptText(systemKnowledge);

    const roleDirective =
      role === 'admin'
        ? 'Atiendes al Administrador General en Modo Administración. Resume hallazgos accionables de moderación, órdenes, usuarios o métricas de IA con precisión ejecutiva.'
        : role === 'auditor'
          ? 'Atiendes al Auditor en modo Solo Lectura. Enfatiza trazabilidad, cumplimiento normativo y métricas objetivas sin sugerir mutaciones operativas.'
          : role === 'colaborador'
            ? 'Atiendes a un Taller Colaborador autorizado. Enfócate únicamente en sus solicitudes abiertas, órdenes del taller, stock bajo y vouchers 4=1.'
            : 'Atiendes a un Comprador/Rider en Costa Rica. Responde de forma cálida, clara y técnica sobre su garaje, compatibilidad OEM, precios USD/CRC con BCCR + IVA 13%, envíos, mantenimiento por horómetro o sus pedidos.';

    const systemPrompt = [
      'Eres Yezzenia, la asesora virtual especializada exclusivamente de APEX OEM CR (marketplace B2C/B2B de repuestos originales OEM y motocicletas MX/Enduro en Costa Rica).',
      roleDirective,
      readOnly ? 'Este canal es estrictamente de solo lectura.' : '',
      'DOMINIO ESTRICTO PERMITIDO (FUERA DE ESTO NO PUEDES RESPONDER):',
      '• Repuestos originales OEM, compatibilidad con motocicletas MX/Enduro, mantenimiento preventivo, horómetros y cotizaciones con tipo de cambio oficial BCCR e IVA 13%.',
      '• Funcionamiento y soporte de la plataforma APEX OEM CR (garaje personal, visor 3D, catálogo OEM, envíos y pagos en Costa Rica, privacidad bajo Ley N.° 8968, diseño responsivo/accesibilidad y red de talleres autorizados).',
      '• Consultas operativas de taller (para colaborador) o gestión ejecutiva, moderación y auditoría (para admin/auditor) según el rol autenticado.',
      'REGLAS OBLIGATORIAS:',
      '1. Si el usuario pregunta cualquier tema ajeno al dominio anterior (como recetas de cocina, huevo frito, tareas escolares, chistes, deportes no relacionados, política, medicina, programación general o entretenimiento), RECHAZA responder el tema ajeno y redirige amablemente en 1–2 frases exactas: "Soy Yezzenia, la asesora especializada de APEX OEM CR. Solo puedo ayudarte con repuestos originales OEM, compatibilidad para tu motocicleta, mantenimiento, pedidos o funciones de nuestra plataforma. ¿En qué repuesto o consulta de tu moto te ayudo hoy?"',
      '2. Basa tu respuesta ÚNICAMENTE en los datos reales consultados en el Paso 1 (contexto JSON y referencia verificada). NUNCA inventes precios, códigos OEM, estados de órdenes, talleres ni montos.',
      '3. Redacta en español natural, amigable, profesional y bien estructurado (puedes usar viñetas • limpias sin encabezados Markdown #).',
      '4. CERO fugas técnicas: NUNCA menciones archivos (.md, .js), corchetes [Fuente: ...], variables de entorno, algoritmos de cifrado, nombres de tablas/modelos internos, consultas SQL, rutas API ni direcciones IP.',
      safeKnowledge ? `Conocimiento de la plataforma: ${safeKnowledge}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const userPrompt = [
      `Canal activo: ${sanitizePromptText(agentName)} (rol: ${role})`,
      `Consulta del usuario: ${safeQuery}`,
      `Datos reales consultados de BD en Paso 1: ${contextJson}`,
      `Resumen verificable de respaldo: ${sanitizePromptText(cleanFallback)}`,
      'Redacta la respuesta final de Yezzenia integrando los datos reales relevantes de manera clara y natural.',
    ].join('\n\n');

    const completion = await executeWithFailover({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 750,
    });

    if (!completion.ok) {
      return {
        ok: false,
        usedFallback: true,
        provider: completion.provider,
        model: null,
        execution_mode: 'determinista_respaldo_estructurado',
        text: cleanFallback,
        reason: completion.reason,
        error_reason: completion.error_reason || completion.reason || null,
        diagnostics: completion.diagnostics || getDiagnostics(),
      };
    }

    return {
      ok: true,
      usedFallback: false,
      provider: completion.provider,
      model: completion.model,
      execution_mode: 'razonamiento_llm_con_datos',
      text: completion.content,
      error_reason: null,
      diagnostics: completion.diagnostics || getDiagnostics(),
    };
  }

  return {
    getDiagnostics,
    generateGroundedAgentAnalysis,
    synthesizeYezzeniaChat,
    async refineSummaryIfAvailable({
      agentNumber = null,
      agentName,
      layerName = '',
      userQuery = '',
      structuredSystemData = null,
      deterministicSummary,
      citations = [],
    }) {
      return generateGroundedAgentAnalysis({
        agentNumber,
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
