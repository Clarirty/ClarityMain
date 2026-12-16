/**
 * Desafío: La no conformidad que vuelve (Gestión de calidad y auditoría de procesos, escena simulada).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 */
export default {
  id: 'la-no-conformidad-que-vuelve',
  version: 1,
  engine: 'scene',
  title: 'La no conformidad que vuelve',
  competency: 'Gestión de calidad y auditoría de procesos',
  format: 'Escena simulada',
  level: 'Medio',
  minutes: 5,
  summary: 'Por tercera auditoría seguida aparecen pagos sin orden de compra firmada. Responde a la auditora y evita que vuelva a pasar.',
  intro: 'Diana, la auditora interna, encontró otra vez pagos a proveedores sin la orden de compra firmada. Es la tercera auditoría seguida con el mismo hallazgo.',
  tasks: [
    'Responde cada mensaje como lo harías en la vida real.',
    'Busca que la no conformidad no vuelva, no solo cerrarla.',
  ],
  evaluates: ['Análisis de causa raíz', 'Corrección vs. acción correctiva', 'Documentar el procedimiento', 'Verificar la eficacia'],
  scene: {
    channel: 'Reunión de auditoría',
    participants: 'Diana (auditora interna) y Felipe (auxiliar de pagos)',
    note: 'Se evalúa si atacas la causa del problema o solo el síntoma.',
    target: 'causa',
    styles: {
      causa: {
        label: 'Causa raíz', tone: 'ok',
        coach: 'Vas a la causa: preguntas por qué ocurre y propones un cambio en el proceso, con forma de verificarlo.',
        verdict: 'Buscas la causa raíz y la atacas con acciones verificables. Así una no conformidad no vuelve.',
      },
      parche: {
        label: 'Corrección rápida', tone: 'warn',
        coach: 'Corrección rápida: arreglas el caso de hoy, pero el proceso sigue igual y el hallazgo volverá.',
        verdict: 'Tiendes a corregir el síntoma. Practica preguntar "¿por qué pasó?" varias veces antes de proponer la acción.',
      },
      culpa: {
        label: 'Buscar culpables', tone: 'err',
        coach: 'Buscar culpables: señalar a una persona no cambia el proceso y hace que la gente esconda los errores.',
        verdict: 'Tiendes a buscar responsables individuales. Los procesos bien diseñados evitan que el error dependa de una persona.',
      },
    },
    mixed: {
      label: 'Mixto',
      verdict: 'A veces vas a la causa y a veces corriges el síntoma. Busca la constancia: entender por qué pasa, cambiar el proceso y medir si funcionó.',
    },
    steps: [
      {
        who: 'Diana · auditora',
        message: 'Encontramos 14 pagos sin orden de compra firmada. Es la tercera auditoría con el mismo hallazgo. ¿Qué pasó?',
        options: [
          { id: 'a', style: 'culpa', text: 'Felipe es quien paga. Habría que llamarle la atención.', reply: 'Ya hubo llamados de atención las dos veces anteriores y aquí estamos.' },
          { id: 'b', style: 'causa', text: 'No lo sé todavía. Revisemos juntos los 14 casos: ¿qué tienen en común y en qué paso se saltó la firma?', reply: 'Bien. Revisé: en 12 de los 14 la aprobación llegó por WhatsApp.' },
          { id: 'c', style: 'parche', text: 'Hoy mismo consigo las 14 firmas y lo cerramos.', reply: 'Las firmas tardías cierran estos casos, pero no explican por qué se repite.' },
        ],
      },
      {
        who: 'Felipe · auxiliar de pagos',
        message: 'Yo pago cuando el gerente me escribe por WhatsApp que ya aprobó. Si espero la firma, los proveedores se quejan.',
        options: [
          { id: 'a', style: 'parche', text: 'Entonces imprime los chats y adjúntalos como soporte.', reply: 'Puedo hacerlo… pero un chat no es una orden firmada, la auditoría lo seguirá marcando.' },
          { id: 'b', style: 'culpa', text: 'No importa lo que diga el gerente, sin firma no se paga y punto.', reply: 'Y cuando un proveedor importante suspenda el servicio, ¿quién responde?' },
          { id: 'c', style: 'causa', text: 'Entonces la causa es que firmar es más lento que aprobar por chat. ¿Por qué tarda tanto la firma?', reply: 'Porque el gerente firma en papel, y solo pasa por la oficina los viernes.' },
        ],
      },
      {
        who: 'Diana · auditora',
        message: '¿Qué acción propones para que no se repita?',
        options: [
          { id: 'a', style: 'causa', text: 'Que la aprobación sea una firma digital en el sistema, desde el celular, y documentar el paso en el procedimiento de pagos.', reply: 'Eso resuelve por qué se saltaban la firma. Quedan el cambio y el procedimiento actualizado.' },
          { id: 'b', style: 'parche', text: 'Mandar un correo recordando a todos que deben pedir la firma.', reply: 'Ese correo ya se mandó después de las dos auditorías anteriores.' },
          { id: 'c', style: 'culpa', text: 'Una sanción para quien pague sin firma.', reply: 'La sanción no hace que el gerente firme más rápido. El problema seguirá ahí.' },
        ],
      },
      {
        who: 'Diana · auditora',
        message: '¿Y cómo comprobamos que la acción funcionó?',
        options: [
          { id: 'a', style: 'parche', text: 'Si nadie se queja, funcionó.', reply: 'Que nadie se queje no significa que se cumpla.' },
          { id: 'b', style: 'causa', text: 'Revisemos una muestra de pagos cada mes durante tres meses: la meta es cero pagos sin firma. Si aparece alguno, volvemos a analizar.', reply: 'Perfecto: así cerramos la no conformidad con evidencia de eficacia.' },
          { id: 'c', style: 'culpa', text: 'En la próxima auditoría veremos quién vuelve a fallar.', reply: 'Esperar a la próxima auditoría es llegar tarde otra vez.' },
        ],
      },
    ],
  },
};
