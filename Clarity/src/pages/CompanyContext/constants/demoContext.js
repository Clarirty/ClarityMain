/**
 * Datos de ejemplo para ver "Información de la empresa" completa. Solo se usan
 * en desarrollo, con `?demo=1` en la URL (ver InfoEmpresa.jsx); no tocan la base.
 */
export const DEMO_CONTEXT = {
  answers: {
    activity: {
      final: "La empresa es una distribuidora de insumos médicos con sede en Bogotá. Vende equipos y material de curación a clínicas y hospitales privados de la región andina, con aproximadamente 120 clientes activos.",
    },
  },
  // Ubicación sin completar (se elige de las ciudades de Colombia), para ver el estado "Pendiente" con su botón.
  details: { industry: "Distribución de insumos médicos" },
  completedByEmail: "ana.gomez@empresa.com",
  completedAt: "2026-10-17T15:00:00Z",
  updatedAt: "2026-10-17T16:20:00Z",
  overview: { members: 62, positions: 8, pendingInvitations: 5 },
  profile: {
    objectives: [
      { text: "Reducir los errores en el despacho de pedidos", target: "30 %", deadline: "Antes de diciembre" },
      { text: "Lograr que el equipo comercial maneje el nuevo CRM", target: null, deadline: "Primer semestre" },
      { text: "Preparar coordinadores para asumir cargos de jefatura", target: "3 personas", deadline: null },
    ],
    gaps: [
      "El equipo de bodega comete errores al registrar inventario porque no domina el sistema.",
      "Los vendedores nuevos tardan mucho en cerrar su primera venta.",
      "Hay poca comunicación entre ventas y logística.",
    ],
    team: {
      size: "Cerca de 60 personas",
      areas: ["Bodega y logística", "Ventas", "Administración"],
      experience: "La mayoría lleva más de tres años en la empresa",
      digitalLevel: "Manejo básico de herramientas digitales",
    },
    values: ["Puntualidad", "Servicio al cliente", "Trabajo en equipo", "Ejemplos prácticos y cercanos a la operación diaria"],
    tools: ["SAP (inventario)", "Zoho CRM (ventas)"],
  },
};
