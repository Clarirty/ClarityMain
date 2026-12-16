/**
 * Rol de la persona dentro de su corporación proveedora ('owner' jefe |
 * 'instructor' profesor), o `null` si no es de ninguna.
 *
 * Viene de `providerRole` (quien entró con rol `provider_*`) o de
 * `providerAccess` (quien conserva otro rol principal y tiene acceso por tabla).
 */
export const getProviderRole = (user) => user?.providerRole ?? user?.providerAccess?.providerRole ?? null;

export const isProviderOwner = (user) => getProviderRole(user) === "owner";
