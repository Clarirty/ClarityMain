import { useEffect } from "react";

export const SITE_URL = "https://www.claritylearning.co";

/** Crea o actualiza una etiqueta del <head> identificada por `selector`. */
function upsertTag(selector, tagName, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement(tagName);
    document.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
}

/**
 * Título, descripción y dirección canónica de la página actual. El navegador y Google leen estas etiquetas
 * al cambiar de ruta; las de `index.html` son las de la portada y sirven de respaldo.
 */
export function usePageMeta({ title, description, path = "/" }) {
  useEffect(() => {
    const url = `${SITE_URL}${path === "/" ? "/" : path}`;
    document.title = title;
    upsertTag('meta[name="description"]', "meta", { name: "description", content: description });
    upsertTag('link[rel="canonical"]', "link", { rel: "canonical", href: url });
    upsertTag('meta[property="og:title"]', "meta", { property: "og:title", content: title });
    upsertTag('meta[property="og:description"]', "meta", { property: "og:description", content: description });
    upsertTag('meta[property="og:url"]', "meta", { property: "og:url", content: url });
  }, [title, description, path]);
}
