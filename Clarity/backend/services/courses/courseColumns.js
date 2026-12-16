/**
 * Las columnas de `course_catalog` para una LISTA de cursos: todo menos el contenido (`content_blocks`), que pesa
 * decenas o cientos de KB por curso. La lista usa `lesson_count`, que la base calcula al guardar.
 */
export const COURSE_LIST_COLUMNS = [
  'id', 'title', 'description', 'level', 'status', 'version', 'parent_course_id', 'lesson_count', 'duration_hours',
  'thumbnail_url', 'creation_key', 'created_by', 'owner_company_id', 'provider_id', 'visibility', 'review_status',
  'review_notes', 'review_claimed_by', 'review_claimed_at', 'due_days', 'mandatory', 'unlisted', 'published_at',
  'created_at', 'updated_at', 'competencies', 'skill_ids', 'audience_company_ids', 'provider_name', 'review_claimed_name',
].join(',');
