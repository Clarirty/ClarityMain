/** Fecha corta en español: "4 may 2026". */
export const formatDate = (value) => new Date(value).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
