import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from '../middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PROJECT_ROOT = path.resolve(__dirname, '../../../');

const DOCUMENT_CATALOG = [
  {
    slug: 'ley-8968-proteccion-datos',
    category: 'legal',
    law_badge: 'Ley N.° 8968 · PRODHAB',
    relativePath: 'docs/legal/01_LEY_8968_PROTECCION_DATOS_Y_ARCO.md',
    defaultTitle: 'Ley N.° 8968: Protección de Datos y Derechos ARCO',
  },
  {
    slug: 'ley-8454-firma-digital',
    category: 'legal',
    law_badge: 'Ley N.° 8454 · Equivalencia Digital',
    relativePath: 'docs/legal/02_LEY_8454_FIRMA_DIGITAL_Y_DOCUMENTOS_ELECTRONICOS.md',
    defaultTitle: 'Ley N.° 8454: Firma Digital y Documentos Electrónicos',
  },
  {
    slug: 'ley-7472-defensa-consumidor',
    category: 'legal',
    law_badge: 'Ley N.° 7472 · Consumidor CR',
    relativePath: 'docs/legal/03_LEY_7472_DEFENSA_CONSUMIDOR_Y_COMERCIO_ELECTRONICO.md',
    defaultTitle: 'Ley N.° 7472: Defensa del Consumidor y Comercio Electrónico',
  },
  {
    slug: 'terminos-convenios-talleres',
    category: 'legal',
    law_badge: 'Contratos · Lealtad 4=1',
    relativePath: 'docs/legal/04_TERMINOS_CONDICIONES_Y_CONVENIOS_TALLERES.md',
    defaultTitle: 'Términos, Condiciones y Convenios con Talleres Colaboradores',
  },
  {
    slug: 'inventario-datos-ley-8968',
    category: 'governance',
    law_badge: 'Gobernanza · Inventario PII',
    relativePath: 'docs/governance/01_INVENTARIO_DATOS_LEY_8968.md',
    defaultTitle: 'Inventario de Datos Personales (Ley N.° 8968)',
  },
  {
    slug: 'matriz-riesgos-owasp',
    category: 'governance',
    law_badge: 'Gobernanza · OWASP',
    relativePath: 'docs/governance/02_MATRIZ_RIESGOS_OWASP_Y_OPERACION.md',
    defaultTitle: 'Matriz de Riesgos OWASP y Operación',
  },
  {
    slug: 'decisiones-arquitectura-adr',
    category: 'governance',
    law_badge: 'Gobernanza · ADR',
    relativePath: 'docs/governance/03_DECISIONES_ARQUITECTURA_ADR.md',
    defaultTitle: 'Decisiones de Arquitectura (ADR)',
  },
  {
    slug: 'security-policy-owasp',
    category: 'security',
    law_badge: 'Seguridad · OWASP Top 10',
    relativePath: 'SECURITY.md',
    defaultTitle: 'Política de Seguridad y Divulgación Responsable (SECURITY.md)',
  },
];

function extractMarkdownTitle(content, fallback) {
  const match = String(content || '').match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : fallback;
}

export function createGovernanceController({ projectRoot = DEFAULT_PROJECT_ROOT } = {}) {
  async function loadSingleDocument(spec) {
    const absPath = path.resolve(projectRoot, spec.relativePath);
    if (!absPath.startsWith(path.resolve(projectRoot))) {
      throw new AppError('Ruta documental fuera de límite permitido.', 403, 'FORBIDDEN_DOC_PATH');
    }

    const [content, stat] = await Promise.all([fs.readFile(absPath, 'utf8'), fs.stat(absPath)]);
    return {
      slug: spec.slug,
      category: spec.category,
      law_badge: spec.law_badge,
      filename: path.basename(spec.relativePath),
      relative_path: spec.relativePath,
      title: extractMarkdownTitle(content, spec.defaultTitle),
      updated_at: stat.mtime?.toISOString() || new Date().toISOString(),
      size_bytes: Buffer.byteLength(content, 'utf8'),
      content,
    };
  }

  return {
    async listDocuments(_req, res, next) {
      try {
        const settled = await Promise.allSettled(
          DOCUMENT_CATALOG.map((spec) => loadSingleDocument(spec))
        );
        const documents = settled
          .filter((r) => r.status === 'fulfilled')
          .map((r) => r.value);

        return res.status(200).json({
          success: true,
          data: {
            total: documents.length,
            categories: ['legal', 'governance', 'security'],
            items: documents,
          },
        });
      } catch (error) {
        return next(error);
      }
    },

    async downloadDocument(req, res, next) {
      try {
        const slug = String(req.params?.slug || '').trim().toLowerCase();
        const spec = DOCUMENT_CATALOG.find((entry) => entry.slug === slug);
        if (!spec) {
          throw new AppError(
            `Documento legal o de gobernanza "${slug}" no encontrado.`,
            404,
            'GOVERNANCE_DOCUMENT_NOT_FOUND'
          );
        }

        const doc = await loadSingleDocument(spec);
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${doc.filename}"`);
        return res.status(200).send(doc.content);
      } catch (error) {
        return next(error);
      }
    },
  };
}

export const governanceController = createGovernanceController();
export const listGovernanceDocuments = (...args) =>
  governanceController.listDocuments(...args);
export const downloadGovernanceDocument = (...args) =>
  governanceController.downloadDocument(...args);

export default governanceController;
