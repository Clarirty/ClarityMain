/**
 * Solo quien se capacita: una persona con rol `Usuario`, o un Admin cuya empresa activó "los administradores también se
 * capacitan" (`adminsTrain`). Sin esto, un Admin que no se capacita (o cualquier otro rol) podía inscribirse a cursos,
 * practicar y hacer exámenes llamando a la API, aunque la app no le ofrezca ese panel.
 * Va DESPUÉS de `requireAuth`, que deja `req.identity`.
 */
export function requireLearner(req, res, next) {
  const identity = req.identity;
  if (identity?.role === 'Usuario' || (identity?.role === 'Admin' && identity.adminsTrain)) return next();
  return res.status(403).json({ error: 'Tu cuenta no tiene el aprendizaje habilitado.' });
}
