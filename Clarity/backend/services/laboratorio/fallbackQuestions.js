/**
 * Preguntas situacionales de respaldo, para cuando la IA no responde o devuelve
 * algo inválido. Son genéricas y no mencionan ninguna competencia. Quien las
 * use debe marcarlas como `source: 'fallback'` para que la UI no las presente
 * como generadas por IA.
 */
const FALLBACK_SCENARIOS = [
  {
    question: 'Durante la fase activa de un proyecto, identificas que una variable clave no está alineada con los parámetros esperados antes de la entrega final al cliente. ¿Cuál es la primera acción que ejecutas?',
    options: [
      'Revisar los registros de entrada, pausar la entrega y comunicar el ajuste necesario con evidencias al líder técnico.',
      'Enviar el entregable en el estado actual para cumplir con el horario y corregirlo solo si se recibe un reclamo.',
      'Delegar la responsabilidad a un compañero sin indagar la causa raíz del inconveniente.',
      'Cancelar la entrega indefinidamente y solicitar una extensión de varias semanas.',
    ],
    correct_index: 0,
  },
  {
    question: 'Surge un imprevisto en la ejecución del flujo de trabajo habitual que amenaza con retrasar la meta del sprint. ¿Cómo reaccionas?',
    options: [
      'Evaluar tres alternativas inmediatas, estimar su impacto en tiempo y proponer la opción más eficiente al equipo.',
      'Ignorar la desviación y continuar ejecutando el procedimiento tal como estaba planeado originalmente.',
      'Modificar de forma unilateral la arquitectura del proyecto en producción sin notificar al equipo.',
      'Detener todo el trabajo hasta que la gerencia intervenga en la reunión semanal.',
    ],
    correct_index: 0,
  },
  {
    question: 'Recibes retroalimentación sobre una discrepancia en el resultado de un análisis clave realizado recientemente. ¿Qué enfoque adoptas?',
    options: [
      'Analizar las fuentes de datos, validar los supuestos iniciales y preparar un reporte con las correcciones fundamentadas.',
      'Argumentar inmediatamente que los criterios de evaluación eran incorrectos.',
      'Desestimar los comentarios recibidos y continuar con la misma metodología.',
      'Transferir la responsabilidad a los proveedores de la información.',
    ],
    correct_index: 0,
  },
];

export function getFallbackSituationalQuestion(skillId, caseIndex) {
  const scenario = FALLBACK_SCENARIOS[caseIndex % FALLBACK_SCENARIOS.length];
  return { skill_id: skillId, ...scenario, source: 'fallback' };
}
