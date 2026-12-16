/**
 * Desafío: El tablero que no dice nada (Medición del desempeño y control operativo, hoja de indicadores).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 * Cifras: errores 7 / 412 facturas = 1,7 %; 12 / 398 = 3,0 %.
 */
export default {
  id: 'el-tablero-que-no-dice-nada',
  version: 1,
  engine: 'decisions',
  title: 'El tablero que no dice nada',
  competency: 'Medición del desempeño y control operativo (KPIs)',
  format: 'Tablero de indicadores',
  level: 'Medio',
  minutes: 6,
  summary: 'El tablero de cuentas por pagar tiene números, pero nadie decide nada con él. Léelo, corrígelo y conviértelo en acción.',
  intro: 'Te entregan el tablero mensual de cuentas por pagar para la reunión con gerencia. Noviembre se ve raro y la columna de estado está vacía.',
  tasks: [
    'Interpreta los indicadores y decide qué hacer en cada paso.',
    'Mira cómo cambia el tablero y lee el porqué de cada decisión.',
  ],
  evaluates: ['Leer desviaciones', 'Indicadores comparables', 'Ir a la causa', 'Indicadores que llevan a decidir'],
  decisions: {
    note: 'Un KPI sirve si tiene meta, responsable y te ayuda a decidir algo. Si no, es solo un dato.',
    workspace: {
      kind: 'sheet',
      file: 'Indicadores_cuentas_por_pagar.xlsx',
      header: ['Indicador', 'Cómo se calcula', 'Meta', 'Oct', 'Nov', 'Estado'],
      rows: [
        ['Facturas recibidas', 'Conteo del mes', '—', '412', '398', ''],
        ['Días promedio de pago', 'Promedio de días entre radicación y pago', '30', '34', '41', ''],
        ['Pagos a tiempo', 'Pagadas a tiempo / pagadas', '95%', '91%', '84%', ''],
        ['Errores de causación', 'Conteo del mes', '5', '7', '12', ''],
        ['', '', '', '', '', ''],
      ],
    },
    steps: [
      {
        title: 'Leer la desviación',
        prompt: 'Días promedio de pago: meta 30, octubre 34, noviembre 41. ¿Qué escribes en el estado?',
        focus: 'F3',
        options: [
          { id: 'a', grade: 'ok', text: 'Rojo', feedback: 'El color es correcto, pero solo dice que algo está mal. Agrega cuánto y hacia dónde va: eso es lo que permite priorizar.', patch: { cells: { F3: 'Rojo' }, select: 'F3' } },
          { id: 'b', grade: 'best', text: 'Rojo: 11 días sobre la meta y empeorando (34 → 41)', feedback: 'Exacto: magnitud y tendencia en una línea. Gerencia entiende en segundos que no es un mes malo, es un problema que crece.', patch: { cells: { F3: 'Rojo · +11 días y empeora' }, select: 'F3' } },
          { id: 'c', grade: 'bad', text: 'Verde: el promedio solo subió unos días', feedback: 'Más días para pagar es peor, no mejor, y ya estaba fuera de la meta en octubre. Lee siempre la dirección de cada indicador.', patch: { cells: { F3: 'Verde' }, select: 'F3' } },
        ],
      },
      {
        title: 'Números que no se pueden comparar',
        prompt: 'Los errores de causación pasaron de 7 a 12, pero llegaron menos facturas. ¿Cómo dejas este indicador?',
        focus: 'B5',
        options: [
          { id: 'a', grade: 'bad', text: 'Subo la meta a 12 para que quede en verde', feedback: 'Mover la meta para que el semáforo cambie de color esconde el problema. La meta se discute con datos, no con el resultado del mes.', patch: { cells: { C5: '12', F5: 'Verde' }, select: 'C5' } },
          { id: 'b', grade: 'best', text: 'Lo convierto en tasa: errores / facturas causadas, con meta de máximo 2 %', feedback: 'Bien: 1,7 % en octubre y 3,0 % en noviembre. Ahora el indicador se compara entre meses con volúmenes distintos y sí muestra que empeoró.', patch: { cells: { A5: 'Errores de causación (%)', B5: 'Errores / facturas causadas', C5: '≤ 2%', D5: '1,7%', E5: '3,0%', F5: 'Rojo · casi el doble' }, select: 'E5' } },
          { id: 'c', grade: 'ok', text: 'Lo dejo como conteo y agrego una nota con el número de facturas', feedback: 'La nota ayuda, pero obliga a cada lector a hacer la cuenta. Un indicador bien definido ya trae la comparación hecha.', patch: { cells: { F5: 'Rojo · 12 de 398 facturas' }, select: 'F5' } },
        ],
      },
      {
        title: 'Ir a la causa',
        prompt: 'Los pagos a tiempo cayeron de 91 % a 84 %. Antes de la reunión, ¿qué haces primero?',
        focus: 'E4',
        options: [
          { id: 'a', grade: 'best', text: 'Abro el indicador por causa: ¿en qué etapa se demoran las facturas que se pagan tarde?', feedback: 'Bien: al abrirlo aparece que 7 de cada 10 pagos tardíos esperan la aprobación del área que compró. Ahora hay dónde actuar.', patch: { cells: { A6: 'Pagos tardíos por aprobación', B6: 'Tardíos por aprobación / tardíos', C6: '—', D6: '52%', E6: '70%', F6: 'Causa principal' }, select: 'A6' } },
          { id: 'b', grade: 'bad', text: 'Espero al próximo mes para ver si se recupera solo', feedback: 'Dos meses cayendo ya son una tendencia. Esperar solo cuesta otro mes de pagos tardíos e intereses con proveedores.' },
          { id: 'c', grade: 'ok', text: 'Le escribo a todo el equipo pidiendo pagar más rápido', feedback: 'La intención es buena, pero sin saber dónde está la demora la petición es genérica y el equipo no sabe qué cambiar.' },
        ],
      },
      {
        title: 'El dato que no es indicador',
        prompt: '"Facturas recibidas" no tiene meta y nadie toma decisiones con él. ¿Qué haces?',
        focus: 'A2',
        options: [
          { id: 'a', grade: 'ok', text: 'Le pongo una meta de 400 facturas', feedback: 'La meta no tiene sentido: el área no controla cuántas facturas llegan. Un KPI mide algo que el equipo puede mejorar.', patch: { cells: { C2: '400', F2: 'Rojo' }, select: 'C2' } },
          { id: 'b', grade: 'bad', text: 'Lo pongo de primero porque es el número más grande', feedback: 'El tamaño del número no lo hace importante. Lo primero que se lee debe ser lo que pide una decisión.' },
          { id: 'c', grade: 'best', text: 'Lo marco como dato de contexto: sirve para calcular tasas, no es un KPI', feedback: 'Exacto: el volumen explica los otros indicadores, pero no se gestiona. El tablero queda enfocado en lo que el equipo sí controla.', patch: { cells: { A2: 'Facturas recibidas (contexto)', F2: 'Dato de contexto' }, select: 'A2' } },
        ],
      },
    ],
    outcomes: {
      high: { label: 'Indicadores que deciden', text: 'Lees magnitud y tendencia, defines indicadores comparables, vas a la causa y separas el contexto de lo que se gestiona.' },
      mid: { label: 'Buen lector de datos', text: 'Entiendes los números, pero algunas decisiones dejan el tablero sin la información que pide una acción.' },
      low: { label: 'A afinar la medición', text: 'Practica leer la dirección de cada indicador, usar tasas en vez de conteos y abrir los datos por causa antes de concluir.' },
    },
  },
};
