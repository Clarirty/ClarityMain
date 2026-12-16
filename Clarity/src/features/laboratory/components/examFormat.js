export const formatExamDate = value => (value ? new Date(value).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "");

/** Color de la barra de resultado: menos de 50 % rojo, hasta 79 % ámbar, desde 80 % verde. */
export const resultTone = percentage => (percentage >= 80 ? "high" : percentage >= 50 ? "mid" : "low");
