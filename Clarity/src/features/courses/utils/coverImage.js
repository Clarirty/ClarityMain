// La portada de un curso se guarda como data URL dentro de la fila del curso, y esa fila viaja en cada lista del
// catálogo. Una foto de 5 MB pesa ~7 MB en base64; se reduce aquí, en el navegador, antes de guardarla. No cambia
// dónde se guarda (eso es una decisión de almacenamiento y privacidad aparte).
export const COVER_MAX_WIDTH = 960;
const COVER_QUALITY = 0.82;

/** Tamaño que cabe en `maxWidth` conservando la proporción; nunca agranda. */
export function fitWithin(width, height, maxWidth = COVER_MAX_WIDTH) {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  if (width <= maxWidth) return { width, height };
  return { width: maxWidth, height: Math.round((height * maxWidth) / width) };
}

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('read'));
  reader.readAsDataURL(file);
});

const loadImage = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('decode'));
  image.src = src;
});

/**
 * Devuelve la portada como data URL, reducida si ayuda. Si el navegador no puede reducirla (sin canvas, formato raro)
 * o el resultado no pesa menos, devuelve la imagen original: nunca empeora ni pierde la portada.
 */
export async function coverDataUrl(file, { maxWidth = COVER_MAX_WIDTH } = {}) {
  const original = await readAsDataUrl(file);
  try {
    const image = await loadImage(original);
    const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight, maxWidth);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext?.('2d');
    if (!context || !width) return original;
    canvas.width = width;
    canvas.height = height;
    // Los PNG con transparencia pasan a JPEG: el fondo transparente se vería negro.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const reduced = canvas.toDataURL('image/jpeg', COVER_QUALITY);
    return reduced.length < original.length ? reduced : original;
  } catch {
    return original;
  }
}
