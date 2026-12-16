import React, { Children, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./Carousel.css";

/**
 * Carousel — fila horizontal con desplazamiento suave y flechas.
 * Sirve para listas que pueden crecer mucho (70 cursos, 70 necesidades): en vez
 * de una lista interminable hacia abajo, se recorre de lado. Las flechas solo
 * aparecen si el contenido no cabe; con teclado se llega con Tab a cada tarjeta.
 *
 * @param {string} label     - Nombre accesible de la fila ("Cursos asignados")
 * @param {number} itemWidth - Ancho de cada elemento en px (se encoge en pantallas angostas)
 */
const Carousel = ({ label, itemWidth = 300, className = "", children }) => {
  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const start = track.scrollLeft <= 4;
    const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    setEdges(previous => (previous.start === start && previous.end === end ? previous : { start, end }));
  }, []);

  // El observador avisa al montar y cada vez que cambia el tamaño de la fila o de su contenido.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    Array.from(track.children).forEach(child => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, children]);

  const scrollByPage = direction => {
    const track = trackRef.current;
    if (!track) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: direction * Math.max(track.clientWidth * 0.85, itemWidth), behavior: reduceMotion ? "auto" : "smooth" });
  };

  const overflowing = !(edges.start && edges.end);

  return (
    <div className={["carousel", className].filter(Boolean).join(" ")} style={{ "--carousel-item-width": `${itemWidth}px` }}>
      <div className="carousel__track" ref={trackRef} onScroll={measure} role="group" aria-label={label} tabIndex={-1}>
        {Children.map(children, child => <div className="carousel__item">{child}</div>)}
      </div>
      {overflowing && <>
        <button type="button" className="carousel__arrow carousel__arrow--prev" onClick={() => scrollByPage(-1)} disabled={edges.start} aria-label={`${label}: anteriores`}><ChevronLeft size={18} /></button>
        <button type="button" className="carousel__arrow carousel__arrow--next" onClick={() => scrollByPage(1)} disabled={edges.end} aria-label={`${label}: siguientes`}><ChevronRight size={18} /></button>
      </>}
    </div>
  );
};

export default Carousel;
