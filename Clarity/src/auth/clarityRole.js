/**
 * El equipo interno de Clarity tiene dos niveles en WorkOS: `admin` y `member`. El `member` no puede ejecutar acciones
 * destructivas (suspender empresas o proveedores, invitar o retirar al equipo): el servidor responde 403.
 * Solo se oculta cuando consta que es `member`; si el rol no llega, decide el servidor.
 */
export const canRunTeamActions = (user) => user?.clarityRole !== "member";
