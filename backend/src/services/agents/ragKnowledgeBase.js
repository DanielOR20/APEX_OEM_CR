import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LegalPolicy } from '../../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_LEGAL_DOCS_DIR = path.resolve(__dirname, '../../../../docs/legal');

const SPANISH_STOPWORDS = new Set([
  'de',
  'la',
  'el',
  'los',
  'las',
  'y',
  'o',
  'en',
  'con',
  'por',
  'para',
  'que',
  'como',
  'cual',
  'cuales',
  'se',
  'un',
  'una',
  'unos',
  'unas',
  'del',
  'al',
  'su',
  'sus',
  'es',
  'son',
  'sobre',
  'mi',
  'me',
  'lo',
  'le',
  'si',
  'no',
  'hay',
  'esta',
  'este',
  'esto',
  'puede',
  'puedo',
  'cuanto',
  'cuando',
  'donde',
]);

export const AUTHORIZED_RAG_DOCUMENTS = Object.freeze([
  {
    id: 'garantia-v1.4-cobertura',
    docTitle: 'Política de Garantía OEM',
    version: 'v1.4',
    category: 'politica',
    keywords: [
      'garantia',
      'originalidad',
      'oem',
      'reclamo',
      'defecto',
      'reposicion',
      'reembolso',
      'evidencia',
      'devolucion',
      'dias',
    ],
    content:
      'Todos los repuestos OEM publicados por talleres aprobados cuentan con declaración obligatoria de originalidad y un plazo mínimo de cobertura indicado en días de garantía por oferta (típicamente 30 a 90 días). Para abrir un reclamo en postventa el comprador debe aportar descripción del defecto y evidencia fotográfica o diagnóstico técnico; la resolución final (reposición o reembolso) requiere aprobación del Administrador y nunca se cierra automáticamente por IA.',
  },
  {
    id: 'privacidad-v2.1-arco',
    docTitle: 'Política de Privacidad Ley N.° 8968',
    version: 'v2.1',
    category: 'politica',
    keywords: [
      'privacidad',
      'ley',
      '8968',
      'prodhab',
      'arco',
      'datos',
      'personales',
      'consentimiento',
      'anonimizacion',
      'baja',
      'supresion',
      'retencion',
      'pii',
    ],
    content:
      'APEX OEM CR cumple la Ley N.° 8968 de Costa Rica y los lineamientos PRODHAB. Todo registro exige consentimiento explícito versionado con IP y finalidad en UserConsent. Bajo los derechos ARCO, la solicitud de supresión anonimiza nombre, correo, teléfono y VIN en UserGarage conservando la integridad referencial contable de órdenes cerradas, salvo retención legal temporal (retenido_legal) cuando existan órdenes en tránsito o reclamos de garantía abiertos.',
  },
  {
    id: 'logistica-v1.2-modalidades',
    docTitle: 'Política Logística y Contacto Directo',
    version: 'v1.2',
    category: 'politica',
    keywords: [
      'logistica',
      'contacto',
      'directo',
      'integral',
      'flete',
      'aereo',
      'aduana',
      'impuestos',
      'iva',
      'arancel',
      'bccr',
      'cambio',
      'tracking',
      'envio',
      'entrega',
      'gam',
      'importacion',
    ],
    content:
      'Existen dos modalidades de adquisición: Modalidad A (Contacto Directo) con 0 cargos logísticos de la plataforma para retiro o coordinación local en Costa Rica; y Modalidad B (Logística Integral Puerta a Puerta) que incluye precio OEM USD, flete aéreo escalonado por peso, tributos estimados de aduana CR (arancel + 13% IVA + gestión aduanal), entrega local GAM/Nacional y conversión oficial a colones mediante tasa venta BCCR. Cada hito (confirmada, despacho_origen, transito_aereo, aduana_cr, ruta_local, entregada) queda registrado de forma inmutable.',
  },
  {
    id: 'manual-ktm-300-2024-tps',
    docTitle: 'Manual Técnico KTM 300 EXC TPI 2024',
    version: 'v2024.1',
    category: 'manual_tecnico',
    keywords: [
      'ktm',
      '300',
      'exc',
      'tpi',
      '2024',
      'sensor',
      'tps',
      '55430038000',
      'acelerador',
      'inyeccion',
      'ralenti',
      'cilindro',
      'motor',
      'mesh_ktm300_tps_sensor_01',
    ],
    content:
      'En la KTM 300 EXC TPI 2024 (293cc 2T), el Sensor TPS OEM código 55430038000 (nodo 3D mesh_ktm300_tps_sensor_01) va montado en el lateral del cuerpo de aceleración y mide el ángulo de apertura de la mariposa para dosificación de inyección TPI y bomba de aceite. Síntomas de falla incluyen ralentí inestable, corte de potencia a medio régimen o testigo FI intermitente. Tras su reemplazo requiere verificación de voltaje base y ajuste en ralentí.',
  },
  {
    id: 'manual-ktm-300-2024-mantenimiento',
    docTitle: 'Manual Técnico KTM 300 EXC TPI 2024',
    version: 'v2024.1',
    category: 'manual_tecnico',
    keywords: [
      'ktm',
      '300',
      'exc',
      'tpi',
      'mantenimiento',
      'filtro',
      'aire',
      'transmision',
      'piston',
      'bujia',
      'enduro',
      'horas',
    ],
    content:
      'Programa de mantenimiento recomendado para KTM 300 EXC TPI 2024 en uso Enduro exigente: limpieza/lubricación de filtro de aire después de cada salida en polvo, cambio de aceite de transmisión (15W-50) cada 15 a 20 horas, inspección de bujía cada 20 horas y revisión de pistón, anillos y válvula de escape cada 60 a 80 horas de operación.',
  },
  {
    id: 'manual-yamaha-yz250f-2023-cilindro-aceite',
    docTitle: 'Manual Técnico Yamaha YZ250F 2023',
    version: 'v2023.1',
    category: 'manual_tecnico',
    keywords: [
      'yamaha',
      'yz250f',
      '2023',
      'cilindro',
      'nikasil',
      '5ta-11311-00-00',
      '5ta113110000',
      'filtro',
      'aceite',
      '5d3-13440-09-00',
      '5d3134400900',
      'lubricacion',
      'torque',
      'motocross',
    ],
    content:
      'Para la Yamaha YZ250F 2023 (250cc 4T DOHC): el Cilindro Nikasil OEM código 5TA-11311-00-00 cuenta con recubrimiento cerámico-níquel de fábrica que NO admite rectificado convencional por abrasión gruesa; ante rayaduras profundas o ovalización fuera de tolerancia debe sustituirse el conjunto OEM completo. El Filtro de Aceite OEM código 5D3-13440-09-00 debe sustituirse junto con el aceite de motor cada 5 a 10 horas de motocross o cada 2 carreras.',
  },
]);

function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value) {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  return [...new Set(normalized.split(' ').filter((t) => t.length >= 2 && !SPANISH_STOPWORDS.has(t)))];
}

/**
 * Lee dinámicamente los archivos Markdown de docs/legal/ y los divide por sección
 * para indexarlos en el motor RAG sin duplicar reglas quemadas.
 */
export function loadMarkdownLegalDocuments(docsDir = DEFAULT_LEGAL_DOCS_DIR) {
  try {
    if (!docsDir || !fs.existsSync(docsDir)) {
      return [];
    }

    const mdFiles = fs
      .readdirSync(docsDir)
      .filter((name) => name.toLowerCase().endsWith('.md'))
      .sort();

    const chunks = [];
    for (const fileName of mdFiles) {
      const fullPath = path.join(docsDir, fileName);
      const rawMarkdown = fs.readFileSync(fullPath, 'utf8');
      const titleMatch = rawMarkdown.match(/^#\s+(.+)$/m);
      const versionMatch = rawMarkdown.match(/\*\*Versi[oó]n[^*]*:\*\*\s*([^\r\n]+)/i);
      const docTitle = titleMatch ? titleMatch[1].trim() : fileName.replace(/\.md$/i, '');
      const version = versionMatch ? versionMatch[1].trim() : fileName;

      const sections = rawMarkdown
        .split(/\r?\n(?=##\s+)/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 40);

      sections.forEach((sectionText, idx) => {
        const headingMatch = sectionText.match(/^##\s+(.+)$/m);
        const heading = headingMatch ? headingMatch[1].trim() : docTitle;
        const cleanBody = sectionText
          .replace(/^#+\s+/gm, '')
          .replace(/\*\*/g, '')
          .replace(/\r?\n+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 950);

        const keywords = tokenize(`${docTitle} ${heading} ${fileName} ${cleanBody}`).slice(0, 28);
        chunks.push({
          id: `doc-${fileName}-${idx + 1}`,
          docTitle: `${docTitle} (${fileName})`,
          version,
          category: 'documento_legal',
          sourceType: 'docs_legal_markdown',
          keywords,
          content: cleanBody,
        });
      });
    }

    return chunks;
  } catch {
    return [];
  }
}

/**
 * Consulta en MySQL las políticas vigentes de LegalPolicy (`legal_policies`) con
 * degradación controlada a vacío si la base de datos no está conectada (ej. unit tests).
 */
export async function loadActiveLegalPoliciesForRag({ policyModel = LegalPolicy } = {}) {
  try {
    if (!policyModel || typeof policyModel.findAll !== 'function') {
      return [];
    }
    const rows = await policyModel.findAll({
      where: { is_active: true },
      order: [['id', 'ASC']],
    });

    return (Array.isArray(rows) ? rows : []).map((raw) => {
      const p = typeof raw?.toJSON === 'function' ? raw.toJSON() : { ...raw };
      const title = String(p.title || `Política ${p.policy_type || 'OEM'}`).trim();
      const version = String(p.version || 'v1.0').trim();
      const content = String(p.content || '').trim();
      const keywords = tokenize(`${title} ${p.policy_type || ''} ${version} ${content}`).slice(0, 30);

      return {
        id: `db-policy-${p.id || p.policy_type}-${version}`,
        docTitle: title,
        version,
        category: 'politica_bd',
        sourceType: 'LegalPolicy_MySQL',
        keywords,
        content,
      };
    });
  } catch {
    return [];
  }
}

function scoreDocuments(documents, query, { topK = 3, minScore = 0.2 } = {}) {
  const normalizedQuery = normalizeText(query);
  const queryTokens = tokenize(query);

  if (queryTokens.length === 0) {
    return { found: false, chunks: [], citations: [], citation_labels: [] };
  }

  const scored = documents
    .map((doc) => {
      const normalizedDocTitle = normalizeText(doc.docTitle);
      const normalizedContent = normalizeText(doc.content);
      const keywordSet = new Set((doc.keywords || []).map((k) => normalizeText(k)));
      const contentTokens = new Set(tokenize(`${doc.docTitle} ${doc.content}`));

      let keywordMatches = 0;
      let contentMatches = 0;
      let exactCodeMatch = 0;

      for (const token of queryTokens) {
        if (keywordSet.has(token)) {
          keywordMatches += 1;
        }
        if (contentTokens.has(token)) {
          contentMatches += 1;
        }
        if (token.length >= 6 && normalizedContent.includes(token)) {
          exactCodeMatch += 1;
        }
      }

      const titlePhraseBonus = normalizedQuery.includes(normalizedDocTitle) ? 0.35 : 0;
      const keywordScore = keywordMatches / Math.max(queryTokens.length, 1);
      const contentScore = contentMatches / Math.max(queryTokens.length, 1);
      const codeBonus = exactCodeMatch > 0 ? 0.45 : 0;

      const score = Math.min(
        1,
        keywordScore * 0.55 + contentScore * 0.35 + titlePhraseBonus + codeBonus
      );

      return {
        ...doc,
        citation: `[Fuente: ${doc.docTitle} ${doc.version}]`,
        score: Math.round(score * 1000) / 1000,
      };
    })
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (scored.length === 0) {
    return {
      found: false,
      chunks: [],
      citations: [],
      citation_labels: [],
    };
  }

  const seenCitationKeys = new Set();
  const citations = [];
  const citationLabels = [];
  for (const chunk of scored) {
    const source = String(chunk.sourceType || chunk.category || 'authorized_corpus');
    const title = String(chunk.docTitle || 'Documento Técnico OEM');
    const version = String(chunk.version || 'v1.0');
    const dedupKey = `${source}|${title}|${version}`;
    if (!seenCitationKeys.has(dedupKey)) {
      seenCitationKeys.add(dedupKey);
      citations.push({ source, title, version });
      citationLabels.push(chunk.citation || `[Fuente: ${title} ${version}]`);
    }
  }

  return {
    found: true,
    chunks: scored,
    citations,
    citation_labels: citationLabels,
  };
}

/**
 * Versión síncrona retrocompatible: indexa el corpus base autorizado + docs/legal/*.md en disco.
 */
export function retrieveAuthorizedChunks(
  query,
  { topK = 3, minScore = 0.2, docsDir = DEFAULT_LEGAL_DOCS_DIR } = {}
) {
  const markdownDocs = loadMarkdownLegalDocuments(docsDir);
  const corpus = [...AUTHORIZED_RAG_DOCUMENTS, ...markdownDocs];
  return scoreDocuments(corpus, query, { topK, minScore });
}

/**
 * Versión asíncrona completa para runtime en agentes: indexa dinámicamente
 * los registros vigentes de LegalPolicy en MySQL + archivos Markdown de docs/legal/ + corpus técnico base.
 */
export async function retrieveAuthorizedChunksLive(
  query,
  {
    topK = 3,
    minScore = 0.2,
    policyModel = LegalPolicy,
    docsDir = DEFAULT_LEGAL_DOCS_DIR,
  } = {}
) {
  const [dbPolicies, markdownDocs] = await Promise.all([
    loadActiveLegalPoliciesForRag({ policyModel }),
    Promise.resolve(loadMarkdownLegalDocuments(docsDir)),
  ]);

  const corpus = [...dbPolicies, ...markdownDocs, ...AUTHORIZED_RAG_DOCUMENTS];
  return scoreDocuments(corpus, query, { topK, minScore });
}
