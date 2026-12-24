/**
 * courseConfig.js
 * Fuente única de verdad para todas las constantes del módulo de cursos.
 * Extender aquí cuando se agreguen nuevos tipos de nivel, estado o bloque de contenido.
 */

export const COURSE_STATUS = [
  { value: "draft",     label: "Borrador" },
  { value: "published", label: "Publicado" },
  { value: "archived",  label: "Archivado" },
];

/**
 * Estado de revisión de un curso de proveedor: nace en borrador, el proveedor
 * lo envía a revisión y Clarity lo aprueba o rechaza. Solo en borrador o
 * rechazado se puede editar o borrar.
 */
export const REVIEW_STATUS = [
  { value: "draft",     label: "Borrador" },
  { value: "in_review", label: "En revisión" },
  { value: "approved",  label: "Aprobado" },
  { value: "rejected",  label: "Rechazado" },
];

export const REVIEW_STATUS_VARIANT = { draft: "warning", in_review: "info", approved: "success", rejected: "danger" };

export const EDITABLE_REVIEW_STATES = ["draft", "rejected"];

/** Eventos del historial de revisión (`course_reviews.event`). */
export const REVIEW_EVENT_LABEL = {
  submitted: "Enviado a revisión",
  withdrawn: "Retirado de revisión",
  claimed: "Revisión tomada",
  released: "Revisión liberada",
  approved: "Aprobado y publicado",
  rejected: "Rechazado",
  version_created: "Versión nueva creada",
};

export const COURSE_CATEGORIES = [
  { value: "tech",        label: "Tecnología" },
  { value: "soft_skills", label: "Habilidades Blandas" },
  { value: "compliance",  label: "Cumplimiento" },
  { value: "ventas",      label: "Ventas y Negocios" },
  { value: "liderazgo",   label: "Liderazgo" },
];

/**
 * Tipos de bloque de contenido disponibles en el editor.
 * Agregar aquí nuevos tipos (quiz, pdf, imagen) sin tocar la BD.
 */
export const CONTENT_BLOCK_TYPES = [
  { type: "rich_text", label: "Texto" },
  { type: "video",     label: "Video" },
  { type: "quiz",      label: "Mini prueba" },
];

/** Clave usada para guardar borradores del wizard en localStorage. */
export const WIZARD_DRAFT_KEY = "clarity_course_wizard_draft";

/** Definición de los pasos del wizard. */
export const WIZARD_STEPS = [
  { label: "Información básica" },
  { label: "Contenido" },
  { label: "Publicación y audiencia" },
];
