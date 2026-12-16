/**
 * Cuenta cuántas veces cambió el contenido de cada curso en este proceso. La memoria corta de bloques del avance
 * (learningProgressService) la consulta: si el número cambió, descarta lo guardado y lee el curso de nuevo, así
 * que editar o borrar un curso se nota en el siguiente clic y no un minuto después.
 */
const versions = new Map();

export const courseContentVersion = id => versions.get(String(id)) || 0;
export const courseContentChanged = id => { versions.set(String(id), courseContentVersion(id) + 1); };
