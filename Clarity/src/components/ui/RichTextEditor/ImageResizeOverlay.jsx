import React from "react";
import { AlignLeft, AlignCenter, AlignRight } from "lucide-react";

/**
 * ImageResizeOverlay — Controladores de tamaño estilo Word y barra de alineación para imágenes.
 */
const ImageResizeOverlay = ({
  selectedImg,
  imgWidth,
  onStartResize,
  onAlignImage,
  onDeleteSelectedImg,
}) => {
  if (!selectedImg) return null;

  return (
    <div
      className="image-resize-overlay"
      style={{
        top: `${selectedImg.offsetTop}px`,
        left: `${selectedImg.offsetLeft}px`,
        width: `${selectedImg.offsetWidth}px`,
        height: `${selectedImg.offsetHeight}px`,
      }}
    >
      <div className="resize-handle top-left" onMouseDown={(e) => onStartResize(e, "top-left")} />
      <div className="resize-handle top-right" onMouseDown={(e) => onStartResize(e, "top-right")} />
      <div className="resize-handle bottom-left" onMouseDown={(e) => onStartResize(e, "bottom-left")} />
      <div className="resize-handle bottom-right" onMouseDown={(e) => onStartResize(e, "bottom-right")} />
      
      <div className="img-floating-toolbar">
        <button type="button" onClick={() => onAlignImage("left")} title="Alinear a la izquierda">
          <AlignLeft size={13} />
        </button>
        <button type="button" onClick={() => onAlignImage("center")} title="Centrar">
          <AlignCenter size={13} />
        </button>
        <button type="button" onClick={() => onAlignImage("right")} title="Alinear a la derecha">
          <AlignRight size={13} />
        </button>
        <div className="img-toolbar-divider" />
        <button type="button" className="btn-delete-img" onClick={onDeleteSelectedImg} title="Eliminar imagen">
          🗑️
        </button>
        <span className="resize-badge">{imgWidth}px</span>
      </div>
    </div>
  );
};

export default ImageResizeOverlay;
