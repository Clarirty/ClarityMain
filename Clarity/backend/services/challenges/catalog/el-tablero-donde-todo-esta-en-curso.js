/**
 * Desafío: El tablero donde todo está en curso (Trello / Asana / Monday, tablero simulado).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 */
export default {
  id: 'el-tablero-donde-todo-esta-en-curso',
  version: 1,
  engine: 'decisions',
  title: 'El tablero donde todo está en curso',
  competency: 'Trello / Asana / Monday',
  format: 'Tablero de tareas',
  level: 'Básico',
  minutes: 5,
  summary: 'El tablero del equipo tiene casi todo "en curso", tarjetas sin dueño y una tarjeta gigante. Ordénalo para que vuelva a servir.',
  intro: 'Te pidieron organizar el tablero del área administrativa. Hoy nadie sabe qué está pasando de verdad: casi todo dice "En curso".',
  tasks: [
    'Elige cómo ordenarías el tablero en cada paso.',
    'Mira cómo queda y lee el porqué de cada decisión.',
  ],
  evaluates: ['Responsables claros', 'Estados que dicen la verdad', 'Tareas del tamaño correcto', 'Rutina del equipo'],
  decisions: {
    note: 'Da igual la herramienta (Trello, Asana o Monday): los principios de un buen tablero son los mismos.',
    workspace: {
      kind: 'board',
      file: 'Administración · Tablero del equipo',
      columns: [
        { id: 'pending', title: 'Pendiente' },
        { id: 'doing', title: 'En curso' },
        { id: 'waiting', title: 'Esperando a otros' },
        { id: 'done', title: 'Listo' },
      ],
      cards: [
        { id: 'compras', title: 'Cotizar sillas para la sala de juntas', column: 'pending', tag: 'Compras' },
        { id: 'cierre', title: 'Cierre de noviembre', column: 'doing', tag: 'Contabilidad', owner: 'Equipo' },
        { id: 'arriendo', title: 'Pagar arriendo de la bodega', column: 'doing', tag: 'Pagos' },
        { id: 'contrato', title: 'Firma del contrato de aseo', column: 'doing', tag: 'Proveedores' },
        { id: 'polizas', title: 'Renovar pólizas de la flota', column: 'doing', tag: 'Seguros' },
        { id: 'viaticos', title: 'Legalizar viáticos de octubre', column: 'doing', tag: 'Pagos' },
        { id: 'extractos', title: 'Extractos del banco de octubre', column: 'doing', tag: 'Bancos' },
        { id: 'dotacion', title: 'Entrega de dotación', column: 'done', tag: 'Talento humano', owner: 'MV' },
      ],
    },
    steps: [
      {
        title: 'Tarjetas sin dueño',
        prompt: 'Varias tarjetas en curso no tienen responsable. ¿Qué haces?',
        focus: ['arriendo', 'polizas', 'viaticos'],
        options: [
          { id: 'a', grade: 'best', text: 'Asigno un solo responsable a cada tarjeta, de acuerdo con quien la está moviendo', feedback: 'Así cada tarea tiene a alguien que responde por ella. "Todos" suele significar "nadie".', patch: { update: [{ card: 'arriendo', owner: 'CR' }, { card: 'polizas', owner: 'MV' }, { card: 'viaticos', owner: 'CR' }, { card: 'contrato', owner: 'DL' }, { card: 'extractos', owner: 'DL' }], highlight: ['arriendo', 'polizas', 'viaticos'] } },
          { id: 'b', grade: 'ok', text: 'Asigno a todo el equipo en todas las tarjetas', feedback: 'Todos se enteran, pero nadie sabe quién debe moverla. Cuando algo se atrasa, no hay a quién preguntar.', patch: { update: [{ card: 'arriendo', owner: 'Equipo' }, { card: 'polizas', owner: 'Equipo' }, { card: 'viaticos', owner: 'Equipo' }, { card: 'contrato', owner: 'Equipo' }, { card: 'extractos', owner: 'Equipo' }], highlight: ['arriendo', 'polizas', 'viaticos'] } },
          { id: 'c', grade: 'bad', text: 'Creo una columna "Urgente" y paso ahí las que no tienen dueño', feedback: 'Una columna más no asigna a nadie. Además, "Urgente" no es un estado: pronto todo termina ahí.', patch: { highlight: ['arriendo', 'polizas', 'viaticos'] } },
        ],
      },
      {
        title: 'Lo que espera a otros',
        prompt: 'El contrato de aseo espera la firma del proveedor y los extractos los envía el banco. Siguen en "En curso". ¿Qué haces?',
        focus: ['contrato', 'extractos'],
        options: [
          { id: 'a', grade: 'bad', text: 'Las archivo hasta que respondan', feedback: 'Archivadas desaparecen: nadie hará seguimiento y se olvidan.', patch: { remove: ['contrato', 'extractos'] } },
          { id: 'b', grade: 'best', text: 'Las paso a "Esperando a otros" con una nota de a quién esperamos y la fecha de seguimiento', feedback: 'Así el tablero dice la verdad: lo que está en curso es lo que el equipo puede mover hoy, y lo que espera tiene seguimiento.', patch: { move: [{ card: 'contrato', column: 'waiting' }, { card: 'extractos', column: 'waiting' }], update: [{ card: 'contrato', flag: 'Esperando firma del proveedor · seguimiento el jueves' }, { card: 'extractos', flag: 'Esperando al banco · seguimiento el martes' }], highlight: ['contrato', 'extractos'] } },
          { id: 'c', grade: 'ok', text: 'Les pongo una etiqueta roja para que se note', feedback: 'Se notan, pero siguen contando como trabajo en curso y la etiqueta no dice qué falta ni cuándo revisar.', patch: { update: [{ card: 'contrato', tag: 'Rojo' }, { card: 'extractos', tag: 'Rojo' }], highlight: ['contrato', 'extractos'] } },
        ],
      },
      {
        title: 'La tarjeta gigante',
        prompt: '"Cierre de noviembre" lleva tres semanas en curso: adentro hay de todo. ¿Qué haces con ella?',
        focus: ['cierre'],
        options: [
          { id: 'a', grade: 'ok', text: 'Le pongo una fecha de vencimiento', feedback: 'La fecha ayuda, pero la tarjeta sigue sin mostrar qué falta ni quién hace cada parte.', patch: { update: [{ card: 'cierre', flag: 'Vence el 5 de diciembre' }], highlight: ['cierre'] } },
          { id: 'b', grade: 'bad', text: 'La dejo así: todos saben qué es el cierre', feedback: 'Una tarjeta que nunca se mueve no informa nada. El tablero deja de servir para saber cómo vamos.', patch: { highlight: ['cierre'] } },
          { id: 'c', grade: 'best', text: 'La divido en tarjetas pequeñas, cada una con responsable y fecha', feedback: 'Exacto: tareas de uno o dos días se mueven a diario y muestran el avance real del cierre.', patch: { remove: ['cierre'], add: [{ id: 'cierre-1', title: 'Cierre: causar facturas pendientes', column: 'doing', tag: 'Contabilidad', owner: 'CR' }, { id: 'cierre-2', title: 'Cierre: depreciaciones del mes', column: 'pending', tag: 'Contabilidad', owner: 'DL' }, { id: 'cierre-3', title: 'Cierre: revisión de saldos', column: 'pending', tag: 'Contabilidad', owner: 'MV' }], highlight: ['cierre-1', 'cierre-2', 'cierre-3'] } },
        ],
      },
      {
        title: 'La rutina del equipo',
        prompt: 'Para que el tablero no vuelva a desordenarse, ¿qué propones?',
        options: [
          { id: 'a', grade: 'best', text: 'Una revisión de 15 minutos cada mañana, de derecha a izquierda: primero lo que está por terminar', feedback: 'Recorrer el tablero desde "Listo" enfoca al equipo en terminar. Corta, diaria y con el tablero en pantalla.' },
          { id: 'b', grade: 'bad', text: 'Llevar además un Excel con el estado de cada tarea para gerencia', feedback: 'Dos fuentes de verdad terminan contradiciéndose. Gerencia puede mirar el mismo tablero.' },
          { id: 'c', grade: 'ok', text: 'Que cada quien actualice sus tarjetas cuando pueda', feedback: 'Es necesario, pero sin un momento del equipo para mirarlo juntos, los bloqueos no se conversan.' },
        ],
      },
    ],
    outcomes: {
      high: { label: 'Tablero que sirve', text: 'Cada tarea tiene dueño, los estados dicen la verdad y el trabajo está en piezas que se mueven. Así cualquiera sabe cómo va el equipo.' },
      mid: { label: 'Más claro que antes', text: 'Mejoraste el tablero, pero aún hay decisiones que esconden información. Busca que cada tarjeta diga quién, qué y en qué estado.' },
      low: { label: 'A organizar', text: 'Practica asignar un responsable, separar lo que espera a otros y dividir tareas grandes. Un tablero solo sirve si refleja la realidad.' },
    },
  },
};
