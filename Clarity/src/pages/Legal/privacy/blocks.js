/** Bloques del documento que entiende LegalPage. */
export const lettered = (...items) => ({ ordered: items, type: "a" });
export const numbered = (...items) => ({ ordered: items, type: "1" });
export const table = (head, rows) => ({ table: { head, rows } });
export const subtitle = (text) => ({ subtitle: text });
