import React, { useState } from "react";
import { Link, PlayCircle, AlertCircle, CheckCircle2, X } from "lucide-react";
import "./VideoUploader.css";

/**
 * VideoUploader — Campo para asociar un video a un bloque de contenido.
 * Fase 1: acepta URL externa (YouTube/Vimeo/directo).
 * Fase futura: agregar soporte de upload a Supabase Storage.
 *
 * @param {Object}   value      - { url: string, provider: string, thumbnail: string }
 * @param {Function} onChange   - Callback con el objeto de video actualizado
 * @param {Function} onRemove   - Callback para eliminar el bloque de video
 */
const VideoUploader = ({ value = {}, onChange, onRemove }) => {
  const [inputUrl, setInputUrl] = useState(value?.url || "");
  const [error, setError]       = useState("");

  /**
   * Detecta el proveedor del video a partir de la URL.
   * @param {string} url
   * @returns {'youtube' | 'vimeo' | 'direct' | null}
   */
  const detectProvider = (url) => {
    if (!url) return null;
    if (url.includes("youtube.com") || url.includes("youtu.be")) return "youtube";
    if (url.includes("vimeo.com")) return "vimeo";
    if (url.match(/\.(mp4|webm|ogg)$/i)) return "direct";
    return null;
  };

  /**
   * Extrae el ID de YouTube para generar la thumbnail de preview.
   * @param {string} url
   * @returns {string | null}
   */
  const extractYouTubeId = (url) => {
    const match = url.match(
      /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([^&?/\s]{11})/
    );
    return match ? match[1] : null;
  };

  const handleApply = () => {
    const typedUrl = inputUrl.trim();
    if (!typedUrl) {
      setError("La URL no puede estar vacía.");
      return;
    }
    // El servidor exige http(s): un enlace pegado sin él se completa aquí.
    const trimmedUrl = /^https?:\/\//i.test(typedUrl) ? typedUrl : `https://${typedUrl}`;

    const provider = detectProvider(trimmedUrl);
    if (!provider) {
      setError("URL no reconocida. Usa un enlace de YouTube, Vimeo o un archivo de video directo.");
      return;
    }

    let thumbnail = "";
    if (provider === "youtube") {
      const ytId = extractYouTubeId(trimmedUrl);
      thumbnail = ytId ? `https://img.youtube.com/vi/${ytId}/mqdefault.jpg` : "";
    }

    setError("");
    onChange({ url: trimmedUrl, provider, thumbnail });
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleApply();
    }
  };

  const isConfirmed = !!value?.url;

  return (
    <div className="video-uploader">
      {isConfirmed ? (
        /* Vista de video confirmado con preview */
        <div className="video-preview">
          {value.thumbnail ? (
            <img
              src={value.thumbnail}
              alt="Miniatura del video"
              className="video-preview__thumbnail"
            />
          ) : (
            <div className="video-preview__placeholder">
              <PlayCircle size={32} />
            </div>
          )}
          <div className="video-preview__info">
            <span className="video-preview__provider">{value.provider}</span>
            <p className="video-preview__url" title={value.url}>
              {value.url}
            </p>
            <div className="video-preview__status">
              <CheckCircle2 size={14} />
              <span>Video asociado</span>
            </div>
          </div>
          <button
            type="button"
            className="video-preview__remove"
            onClick={onRemove}
            aria-label="Eliminar video"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        /* Vista de entrada de URL */
        <div className="video-url-input">
          <div className="video-url-input__field-group">
            <Link size={16} className="video-url-input__icon" />
            <input
              type="url"
              className="video-url-input__field"
              placeholder="Pega la URL del video (YouTube, Vimeo...)"
              value={inputUrl}
              onChange={(e) => {
                setInputUrl(e.target.value);
                setError("");
              }}
              onKeyDown={handleKeyDown}
              aria-label="URL del video"
            />
            <button
              type="button"
              className="video-url-input__btn"
              onClick={handleApply}
            >
              Confirmar
            </button>
          </div>
          {error && (
            <p className="video-url-input__error" role="alert">
              <AlertCircle size={13} />
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default VideoUploader;
