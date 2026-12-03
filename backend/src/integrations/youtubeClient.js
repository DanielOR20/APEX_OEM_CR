import { env } from '../config/env.js';

export const CURATED_MOTO_TUTORIALS = [
  {
    videoId: 'QXDykLfA9rA',
    title: 'How To Adjust Valves on a 2010+ Yamaha YZ250F / YZ450F',
    channelTitle: 'Rocky Mountain ATV MC',
    duration: '14:22',
    category: 'Culata, Válvulas y Distribución',
    keywords: ['yamaha', 'yz450f', 'yz250f', 'culata', 'valvula', 'válvula', 'leva', 'motor', '4t', 'dohc'],
    description: 'Guía paso a paso para medición y calibración de holgura de válvulas DOHC con láminas y shims OEM.',
    thumbnailUrl: 'https://i.ytimg.com/vi/QXDykLfA9rA/hqdefault.jpg',
    embedUrl: 'https://www.youtube.com/embed/QXDykLfA9rA?rel=0',
    watchUrl: 'https://www.youtube.com/watch?v=QXDykLfA9rA',
  },
  {
    videoId: 'TIuC5plvSLA',
    title: 'How To Rebuild the Top End on a 2010+ Yamaha YZ250F / 450F',
    channelTitle: 'Rocky Mountain ATV MC',
    duration: '28:15',
    category: 'Motor, Cilindro y Pistón',
    keywords: ['yamaha', 'yz450f', 'piston', 'pistón', 'cilindro', 'anillo', 'biela', 'bloque', 'motor', 'cárter', 'embrague'],
    description: 'Desmontaje completo de cilindro Nikasil, instalación de pistón forjado, torque de espárragos y sincronización.',
    thumbnailUrl: 'https://i.ytimg.com/vi/TIuC5plvSLA/hqdefault.jpg',
    embedUrl: 'https://www.youtube.com/embed/TIuC5plvSLA?rel=0',
    watchUrl: 'https://www.youtube.com/watch?v=TIuC5plvSLA',
  },
  {
    videoId: 'ykID0WhMzsw',
    title: 'How To Replace Fork Seals on Twin Chamber / Inverted Forks',
    channelTitle: 'Rocky Mountain ATV MC',
    duration: '19:40',
    category: 'Suspensión Delantera KYB / Showa / WP',
    keywords: ['horquilla', 'suspension', 'suspensión', 'reten', 'retén', 'fork', 'kyb', 'showa', 'wp', 'tija', 'manillar', 'honda', 'kawasaki'],
    description: 'Mantenimiento de barras invertidas 48 mm: cambio de retenes de aceite, guardapolvos y purgado de cartucho.',
    thumbnailUrl: 'https://i.ytimg.com/vi/ykID0WhMzsw/hqdefault.jpg',
    embedUrl: 'https://www.youtube.com/embed/ykID0WhMzsw?rel=0',
    watchUrl: 'https://www.youtube.com/watch?v=ykID0WhMzsw',
  },
  {
    videoId: '5LrmCSwRoCs',
    title: 'Motorcycle Chain, Sprockets & Wheel Assembly Replacement',
    channelTitle: 'Rocky Mountain ATV MC',
    duration: '12:08',
    category: 'Ruedas, Transmisión y Frenos',
    keywords: ['rueda', 'corona', 'cadena', 'piñón', 'freno', 'disco', 'pastilla', 'basculante', 'aro', 'buje', 'radios'],
    description: 'Sustitución de corona trasera, piñón de ataque, ajuste de cadena O-Ring y verificación de discos de freno.',
    thumbnailUrl: 'https://i.ytimg.com/vi/5LrmCSwRoCs/hqdefault.jpg',
    embedUrl: 'https://www.youtube.com/embed/5LrmCSwRoCs?rel=0',
    watchUrl: 'https://www.youtube.com/watch?v=5LrmCSwRoCs',
  },
  {
    videoId: 'POAYRnyjxkI',
    title: 'KTM / Husqvarna / GasGas 300 Two-Stroke Top End Rebuild',
    channelTitle: 'Dirt N Iron',
    duration: '16:54',
    category: 'Enduro 2T · Cilindro y Escape',
    keywords: ['ktm', '300', 'exc', 'husqvarna', 'fe', 'gasgas', 'ec', '2t', 'escape', 'silenciador', 'titanio', 'piston', 'radiador'],
    description: 'Reconstrucción superior 2 tiempos TPI/carburada, inspección de válvula de escape y juntas tóricas OEM.',
    thumbnailUrl: 'https://i.ytimg.com/vi/POAYRnyjxkI/hqdefault.jpg',
    embedUrl: 'https://www.youtube.com/embed/POAYRnyjxkI?rel=0',
    watchUrl: 'https://www.youtube.com/watch?v=POAYRnyjxkI',
  },
  {
    videoId: 'Eqg4OqRmHOs',
    title: 'How-To Install Dirt Bike Clutch Plates, Basket & Springs',
    channelTitle: 'BikeBandit',
    duration: '08:45',
    category: 'Embrague y Transmisión',
    keywords: ['embrague', 'clutch', 'tapa', 'carter', 'cárter', 'campana', 'manigueta', 'fricción', 'cable'],
    description: 'Reemplazo de discos de fricción y separadores metálicos, lubricación previa y par de apriete en resortes.',
    thumbnailUrl: 'https://i.ytimg.com/vi/Eqg4OqRmHOs/hqdefault.jpg',
    embedUrl: 'https://www.youtube.com/embed/Eqg4OqRmHOs?rel=0',
    watchUrl: 'https://www.youtube.com/watch?v=Eqg4OqRmHOs',
  },
];

function scoreTutorialByQuery(tutorial, query = '') {
  const normalizedQ = String(query || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!normalizedQ.trim()) return 1;

  const words = normalizedQ.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  let score = 0;

  for (const w of words) {
    if (tutorial.title.toLowerCase().includes(w)) score += 3;
    if (tutorial.category.toLowerCase().includes(w)) score += 2;
    if (tutorial.keywords.some((k) => k.includes(w) || w.includes(k))) score += 4;
  }
  return score;
}

export function createYouTubeClient({
  config = env.integrations.youtube,
  fetchFn = globalThis.fetch,
} = {}) {
  return {
    async searchTutorials(rawQuery = '', { maxResults = 6 } = {}) {
      const cleanQuery = String(rawQuery || '').trim() || 'Yamaha YZ450F OEM maintenance';
      const limit = Math.min(Math.max(Number(maxResults) || 6, 1), 10);
      const startedAt = Date.now();

      if (config.apiKey) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.timeoutMs || 6000);
        try {
          const searchQ = `${cleanQuery} motorcycle installation maintenance tutorial`;
          const url =
            `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true` +
            `&maxResults=${limit}&q=${encodeURIComponent(searchQ)}&key=${encodeURIComponent(config.apiKey)}`;

          const res = await fetchFn(url, { signal: controller.signal });
          if (res.ok) {
            const payload = await res.json();
            const items = (Array.isArray(payload.items) ? payload.items : [])
              .filter((item) => item?.id?.videoId)
              .map((item) => {
                const videoId = item.id.videoId;
                const snippet = item.snippet || {};
                return {
                  videoId,
                  title: snippet.title || 'Tutorial técnico OEM',
                  channelTitle: snippet.channelTitle || 'YouTube Moto Tech',
                  duration: 'HD Video',
                  category: 'Tutorial Técnico YouTube',
                  description: snippet.description || '',
                  publishedAt: snippet.publishedAt || null,
                  thumbnailUrl:
                    snippet.thumbnails?.high?.url ||
                    snippet.thumbnails?.medium?.url ||
                    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                  embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0`,
                  watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
                };
              });

            if (items.length > 0) {
              return {
                ok: true,
                source: 'YOUTUBE_DATA_API_V3',
                query: cleanQuery,
                latency_ms: Date.now() - startedAt,
                videos: items,
              };
            }
          }
        } catch {
          // Respaldo automático con guías técnicas curadas y verificadas
        } finally {
          clearTimeout(timer);
        }
      }

      const ranked = [...CURATED_MOTO_TUTORIALS]
        .map((tut) => ({ tut, score: scoreTutorialByQuery(tut, cleanQuery) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((entry) => entry.tut);

      return {
        ok: true,
        source: 'CURATED_TECHNICAL_GUIDES',
        query: cleanQuery,
        latency_ms: Date.now() - startedAt,
        videos: ranked,
      };
    },
  };
}

export const youtubeClient = createYouTubeClient();
export default youtubeClient;
