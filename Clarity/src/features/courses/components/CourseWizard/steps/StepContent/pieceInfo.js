import { FileText, ListChecks, Video } from "lucide-react";
import { estimateBlockMinutes } from "../../../../utils/estimateCourseDuration";

export const PIECE_TYPES = [
  { type: "rich_text", label: "Lección", icon: FileText, article: "la lección", defaultTitle: "Contenido de lectura" },
  { type: "video", label: "Video", icon: Video, article: "el video", defaultTitle: "Video explicativo" },
  { type: "quiz", label: "Quiz", icon: ListChecks, article: "el quiz", defaultTitle: "Quiz de evaluación" },
];

export const pieceType = (type) => PIECE_TYPES.find((item) => item.type === type) ?? PIECE_TYPES[0];

export const pieceMinutes = (block) => Math.ceil(estimateBlockMinutes(block));

const isHttpUrl = (url) => /^https?:\/\/\S+$/i.test(String(url ?? "").trim());

/**
 * Qué le falta a una pieza para poder publicar ('' si está completa). Solo informa: la regla la aplica el
 * servidor al publicar o enviar a revisión (un borrador puede tener piezas a medias).
 */
export function pieceIssue(block) {
  const data = block?.data ?? {};
  if (block?.type === "video") return isHttpUrl(data.url) ? "" : "Video sin enlace";
  if (block?.type === "quiz") {
    const incomplete = !data.questions?.length || data.questions.some(isQuestionIncomplete);
    return incomplete ? "Quiz con preguntas u opciones vacías" : "";
  }
  const html = String(data.text || "");
  return html.replace(/<[^>]*>|&nbsp;/g, "").trim() || /<img\s/i.test(html) ? "" : "Lección sin contenido";
}

export function isQuestionIncomplete(question) {
  return !question.question?.trim() || Boolean(question.options?.some((option) => !option?.trim()));
}
