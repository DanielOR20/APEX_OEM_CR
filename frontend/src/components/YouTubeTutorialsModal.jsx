import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, PlayCircle, Youtube, AlertCircle } from 'lucide-react';
import { IosModal } from './ui/IosUiControls';
import { extractApiError, httpClient } from '../api/httpClient';

export function YouTubeTutorialsModal({
  open,
  onClose,
  query = '',
  subtitle = 'Guías técnicas paso a paso de montaje y mantenimiento OEM',
}) {
  const [videos, setVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [sourceLabel, setSourceLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;

    async function fetchTutorials() {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await httpClient.get('/integrations/youtube/tutorials', {
          params: { q: query || 'Yamaha YZ450F OEM maintenance', maxResults: 6 },
        });
        const payload = res?.data?.data || {};
        const list = Array.isArray(payload.videos) ? payload.videos : [];
        if (active) {
          setVideos(list);
          setSelectedVideo(list[0] || null);
          setSourceLabel(
            payload.source === 'YOUTUBE_DATA_API_V3'
              ? 'YouTube Data v3 Oficial'
              : 'Guías Técnicas Verificadas'
          );
        }
      } catch (err) {
        if (active) {
          const apiErr = extractApiError(err);
          setErrorMsg(apiErr.message || 'No fue posible cargar los tutoriales en video.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchTutorials();
    return () => {
      active = false;
    };
  }, [open, query]);

  return (
    <IosModal
      open={open}
      onClose={onClose}
      title="Tutoriales de Instalación y Montaje OEM"
      subtitle={subtitle}
      maxWidth="max-w-4xl"
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center py-14 text-xs text-[#52525B]">
          <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" />
          <p className="mt-3 font-semibold text-[#09090B]">
            Buscando guías técnicas en video...
          </p>
        </div>
      ) : errorMsg ? (
        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Reproductor principal */}
          <div className="space-y-3 lg:col-span-7">
            {selectedVideo && (
              <>
                <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#09090B]">
                  <iframe
                    src={selectedVideo.embedUrl}
                    title={selectedVideo.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9] text-[10px]">
                      <Youtube className="h-3 w-3" />
                      {selectedVideo.channelTitle} · {selectedVideo.duration || 'Video HD'}
                    </span>
                    <a
                      href={selectedVideo.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] hover:underline"
                    >
                      Abrir en YouTube
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <h3 className="text-sm font-bold text-[#09090B]">{selectedVideo.title}</h3>
                  {selectedVideo.description && (
                    <p className="text-xs leading-relaxed text-[#52525B]">
                      {selectedVideo.description}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Lista compacta de tutoriales relacionados */}
          <div className="flex flex-col space-y-2 lg:col-span-5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#09090B]">Guías disponibles ({videos.length})</span>
              {sourceLabel && <span className="text-[#52525B]">{sourceLabel}</span>}
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {videos.map((video) => {
                const isSelected = selectedVideo?.videoId === video.videoId;
                return (
                  <button
                    key={video.videoId}
                    type="button"
                    onClick={() => setSelectedVideo(video)}
                    className={`flex w-full items-start gap-2.5 rounded-2xl border p-2 text-left transition ${
                      isSelected
                        ? 'border-[#6D28D9] bg-[#F3E8FF]/60'
                        : 'border-[#E5E7EB] bg-[#FFFFFF] hover:border-[#6D28D9]/45 hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[#09090B]">
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 font-mono-tech text-[9px] text-white">
                        {video.duration || 'HD'}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs font-bold leading-snug text-[#09090B]">
                        {video.title}
                      </p>
                      <div className="mt-1 flex items-center gap-1 text-[10px] text-[#52525B]">
                        <PlayCircle className="h-3 w-3 shrink-0 text-[#6D28D9]" />
                        <span className="truncate">{video.channelTitle}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </IosModal>
  );
}

export default YouTubeTutorialsModal;
