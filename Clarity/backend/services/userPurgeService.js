/**
 * Borra a una persona de los datos propios de Clarity Learning.
 *
 * - Su fila de `users`. Todo lo suyo (exámenes con sus preguntas,
 *   inscripciones, metas, tickets y borradores) se va por cascada en la base.
 * - Lo que se guarda por correo y no tiene llave hacia `users`: su registro en
 *   la nómina de la empresa y las invitaciones a su correo.
 *
 * Primero la persona: si falla, no se toca nada más y se puede reintentar.
 */
import { removeTicketAttachment } from './ticketAttachments.js';

const escapeLike = value => value.replace(/[\\%_]/g, '\\$&');

async function run(label, query) {
  const { error } = await query;
  if (error) throw new Error(`No se pudo borrar ${label}: ${error.message}`);
}

export async function purgeUserData(db, { lmsUserId, email }) {
  if (lmsUserId) {
    // El FK borra los tickets, pero Storage no forma parte de esa cascada.
    const paths = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await db.from('support_tickets').select('attachment_path').eq('user_id', lmsUserId).range(offset, offset + 499);
      if (error) throw new Error(`No se pudieron consultar los adjuntos de tickets: ${error.message}`);
      paths.push(...(data || []).map(ticket => ticket.attachment_path).filter(Boolean));
      if ((data || []).length < 500) break;
    }
    await run('al usuario (users)', db.from('users').delete().eq('id', lmsUserId));
    for (const path of paths) {
      try { await removeTicketAttachment(db, path); }
      catch (error) { console.error('[usuarios] no se pudo limpiar una imagen de ticket borrado:', error); }
    }
  }

  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail) return;
  await Promise.all([
    run('su registro de empleado (company_roster)', db.from('company_roster').delete().eq('email', normalizedEmail)),
    run('sus invitaciones (user_invitations)', db.from('user_invitations').delete().ilike('email', escapeLike(normalizedEmail))),
  ]);
}
