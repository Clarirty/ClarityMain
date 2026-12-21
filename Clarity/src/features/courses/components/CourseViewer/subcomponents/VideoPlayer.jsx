import React, { useCallback, useRef, useEffect } from "react";

/**
 * VideoPlayer — Reproductor estricto para videos directos (MP4) y de YouTube.
 * - Impide adelantar hacia adelante (anti-seeking) con capa transparente sobre la línea de tiempo.
 * - Habilita automáticamente el avance en segundo plano al alcanzar el 90%.
 *
 * @param {Object} videoData - Datos del video { provider, url }
 * @param {Function} onProgressUpdate - Callback (progressPercentage, isCompleted)
 */
// Archivos de video que el navegador reproduce directamente (se ignora la consulta de la URL, p. ej. enlaces firmados).
const DIRECT_VIDEO = /\.(mp4|webm|ogg)(\?.*)?$/i;

const VideoPlayer = ({ videoData, onProgressUpdate }) => {
  const videoRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytContainerRef = useRef(null);
  const maxTimeWatchedRef = useRef(0);
  const intervalRef = useRef(null);
  // Siempre el callback más reciente: el intervalo de YouTube vive más que un render y no debe usar uno viejo.
  const progressRef = useRef(onProgressUpdate);
  useEffect(() => { progressRef.current = onProgressUpdate; }, [onProgressUpdate]);

  const videoUrl = videoData?.url || (typeof videoData === "string" ? videoData : "");

  // Extraer ID de YouTube si aplica
  const getYouTubeId = (urlStr) => {
    if (!urlStr) return null;
    const match = urlStr.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/);
    return match ? match[1] : null;
  };

  const ytVideoId = getYouTubeId(videoUrl);

  useEffect(() => {
    maxTimeWatchedRef.current = 0;

    if (intervalRef.current) clearInterval(intervalRef.current);

  }, [videoUrl, ytVideoId]);

  const stopYTTracking = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  // Tracking continuo en segundo plano del reproductor de YouTube
  const startYTTracking = useCallback(() => {
    stopYTTracking();
    intervalRef.current = setInterval(() => {
      if (!ytPlayerRef.current || typeof ytPlayerRef.current.getCurrentTime !== "function") return;

      try {
        const currentTime = ytPlayerRef.current.getCurrentTime() || 0;
        const duration = ytPlayerRef.current.getDuration() || 0;

        // Anti-seeking: regresar al tiempo máximo si salta hacia adelante
        if (currentTime > maxTimeWatchedRef.current + 1.5) {
          ytPlayerRef.current.seekTo(maxTimeWatchedRef.current, true);
          return;
        }

        if (currentTime > maxTimeWatchedRef.current) {
          maxTimeWatchedRef.current = currentTime;
        }

        if (duration > 0) {
          const pct = Math.min(100, Math.floor((maxTimeWatchedRef.current / duration) * 100));
          progressRef.current?.(pct, pct >= 90);
        }
      } catch (err) {
        console.warn("Tracking YouTube interval update:", err);
      }
    }, 500);
  }, [stopYTTracking]);

  // Cargar YouTube IFrame API dinámicamente si es un video de YouTube
  useEffect(() => {
    if (!ytVideoId || !ytContainerRef.current) return;

    let isSubscribed = true;

    const initYTPlayer = () => {
      if (!window.YT || !window.YT.Player) return;

      ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
        videoId: ytVideoId,
        playerVars: {
          controls: 1, 
          rel: 0,
          modestbranding: 1,
        },
        events: {
          onReady: () => {
            if (isSubscribed) startYTTracking();
          },
          onStateChange: (event) => {
            if (!isSubscribed) return;
            if (event.data === window.YT.PlayerState.PLAYING) {
              startYTTracking();
            } else if (event.data === window.YT.PlayerState.PAUSED || event.data === window.YT.PlayerState.ENDED) {
              stopYTTracking();
            }
          },
        },
      });
    };

    if (window.YT && window.YT.Player) {
      initYTPlayer();
    } else {
      if (!document.getElementById("yt-api-script")) {
        const tag = document.createElement("script");
        tag.id = "yt-api-script";
        tag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(tag);
      }
      window.onYouTubeIframeAPIReady = () => {
        if (isSubscribed) initYTPlayer();
      };
    }

    // Iniciar tracking continuo por intervalo constante
    startYTTracking();

    return () => {
      isSubscribed = false;
      stopYTTracking();
      if (ytPlayerRef.current && ytPlayerRef.current.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // El reproductor ya no estaba disponible: no hay nada que liberar.
        }
      }
    };
  }, [ytVideoId, startYTTracking, stopYTTracking]);

  // Manejadores para video directo / MP4
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const currentTime = video.currentTime;
    const duration = video.duration;

    if (currentTime > maxTimeWatchedRef.current + 1.2) {
      video.currentTime = maxTimeWatchedRef.current;
      return;
    }

    if (currentTime > maxTimeWatchedRef.current) {
      maxTimeWatchedRef.current = currentTime;
    }

    if (duration > 0) {
      const pct = Math.min(100, Math.floor((maxTimeWatchedRef.current / duration) * 100));
      progressRef.current?.(pct, pct >= 90);
    }
  };

  const handleSeeking = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (video.currentTime > maxTimeWatchedRef.current) {
      video.currentTime = maxTimeWatchedRef.current;
    }
  };

  // RENDER PARA YOUTUBE
  if (ytVideoId) {
    return (
      <div className="course-video-wrapper-clean">
        <div className="custom-yt-container">
          <div ref={ytContainerRef} className="yt-iframe-placeholder" />
          <div className="yt-overlay-time-blocker" />
        </div>
      </div>
    );
  }

  // Ni YouTube ni un archivo de video: no hay forma de saber cuánto se vio. Antes se daba por visto al instante, sin
  // que se reprodujera nada; ahora la persona lo abre y confirma ella que lo vio.
  if (videoUrl && !DIRECT_VIDEO.test(videoUrl)) {
    return (
      <div className="course-video-wrapper-clean">
        <p>Este video se reproduce en otra página, por eso no podemos seguir tu avance.</p>
        <p>
          <a href={videoUrl} target="_blank" rel="noopener noreferrer">Abrir el video</a>
        </p>
        <button type="button" className="btn btn--primary" onClick={() => progressRef.current?.(100, true)}>
          Ya lo vi, continuar
        </button>
      </div>
    );
  }

  // RENDER PARA VIDEO DIRECTO (MP4)
  return (
    <div className="course-video-wrapper-clean">
      <div className="course-viewer-page__video-wrapper">
        <video
          ref={videoRef}
          onTimeUpdate={handleTimeUpdate}
          onSeeking={handleSeeking}
          className="course-viewer-page__video"
          controls
        >
          <source src={videoUrl} type="video/mp4" />
          Tu navegador no soporta el reproductor de video.
        </video>
        <div className="yt-overlay-time-blocker" />
      </div>
    </div>
  );
};

export default VideoPlayer;
