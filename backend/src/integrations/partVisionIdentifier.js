import fs from 'node:fs';
import axios from 'axios';
import { Op } from 'sequelize';
import { env } from '../config/env.js';
import { MODERATION_STATUSES, WORKSHOP_APPROVAL_STATUSES } from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  MotorcycleCatalog,
  OemPart,
  Workshop,
  WorkshopInventory,
} from '../models/index.js';
import { exchangeRateService, roundCurrency } from '../services/exchangeRateService.js';

const VISION_TIMEOUT_MS = 7000;

const STOP_WORDS = new Set([
  'para',
  'con',
  'sin',
  'del',
  'las',
  'los',
  'una',
  'uno',
  'unos',
  'unas',
  'que',
  'este',
  'esta',
  'va',
  'en',
  'el',
  'la',
  'de',
  'al',
  'por',
  'muy',
  'como',
  'moto',
  'pieza',
  'repuesto',
  'parte',
]);

const SYNONYM_EXPANSIONS = Object.freeze({
  oring: ['o-ring', 'torica', 'sello', 'viton', 'nbr', 'anillo'],
  'o-ring': ['oring', 'torica', 'sello', 'viton', 'nbr'],
  reten: ['sello', 'labio', 'retencion', 'aceite', 'horquilla'],
  retenes: ['reten', 'sello', 'horquilla', 'ciguenal'],
  empaque: ['junta', 'kit', 'culata', 'tapa', 'cilindro'],
  junta: ['empaque', 'sello', 'o-ring'],
  pipa: ['escape', 'bufanda', 'colector', 'brida'],
  bufanda: ['escape', 'pipa', 'colector'],
  cambios: ['pedal', 'selector', 'caja', 'transmision'],
  catarina: ['corona', 'transmision', 'piñon'],
  pinon: ['piñon', 'salida', 'countershaft', 'ataque'],
  caliper: ['pinza', 'mordaza', 'freno'],
  mordaza: ['pinza', 'caliper', 'freno'],
  shock: ['amortiguador', 'monoshock', 'trasera'],
  barras: ['horquilla', 'suspension', 'delantera'],
  carter: ['drenaje', 'tapon', 'aceite', 'semicarter'],
});

export function normalizeSearchText(text = '') {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.x/\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDimensions(normalizedText = '') {
  const matches = normalizedText.match(
    /\b\d+(?:\.\d+)?x\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?(?:mm)?\b|\b\d{2,3}\s?mm\b/g
  );
  return matches ? [...new Set(matches.map((m) => m.replace(/\s+/g, '')))] : [];
}

function tokenizeKeywords(normalizedText = '') {
  const rawTokens = normalizedText.split(/[\s,/]+/).filter(Boolean);
  const expanded = new Set();

  for (const tok of rawTokens) {
    if (tok.length < 2 || STOP_WORDS.has(tok)) continue;
    expanded.add(tok);
    const syns = SYNONYM_EXPANSIONS[tok];
    if (Array.isArray(syns)) {
      syns.forEach((s) => expanded.add(normalizeSearchText(s)));
    }
  }

  return [...expanded];
}

function inferMaterialAndMounting(partName = '', description = '', systemName = '') {
  const full = `${partName} ${description}`;
  const dimMatch = full.match(/(\d+(?:\.\d+)?\s*x\s*\d+(?:\.\d+)?(?:\s*x\s*\d+(?:\.\d+)?)?\s*mm|\b\d{2}\s*mm\b)/i);
  const materialMatch = full.match(/(Viton(?:\s*\/\s*NBR)?|NBR|EPDM|FKM|PTFE|Grafito|Cobre|Aluminio|Acero|Silicona|SKF\/NOK)/i);

  const mountingLocation = description
    ? description.split('.')[0].trim()
    : `Montaje directo en ${systemName || 'sistema OEM'}`;

  const materialSpecs = [
    materialMatch ? `Material: ${materialMatch[1]}` : null,
    dimMatch ? `Medidas: ${dimMatch[1]}` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Especificación OEM original de fábrica';

  return { mountingLocation, materialSpecs };
}

async function analyzeWithMultimodalVision({
  imagePath = null,
  mimeType = 'image/jpeg',
  description = '',
  bikeLabel = '',
  httpClient = axios,
  openrouterKey = env.ai?.openrouterApiKey || '',
}) {
  if (!openrouterKey || !String(openrouterKey).trim() || !imagePath || !fs.existsSync(imagePath)) {
    return null;
  }

  try {
    const fileBytes = fs.readFileSync(imagePath);
    const base64Data = fileBytes.toString('base64');
    const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

    const response = await httpClient.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: 'openai/gpt-4o-mini',
        temperature: 0.1,
        max_tokens: 240,
        messages: [
          {
            role: 'system',
            content:
              'Eres un especialista en repuestos OEM de motocicletas. Analiza la foto y la descripción del usuario y responde SOLO JSON válido con las llaves: part_type, keywords (array de 4 palabras clave en español), mounting_hint, dimensions_hint.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Motocicleta: ${bikeLabel || 'Motocicleta Enduro/MX'}. Descripción del usuario: ${String(description || '').slice(0, 400)}`,
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${safeMime};base64,${base64Data}`,
                },
              },
            ],
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${openrouterKey.trim()}`,
          'Content-Type': 'application/json',
        },
        timeout: VISION_TIMEOUT_MS,
      }
    );

    const content = response?.data?.choices?.[0]?.message?.content?.trim();
    if (!content) return null;

    const jsonText = content.replace(/^```json\s*|\s*```$/g, '').trim();
    const parsed = JSON.parse(jsonText);
    return {
      provider: 'openrouter_multimodal',
      part_type: parsed.part_type || null,
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      mounting_hint: parsed.mounting_hint || null,
      dimensions_hint: parsed.dimensions_hint || null,
    };
  } catch {
    return null;
  }
}

export function createPartVisionIdentifier({
  partModel = OemPart,
  motoModel = MotorcycleCatalog,
  inventoryModel = WorkshopInventory,
  workshopModel = Workshop,
  rateService = exchangeRateService,
  httpClient = axios,
  openrouterKey = env.ai?.openrouterApiKey || '',
} = {}) {
  return {
    async identifyPart({
      motorcycle_id = null,
      brand = '',
      model = '',
      description = '',
      uploadedFile = null,
    } = {}) {
      const cleanDesc = String(description || '').trim();
      if (!cleanDesc && !uploadedFile?.filename) {
        throw new AppError(
          'Sube una fotografía de la pieza o escribe una descripción de montaje para identificarla.',
          400,
          'IDENTIFICATION_INPUT_REQUIRED'
        );
      }

      const parsedMotoId = motorcycle_id ? Number(motorcycle_id) : null;
      let targetMoto = null;
      if (parsedMotoId && Number.isInteger(parsedMotoId) && parsedMotoId > 0) {
        targetMoto = await motoModel.findByPk(parsedMotoId);
      } else if (brand) {
        targetMoto = await motoModel.findOne({
          where: {
            brand: { [Op.like]: `%${String(brand).trim()}%` },
            ...(model ? { model: { [Op.like]: `%${String(model).trim()}%` } } : {}),
          },
        });
      }

      const bikeLabel = targetMoto
        ? `${targetMoto.brand} ${targetMoto.model} (${targetMoto.year})`
        : [brand, model].filter(Boolean).join(' ');

      const visionResult = await analyzeWithMultimodalVision({
        imagePath: uploadedFile?.path || null,
        mimeType: uploadedFile?.mimetype || 'image/jpeg',
        description: cleanDesc,
        bikeLabel,
        httpClient,
        openrouterKey,
      });

      const combinedQueryText = [
        cleanDesc,
        visionResult?.part_type,
        visionResult?.mounting_hint,
        visionResult?.dimensions_hint,
        ...(visionResult?.keywords || []),
      ]
        .filter(Boolean)
        .join(' ');

      const normalizedQuery = normalizeSearchText(combinedQueryText || 'o-ring sello reten');
      const dimensions = extractDimensions(normalizedQuery);
      const keywords = tokenizeKeywords(normalizedQuery);

      const whereClause = {};
      if (targetMoto?.id) {
        whereClause.motorcycle_id = targetMoto.id;
      }

      const candidates = await partModel.findAll({
        where: whereClause,
        include: [
          {
            model: motoModel,
            as: 'motorcycle',
            attributes: ['id', 'brand', 'model', 'year', 'image_url'],
          },
          {
            model: inventoryModel,
            as: 'workshopOffers',
            where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
            required: false,
            include: [
              {
                model: workshopModel,
                as: 'workshop',
                where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO },
                attributes: ['id', 'business_name', 'province', 'canton'],
                required: false,
              },
            ],
          },
        ],
        limit: targetMoto?.id ? 1000 : 1800,
      });

      if (!candidates || candidates.length === 0) {
        throw new AppError(
          'No existen repuestos OEM cargados para realizar la identificación.',
          404,
          'NO_OEM_PARTS_FOUND'
        );
      }

      const rate = await rateService.getCurrentRate();
      const sellRate = Number(rate?.sell_rate || 512.8);

      const scored = candidates.map((raw) => {
        const p = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
        const normName = normalizeSearchText(p.name);
        const normDesc = normalizeSearchText(p.description);
        const normSys = normalizeSearchText(p.system_name);
        const normCode = normalizeSearchText(p.oem_code);

        let score = 0;

        if (normCode && normalizedQuery.includes(normCode)) {
          score += 65;
        }

        for (const dim of dimensions) {
          const cleanDim = dim.replace(/mm$/i, '');
          if (normName.includes(cleanDim) || normDesc.includes(cleanDim)) {
            score += 42;
          }
        }

        let matchedKeywords = 0;
        for (const kw of keywords) {
          if (normName.includes(kw)) {
            score += 14;
            matchedKeywords += 1;
          } else if (normDesc.includes(kw)) {
            score += 8;
            matchedKeywords += 1;
          } else if (normSys.includes(kw)) {
            score += 9;
          }
        }

        if (
          /o-ring|oring|reten|empaque|sello|junta/.test(normalizedQuery) &&
          p.image_url === '/images/parts/oring-seal.svg'
        ) {
          score += 12;
        }

        if (targetMoto?.id && Number(p.motorcycle_id) === Number(targetMoto.id)) {
          score += 18;
        }

        const approvedOffers = Array.isArray(p.workshopOffers)
          ? p.workshopOffers.filter(
              (o) =>
                o.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION &&
                o.workshop !== null
            )
          : [];
        if (approvedOffers.length > 0) {
          score += 4;
        }

        approvedOffers.sort((a, b) => Number(a.price_usd || 0) - Number(b.price_usd || 0));

        const refUsd = Number(p.reference_usd || 0);
        const refCrc = roundCurrency(refUsd * sellRate);
        const { mountingLocation, materialSpecs } = inferMaterialAndMounting(
          p.name,
          p.description,
          p.system_name
        );

        return {
          rawScore: score,
          matchedKeywords,
          part: {
            id: p.id,
            motorcycle_id: p.motorcycle_id,
            oem_code: p.oem_code,
            name: p.name,
            system_name: p.system_name,
            description: p.description,
            mounting_location: mountingLocation,
            material_specs: materialSpecs,
            image_url: p.image_url,
            reference_usd: refUsd,
            reference_crc: refCrc,
            motorcycle: p.motorcycle || null,
            offers_count: approvedOffers.length,
            best_offer: approvedOffers[0]
              ? {
                  id: approvedOffers[0].id,
                  workshop_id: approvedOffers[0].workshop_id,
                  workshop_name: approvedOffers[0].workshop?.business_name || 'Taller Autorizado',
                  price_usd: Number(approvedOffers[0].price_usd),
                  price_crc: roundCurrency(Number(approvedOffers[0].price_usd) * sellRate),
                  stock_qty: Number(approvedOffers[0].stock_qty || 0),
                  availability_type: approvedOffers[0].availability_type,
                }
              : null,
          },
        };
      });

      scored.sort((a, b) => b.rawScore - a.rawScore);

      const topScore = Math.max(1, scored[0]?.rawScore || 1);
      const topFour = scored.slice(0, 4).map((entry, idx) => {
        const relativeRatio = entry.rawScore / topScore;
        const baseConfidence =
          idx === 0
            ? Math.min(97, Math.max(74, Math.round(68 + entry.matchedKeywords * 7)))
            : Math.min(92, Math.max(54, Math.round(relativeRatio * 88)));

        return {
          ...entry.part,
          similarity_pct: baseConfidence,
        };
      });

      const primary = topFour[0];
      const alternatives = topFour.slice(1, 4);

      const analysisNotes = visionResult?.part_type
        ? `Análisis visual + catálogo OEM detectó "${visionResult.part_type}". Coincidencia principal: ${primary.oem_code}.`
        : `Identificación semántica OEM para ${bikeLabel || 'catálogo maestro'} basada en ubicación y medidas (${keywords.slice(0, 5).join(', ') || 'búsqueda general'}).`;

      return {
        identified_part: {
          ...primary,
          analysis_notes: analysisNotes,
        },
        alternatives,
        uploaded_image_url: uploadedFile?.filename
          ? `/uploads/identifications/${uploadedFile.filename}`
          : null,
        vision_provider: visionResult?.provider || 'semantic_catalog_cr',
        exchange_rate_used: sellRate,
        detected_keywords: keywords.slice(0, 8),
      };
    },
  };
}

export const partVisionIdentifier = createPartVisionIdentifier();
export default partVisionIdentifier;
