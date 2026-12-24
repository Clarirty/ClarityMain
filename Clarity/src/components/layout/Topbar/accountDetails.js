const ROLE_LABELS = { Developer: "Equipo Clarity", Admin: "Administrador de empresa", Usuario: "Usuario" };

/** Rol, empresa y cargo de la cuenta; lo que la sesión no tenga no se muestra. */
export const accountDetails = (user) => {
  const isProvider = user?.role === "Provider";
  const role = isProvider ? (user.providerRole === "owner" ? "Jefe de proveedor" : "Profesor") : ROLE_LABELS[user?.role];
  return [
    ["Rol", role],
    [isProvider ? "Proveedor" : "Empresa", isProvider ? user.providerName : user?.company],
    ["Cargo", user?.cargo],
  ].filter(([, value]) => Boolean(value));
};
