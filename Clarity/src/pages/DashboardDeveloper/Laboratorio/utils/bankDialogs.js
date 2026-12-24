/**
 * Los diálogos de motivo de las acciones sobre un banco (retirar, regenerar, marcar, pausar): cada una deja su motivo en el registro.
 */
export const DIALOGS = {
  retire: { title: "Retirar banco de preguntas", confirmLabel: "Retirar banco", tone: "danger" },
  regenerate: { title: "Regenerar este banco", confirmLabel: "Regenerar", tone: "default" },
  flag: { title: "Marcar pregunta para revisión", confirmLabel: "Marcar", tone: "default" },
  pause: { title: "Pausar la publicación automática", confirmLabel: "Pausar", tone: "default" },
};

/** La lista «Qué va a pasar» de cada acción. */
export const dialogConsequences = (dialog, companyName) => {
  if (dialog.kind === "retire") return [`«${dialog.bank.positionName ?? dialog.name}» dejará de usarse para nuevas asignaciones.`, "Los exámenes ya entregados no cambian.", "Para volver a usarlo hay que generar otro."];
  if (dialog.kind === "regenerate") return ["Se retira el banco actual y se genera uno nuevo con el contexto vigente.", "Los exámenes ya entregados no cambian."];
  if (dialog.kind === "flag") return ["La pregunta queda marcada en el banco para que se revise al regenerarlo."];
  return [`Mientras esté pausada, ${companyName} no recibirá exámenes automáticos: quedarán en espera hasta que la reanudes.`];
};
