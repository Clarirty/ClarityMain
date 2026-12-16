import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { sanitizeLessonHtml } from '@/lib/courseContent';

export default function LessonImageGallery({ html }) {
  const images = useMemo(() => {
    const document = new DOMParser().parseFromString(sanitizeLessonHtml(html || ''), 'text/html');
    return [...document.querySelectorAll('img[src]')].map((image, index) => ({
      src: image.getAttribute('src'), alt: image.getAttribute('alt') || `Imagen ${index + 1}`,
    })).filter(image => image.src);
  }, [html]);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  if (!images.length) return null;
  const current = images[index] || images[0];

  return <section className="lesson-image-gallery" aria-label="Imágenes de la lección">
    <button type="button" className="lesson-image-gallery__toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}><Images size={17} aria-hidden="true" /> {open ? 'Ocultar imágenes' : `Ver imágenes (${images.length})`}</button>
    {open && <div className="lesson-image-gallery__viewer">
      <img src={current.src} alt={current.alt} />
      <div className="lesson-image-gallery__controls">
        <span>{current.alt} · {index + 1} de {images.length}</span>
        {images.length > 1 && <div>
          <button type="button" aria-label="Imagen anterior" onClick={() => setIndex(value => (value - 1 + images.length) % images.length)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" aria-label="Imagen siguiente" onClick={() => setIndex(value => (value + 1) % images.length)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>}
      </div>
    </div>}
  </section>;
}
