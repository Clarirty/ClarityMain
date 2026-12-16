/** Estado de publicación y filtros de Developer › Desafíos (lógica pura, sin componentes). */

/** Estado de publicación de un desafío frente a la versión que está en el código. */
export const publicationState = (challenge) => {
  const publication = challenge.publication;
  if (challenge.visible) return { key: "published", variant: "success", label: `Publicado · versión ${challenge.version}` };
  if (publication?.status === "published") {
    return { key: "outdated", variant: "warning", label: `Versión ${challenge.version} sin publicar (la gente no lo ve; publicada: ${publication.version})` };
  }
  if (publication?.status === "retired") return { key: "retired", variant: "neutral", label: "Retirado" };
  return { key: "draft", variant: "neutral", label: "Sin publicar" };
};

export const STATE_OPTIONS = [
  { value: "needed", label: "Se necesitan (sin publicar)" },
  { value: "published", label: "Publicados" },
  { value: "outdated", label: "Con versión nueva sin publicar" },
  { value: "draft", label: "Sin publicar" },
  { value: "retired", label: "Retirados" },
];

const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
export const uniqueSorted = (values) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "es"));

/** Misma competencia aunque cambien tildes, mayúsculas o espacios (la taxonomía y el catálogo pueden escribirla distinto). */
export const sameCompetency = (a, b) => normalize(a).trim().replace(/\s+/g, " ") === normalize(b).trim().replace(/\s+/g, " ");

/** Aplica búsqueda (título, resumen, competencia o id) y filtros de competencia, formato y estado. */
export const filterChallenges = (challenges, { query, competency, format, state }) => {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return challenges.filter((challenge) => {
    if (competency && challenge.competency !== competency) return false;
    if (format && challenge.format !== format) return false;
    if (state === "needed" ? !(challenge.needed > 0) : state && publicationState(challenge).key !== state) return false;
    const haystack = normalize(`${challenge.title} ${challenge.summary} ${challenge.competency} ${challenge.id}`);
    return words.every((word) => haystack.includes(word));
  });
};
