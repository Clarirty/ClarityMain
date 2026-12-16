/**
 * Desafío: El sprint del cierre (Jira, tablero simulado).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 */
export default {
  id: 'el-sprint-del-cierre',
  version: 1,
  engine: 'decisions',
  title: 'El sprint del cierre',
  competency: 'Jira',
  format: 'Tablero de tareas',
  level: 'Medio',
  minutes: 6,
  summary: 'Mitad del sprint de cierre contable: llega una urgencia, una tarea se bloquea y alguien quiere empezar algo grande. Decide en el tablero.',
  intro: 'El equipo contable trabaja el cierre de noviembre en sprints de dos semanas en Jira. Vas por la mitad del Sprint 23 y el tablero empieza a complicarse.',
  tasks: [
    'Decide qué harías en el tablero en cada situación.',
    'Mira cómo queda el sprint y lee el porqué de cada decisión.',
  ],
  evaluates: ['Cambios de alcance', 'Bloqueos visibles', 'Límite de trabajo en curso', 'Mejora continua'],
  decisions: {
    note: 'Los números en cada tarjeta son puntos de historia: el tamaño relativo del trabajo.',
    workspace: {
      kind: 'board',
      file: 'CONT · Sprint 23 (cierre de noviembre)',
      columns: [
        { id: 'backlog', title: 'Backlog' },
        { id: 'todo', title: 'Por hacer' },
        { id: 'doing', title: 'En curso', limit: 3 },
        { id: 'review', title: 'En revisión' },
        { id: 'done', title: 'Hecho' },
      ],
      cards: [
        { id: 'cont-105', title: 'Depurar cuentas por cobrar antiguas', column: 'backlog', tag: 'Cartera', points: 8 },
        { id: 'cont-103', title: 'Provisión de prima de servicios', column: 'todo', tag: 'Nómina', points: 3, owner: 'LP' },
        { id: 'cont-104', title: 'Informe de gastos para gerencia', column: 'todo', tag: 'Reportes', points: 5, owner: 'AM' },
        { id: 'cont-101', title: 'Conciliación bancaria Bancolombia', column: 'doing', tag: 'Bancos', points: 3, owner: 'AM' },
        { id: 'cont-102', title: 'Causación de facturas de proveedores', column: 'doing', tag: 'Cuentas por pagar', points: 5, owner: 'JR' },
        { id: 'cont-109', title: 'Ajuste de inventario de papelería', column: 'doing', tag: 'Inventario', points: 2, owner: 'LP' },
        { id: 'cont-106', title: 'Cierre de caja menor', column: 'review', tag: 'Tesorería', points: 2, owner: 'JR' },
        { id: 'cont-107', title: 'Ajuste por diferencia en cambio', column: 'done', tag: 'Moneda extranjera', points: 3, owner: 'AM' },
      ],
    },
    steps: [
      {
        title: 'Llega una urgencia',
        prompt: 'Gerencia pide para hoy un certificado de retención para un cliente grande (unos 3 puntos). El sprint ya está lleno. ¿Qué haces?',
        options: [
          { id: 'a', grade: 'bad', text: 'Lo hago por fuera de Jira para no desordenar el sprint', feedback: 'El trabajo existe aunque no esté en el tablero: el equipo no lo ve, nadie entiende por qué se atrasan otras tareas y en la retrospectiva no aparece.' },
          { id: 'b', grade: 'best', text: 'Creo la tarea, la acuerdo con quien prioriza y devuelvo al backlog una tarea de tamaño parecido que nadie ha empezado', feedback: 'Así se maneja un cambio de alcance: lo urgente entra visible y el compromiso del sprint sigue siendo realista.', patch: { add: [{ id: 'cont-110', title: 'Certificado de retención · cliente', column: 'todo', tag: 'Urgente', points: 3, owner: 'LP' }], move: [{ card: 'cont-103', column: 'backlog' }], highlight: ['cont-110', 'cont-103'] } },
          { id: 'c', grade: 'ok', text: 'Creo la tarea y la meto al sprint sin sacar nada', feedback: 'Bien que quede visible, pero el sprint ahora tiene más trabajo del que cabe: algo se va a quedar sin terminar y nadie decidió qué.', patch: { add: [{ id: 'cont-110', title: 'Certificado de retención · cliente', column: 'todo', tag: 'Urgente', points: 3, owner: 'LP' }], highlight: ['cont-110'] } },
        ],
      },
      {
        title: 'Una tarea se atasca',
        prompt: 'La causación de facturas lleva tres días quieta: faltan 12 facturas del proveedor de transporte. Nadie más lo sabe. ¿Qué haces?',
        focus: ['cont-102'],
        options: [
          { id: 'a', grade: 'bad', text: 'La devuelvo a "Por hacer" para que no se vea atascada', feedback: 'Esconder el bloqueo no lo resuelve: el tablero miente y el problema aparece el último día del sprint.', patch: { move: [{ card: 'cont-102', column: 'todo' }], highlight: ['cont-102'] } },
          { id: 'b', grade: 'ok', text: 'Dejo un comentario en la tarea explicando qué falta', feedback: 'Queda registrado, pero un comentario no se ve desde el tablero. Márcala como bloqueada para que salte a la vista.', patch: { highlight: ['cont-102'] } },
          { id: 'c', grade: 'best', text: 'La marco como bloqueada con el motivo, lo digo en la daily y acordamos quién le escribe hoy al proveedor', feedback: 'Exacto: el bloqueo es visible para todos, tiene un responsable y una acción con fecha.', patch: { update: [{ card: 'cont-102', flag: 'Bloqueada: faltan 12 facturas de Transportes del Valle' }], highlight: ['cont-102'] } },
        ],
      },
      {
        title: 'Alguien quiere empezar algo grande',
        prompt: '"En curso" ya tiene 3 tareas (su límite). Un compañero quiere empezar hoy la depuración de cartera, de 8 puntos. ¿Qué propones?',
        focus: ['cont-105'],
        options: [
          { id: 'a', grade: 'best', text: 'Primero terminamos lo que está en curso: le pido que revise el cierre de caja menor para pasarlo a Hecho', feedback: 'Así se respeta el límite: se termina antes de empezar. Una tarea hecha vale más que tres a medias.', patch: { move: [{ card: 'cont-106', column: 'done' }], highlight: ['cont-106'] } },
          { id: 'b', grade: 'bad', text: 'Que la empiece: así adelantamos', feedback: 'Con 4 tareas en curso el equipo cambia de contexto todo el día y todo avanza más lento. El límite existe para eso.', patch: { move: [{ card: 'cont-105', column: 'doing' }], update: [{ card: 'cont-105', owner: 'JR' }], highlight: ['cont-105'] } },
          { id: 'c', grade: 'ok', text: 'Que la divida en tareas más pequeñas en el backlog para el próximo sprint', feedback: 'Dividirla es buena idea, pero no responde lo de hoy: tu compañero tiene capacidad y hay una tarea en revisión esperando.', patch: { update: [{ card: 'cont-105', title: 'Depurar cartera (dividir en 3 tareas)' }], highlight: ['cont-105'] } },
        ],
      },
      {
        title: 'La retrospectiva',
        prompt: 'Es el tercer sprint en que la conciliación bancaria termina tarde. ¿Qué llevas a la retrospectiva?',
        focus: ['cont-101'],
        options: [
          { id: 'a', grade: 'ok', text: 'Que la estimemos con más puntos la próxima vez', feedback: 'Ajustar la estimación ayuda a planear, pero no ataca la causa: la tarea seguirá esperando lo mismo.' },
          { id: 'b', grade: 'best', text: 'La causa: los extractos llegan el día 3. Propongo una tarea recurrente para pedirlos el día 1, con responsable', feedback: 'Eso es mejora continua: una causa concreta, una acción pequeña y alguien a cargo. En el próximo sprint se ve si funcionó.', patch: { add: [{ id: 'cont-111', title: 'Pedir extractos bancarios el día 1', column: 'backlog', tag: 'Mejora', points: 1, owner: 'AM' }], highlight: ['cont-111'] } },
          { id: 'c', grade: 'bad', text: 'Nada: es culpa del banco y no depende de nosotros', feedback: 'Siempre hay algo que sí depende del equipo. Sin acción, el próximo sprint vuelve a pasar lo mismo.' },
        ],
      },
    ],
    outcomes: {
      high: { label: 'Sprint bajo control', text: 'Haces visibles los cambios y los bloqueos, respetas el límite de trabajo en curso y conviertes los problemas en mejoras.' },
      mid: { label: 'Buen camino', text: 'Usas Jira, pero algunas decisiones dejan el tablero menos fiel a la realidad. Lo visible es lo que el equipo puede resolver.' },
      low: { label: 'A ordenar el sprint', text: 'Practica registrar todo el trabajo, marcar bloqueos y terminar antes de empezar. El tablero debe contar la verdad del sprint.' },
    },
  },
};
