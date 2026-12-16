/**
 * Versiones de un curso. Cada versión es una fila de `courses` que apunta a la
 * anterior con `parent_course_id`; para el usuario todas son UN solo curso.
 */

export const versionLabel = (course) => `v${course.version || "1.0"}`;

const createdAt = (course) => new Date(course.created_at || course.createdAt || 0).getTime();

/**
 * Agrupa los cursos en "familias" (un curso y todas sus versiones).
 *
 * - `representative`: la versión más reciente, la que está "en movimiento"
 *   (borrador, en revisión...) y la que muestra la tarjeta del catálogo.
 * - `current`: la versión vigente (aprobada y publicada), o `null` si todavía no hay ninguna.
 * - `versions`: todas, de la más nueva a la más antigua.
 *
 * Si falta el "padre" (p. ej. un profesor que solo ve sus cursos), la versión
 * cuenta como raíz de su propia familia.
 *
 * @param {Array} courses
 * @returns {Array<{ key: string, representative: object, current: object|null, versions: object[] }>}
 */
export function groupCourseFamilies(courses) {
  const byId = new Map(courses.map((course) => [course.id, course]));

  const rootOf = (course) => {
    let current = course;
    const seen = new Set();
    while (current.parent_course_id && byId.has(current.parent_course_id) && !seen.has(current.id)) {
      seen.add(current.id);
      current = byId.get(current.parent_course_id);
    }
    return current;
  };

  const families = new Map();
  for (const course of courses) {
    const root = rootOf(course);
    if (!families.has(root.id)) families.set(root.id, []);
    families.get(root.id).push(course);
  }

  return [...families.entries()].map(([key, members]) => {
    const oldestFirst = [...members].sort((a, b) => createdAt(a) - createdAt(b));
    return {
      key,
      representative: oldestFirst[oldestFirst.length - 1],
      current: oldestFirst.filter((c) => c.review_status === "approved" && c.status === "published").pop() ?? null,
      versions: [...oldestFirst].reverse(),
    };
  });
}
