/**
 * Mapeo único de estado -> etiqueta/variante de Badge, puerto de
 * ClarityAuth/lib/status.ts. Un solo lugar para que "Activo", "Pendiente" y
 * "Suspendido" se vean siempre igual en todo el módulo.
 */

/** Estado de acceso de un usuario a una empresa (o al equipo admin). */
export const ACCESS_STATUS_LABEL = {
  active: "Activo",
  pending: "Pendiente",
  inactive: "Suspendido",
};

export const ACCESS_STATUS_VARIANT = {
  active: "success",
  pending: "warning",
  inactive: "danger",
};

/** Estado operativo de la empresa dentro de Clarity Learning (género femenino). */
export const COMPANY_STATUS_LABEL = {
  active: "Activa",
  inactive: "Inactiva",
};

export const COMPANY_STATUS_VARIANT = {
  active: "success",
  inactive: "danger",
};

/** Opciones del filtro "Estado" de las listas de acceso (usuarios y administradores). */
export const ACCESS_STATUS_OPTIONS = Object.entries(ACCESS_STATUS_LABEL).map(([value, label]) => ({ value, label }));

/** Nombre para mostrar de una persona: "Nombre Apellido" o, si no tiene, su correo. */
export const displayName = (user) => [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
