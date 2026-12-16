/**
 * Desafío: El informe que nunca llega (comunicación asertiva, escena simulada).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva,
 * y quien lo tenga a medias empieza la escena de nuevo (sus puntajes anteriores se conservan).
 */
export default {
  id: 'el-informe-que-nunca-llega',
  version: 1,
  engine: 'scene',
  title: 'El informe que nunca llega',
  competency: 'Comunicación asertiva y escucha activa',
  format: 'Escena simulada',
  level: 'Medio',
  minutes: 5,
  summary: 'Un colega se retrasa por tercera vez y tu jefa pregunta por el informe. Elige cómo responder en el chat del equipo.',
  intro: 'Llevas dos semanas esperando los datos de Andrés para cerrar el informe. Hoy venció la fecha y es la tercera vez que se retrasa.',
  tasks: [
    'Responde cada mensaje como lo harías en la vida real.',
    'Lee la reacción de la otra persona y el comentario de qué pasó.',
  ],
  evaluates: ['Describir hechos sin juicios', 'Expresar el impacto', 'Hacer una petición concreta'],
  scene: {
    channel: 'Chat del equipo',
    participants: 'Marcela (jefa) y Andrés (colega)',
    note: 'Aquí no hay una fórmula única: se evalúa el estilo de cada respuesta, no una palabra exacta.',
    target: 'asertivo',
    styles: {
      asertivo: {
        label: 'Asertivo', tone: 'ok',
        coach: 'Estilo asertivo. Describes el hecho, dices el impacto y haces una petición concreta.',
        verdict: 'Describes hechos, dices el impacto y haces una petición concreta. Eso es lo que buscamos.',
      },
      pasivo: {
        label: 'Pasivo', tone: 'warn',
        coach: 'Estilo pasivo. Evitas el conflicto, pero no dices cómo te afecta. Lo más probable es que se repita.',
        verdict: 'Tiendes a evitar el conflicto. Practica decir qué te afecta y qué necesitas, con una petición concreta.',
      },
      agresivo: {
        label: 'Agresivo', tone: 'err',
        coach: 'Estilo agresivo. Usas juicios como "siempre" y la otra persona se pone a la defensiva.',
        verdict: 'Tiendes a usar juicios como "siempre" o "nunca". Practica describir el hecho sin acusar.',
      },
    },
    mixed: {
      label: 'Mixto',
      verdict: 'Tus respuestas cambian según la situación. Busca la constancia: describir el hecho, expresar el impacto y pedir algo concreto.',
    },
    steps: [
      {
        who: 'Andrés · colega',
        message: 'Oye, te paso los datos mañana a primera hora, ¿va?',
        options: [
          { id: 'a', style: 'agresivo', text: 'Otra vez tarde. Siempre me dejas colgada, así no se puede trabajar.', reply: 'Uy, tampoco es para tanto. Estás exagerando.' },
          { id: 'b', style: 'asertivo', text: 'Entiendo que se complicó. Es la tercera vez que los datos llegan después de la fecha y me deja poco tiempo para revisar. ¿Acordamos una fecha que sí puedas cumplir?', reply: 'Tienes razón, se me juntó todo. Mañana a las 9 sin falta, y fijamos fechas realistas.' },
          { id: 'c', style: 'pasivo', text: 'Tranquilo, no pasa nada. Cuando puedas.', reply: 'Gracias, eres lo máximo.' },
        ],
      },
      {
        who: 'Marcela · jefa',
        message: 'El informe sigue sin cerrar. ¿Qué pasó?',
        options: [
          { id: 'a', style: 'asertivo', text: 'Dependemos de los datos de Andrés, que llegan mañana a las 9. Propongo cerrar el informe el jueves y dejar las fechas por escrito.', reply: 'Perfecto, hagámoslo así. Gracias por la claridad.' },
          { id: 'b', style: 'pasivo', text: 'Fue mi culpa, no volverá a pasar.', reply: 'Está bien, pero necesito saber qué va a cambiar para que no se repita.' },
          { id: 'c', style: 'agresivo', text: 'Pregúntale a Andrés, yo no tengo la culpa.', reply: 'No busco culpables, busco una solución.' },
        ],
      },
      {
        who: 'Andrés · colega',
        message: 'Perdón por lo del informe. ¿Algo más que necesites de mí?',
        options: [
          { id: 'a', style: 'pasivo', text: 'No, nada, todo bien.', reply: 'Ok, entonces seguimos igual.' },
          { id: 'b', style: 'agresivo', text: 'Sí, que te organices mejor.', reply: 'Mmm, ok.' },
          { id: 'c', style: 'asertivo', text: 'Sí: acordemos fechas por escrito y avísame con un día de anticipación si hay retraso.', reply: 'Hecho. Lo agrego a mi calendario.' },
        ],
      },
    ],
  },
};
