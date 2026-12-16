import { supabase } from '../../config/supabase.js';
import { HttpError } from '../../utils/httpErrors.js';

// Subida de imágenes de cursos al almacenamiento (bucket 'course-images', que ya debe existir).

// Cada tipo: su extensión y cómo empieza un archivo de verdad de ese tipo (los primeros bytes no se pueden
// inventar sin romper la imagen). El tipo se deduce del contenido: ni el nombre ni el `mimeType` que manda el
// navegador deciden qué se guarda. El formato debe coincidir con el bucket course-images.
const IMAGE_TYPES = {
  'image/png': { ext: 'png', matches: bytes => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/jpeg': { ext: 'jpg', matches: bytes => bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  'image/webp': { ext: 'webp', matches: bytes => bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP' },
};

/**
 * Subida de imágenes a Supabase Storage (bucket 'course-images')
 */
export const uploadCourseImage = async ({ courseId = 'temp', type = 'cover', fileData }, folderPrefix = '', db = supabase) => {
  if (!fileData) {
    throw new HttpError(400, 'fileData en Base64 es requerido.');
  }

  const fileBuffer = Buffer.from(fileData.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  const detected = Object.entries(IMAGE_TYPES).find(([, candidate]) => candidate.matches(fileBuffer));
  if (!detected) throw new HttpError(400, 'El archivo no es una imagen válida (PNG, JPEG o WebP).');
  if (fileBuffer.length > 5 * 1024 * 1024) throw new HttpError(400, 'La imagen no debe superar los 5 MB.');
  const [mimeType, imageType] = detected;

  const folder = type === 'content' ? 'content' : 'cover';
  const filePath = `${folderPrefix}${courseId}/${folder}/${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${imageType.ext}`;

  // Si el bucket no existe se falla con el error del almacenamiento: crearlo aquí lo dejaría público por una
  // mala configuración del despliegue. Se crea a propósito, desde Supabase.
  const { error: uploadError } = await db.storage
    .from('course-images')
    .upload(filePath, fileBuffer, {
      contentType: mimeType,
      cacheControl: '3600',
      upsert: false,
    });
  if (uploadError) throw uploadError;

  const { data: publicUrlData } = db.storage
    .from('course-images')
    .getPublicUrl(filePath);

  return {
    url: publicUrlData.publicUrl,
    path: filePath,
  };
};
