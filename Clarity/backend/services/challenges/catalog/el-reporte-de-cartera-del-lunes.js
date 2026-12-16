/**
 * Desafío: El reporte de cartera del lunes (Excel Avanzado, hoja de cálculo simulada).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 * Tablas de apoyo que se mencionan (existen en el libro, no se dibujan): Clientes[NIT, Nombre] y
 * Rangos[Desde, Rango] con 0 → "0-30", 31 → "31-60", 61 → "61-90" y 91 → "+90".
 */
const CLEAN = {
  B2: '900123456', B3: '830045112',
  A4: 'FE-1023', B4: '900123456', C4: '', D4: '960.000', E4: '74', F4: '',
  A5: 'FE-1024', B5: '901552330', C5: '', D5: '7.400.000', E5: '103', F5: '',
  A6: 'FE-1025', B6: '830045112', C6: '', D6: '2.300.000', E6: '28', F6: '',
  A7: '', B7: '', C7: '', D7: '', E7: '', F7: '',
};

const NAMES = ['Distribuidora Norte SAS', 'Clínica Santa Ana', 'Distribuidora Norte SAS', 'Agroinsumos del Sur', 'Clínica Santa Ana'];
const names = formula => Object.fromEntries(NAMES.map((name, index) => [`C${index + 2}`, { value: name, formula: formula(index + 2) }]));

const RANGES = ['0-30', '31-60', '61-90', '+90', '0-30'];
const ranges = (formula, values = RANGES) => Object.fromEntries(values.map((value, index) => [`F${index + 2}`, { value, formula: formula(index + 2) }]));

export default {
  id: 'el-reporte-de-cartera-del-lunes',
  version: 1,
  engine: 'decisions',
  title: 'El reporte de cartera del lunes',
  competency: 'Excel Avanzado',
  format: 'Hoja de cálculo',
  level: 'Avanzado',
  minutes: 8,
  summary: 'Cada lunes llega la exportación de cartera desordenada. Límpiala, cruza los clientes, clasifica la mora y deja el reporte listo para repetirse solo.',
  intro: 'Gerencia quiere cada lunes la cartera por cliente y por edad de mora. La exportación del sistema llega con NIT escritos de varias formas y filas vacías. Hoy lo haces tú; la idea es que el próximo lunes tome dos minutos.',
  tasks: [
    'Decide cómo limpiar, cruzar, clasificar y resumir los datos.',
    'Piensa en el próximo lunes: lo que hagas debe poder repetirse.',
  ],
  evaluates: ['Limpieza con Power Query', 'Búsquedas con BUSCARX', 'Clasificación con tablas', 'Tablas dinámicas'],
  decisions: {
    note: 'Las tablas Clientes (NIT y nombre) y Rangos (días desde y rango) ya están en el libro, en otras hojas.',
    workspace: {
      kind: 'sheet',
      file: 'Cartera_semana_48.xlsx',
      header: ['Factura', 'NIT', 'Cliente', 'Valor', 'Días vencida', 'Rango'],
      rows: [
        ['FE-1021', ' 900123456', '', '4.250.000', '12', ''],
        ['FE-1022', '830.045.112', '', '1.180.000', '45', ''],
        ['', '', '', '', '', ''],
        ['FE-1023', '900123456 ', '', '960.000', '74', ''],
        ['FE-1024', '901.552.330', '', '7.400.000', '103', ''],
        ['FE-1025', '830045112', '', '2.300.000', '28', ''],
      ],
    },
    steps: [
      {
        title: 'Los datos llegan sucios',
        prompt: 'Los NIT tienen espacios y puntos, y la exportación trae una fila vacía (siempre en un lugar distinto). ¿Cómo lo limpias?',
        focus: 'B2',
        options: [
          { id: 'a', grade: 'best', text: 'Cargo la exportación en Power Query: quito filas en blanco, recorto espacios, reemplazo los puntos y guardo la consulta', feedback: 'Eso es. La consulta queda guardada: el próximo lunes reemplazas el archivo, das clic en Actualizar y sale limpio.', patch: { cells: CLEAN, select: 'B3' } },
          { id: 'b', grade: 'bad', text: 'Grabo una macro que borra la fila 4 y quita los espacios con Buscar y reemplazar', feedback: 'Hoy funciona, pero la fila vacía cambia de lugar cada semana: el próximo lunes la macro borrará una factura real.', patch: { cells: CLEAN, select: 'B3' } },
          { id: 'c', grade: 'ok', text: 'Lo corrijo a mano cada lunes', feedback: 'Los datos quedan bien, pero repetirlo cada semana toma tiempo y un descuido se cuela en el reporte de gerencia.', patch: { cells: CLEAN, select: 'B3' } },
        ],
      },
      {
        title: 'El nombre de cada cliente',
        prompt: 'Necesitas el nombre del cliente a partir del NIT, desde la tabla Clientes. ¿Qué escribes en C2?',
        focus: 'C2',
        options: [
          { id: 'a', grade: 'bad', text: '=BUSCARV(B2;Clientes;2)', feedback: 'Sin el cuarto argumento, BUSCARV busca por aproximación en una tabla sin ordenar: trae nombres equivocados sin avisar.', patch: { cells: { C2: { value: 'Clínica Santa Ana', formula: '=BUSCARV(B2;Clientes;2)' }, C3: { value: '#N/A', formula: '=BUSCARV(B3;Clientes;2)' }, C4: { value: 'Clínica Santa Ana', formula: '=BUSCARV(B4;Clientes;2)' }, C5: { value: 'Distribuidora Norte SAS', formula: '=BUSCARV(B5;Clientes;2)' }, C6: { value: '#N/A', formula: '=BUSCARV(B6;Clientes;2)' } }, select: 'C2' } },
          { id: 'b', grade: 'ok', text: '=BUSCARV(B2;Clientes;2;FALSO)', feedback: 'Funciona, pero depende del número de columna: si alguien inserta una columna en Clientes, empieza a traer otro dato. Y un NIT nuevo muestra #N/A.', patch: { cells: names(row => `=BUSCARV(B${row};Clientes;2;FALSO)`), select: 'C2' } },
          { id: 'c', grade: 'best', text: '=BUSCARX(B2;Clientes[NIT];Clientes[Nombre];"Cliente nuevo")', feedback: 'La mejor: busca coincidencia exacta por defecto, usa los nombres de las columnas (no se rompe si insertan otra) y avisa si el NIT no existe.', patch: { cells: names(row => `=BUSCARX(B${row};Clientes[NIT];Clientes[Nombre];"Cliente nuevo")`), select: 'C2' } },
        ],
      },
      {
        title: 'La edad de la mora',
        prompt: 'Clasifica cada factura en 0-30, 31-60, 61-90 o +90 días. ¿Qué escribes en F2?',
        focus: 'F2',
        options: [
          { id: 'a', grade: 'bad', text: '=SI(E2>30;"31-60";SI(E2>60;"61-90";"+90"))', feedback: 'El orden de las condiciones importa: 74 días cumple "mayor que 30" primero y queda en 31-60. Y 12 días termina en +90.', patch: { cells: ranges(row => `=SI(E${row}>30;"31-60";SI(E${row}>60;"61-90";"+90"))`, ['+90', '31-60', '31-60', '31-60', '+90']), select: 'F4' } },
          { id: 'b', grade: 'best', text: '=BUSCARX(E2;Rangos[Desde];Rangos[Rango];;-1)', feedback: 'Excelente: con el modo -1 toma el rango cuyo "desde" es el más cercano por debajo. Si mañana cambian los rangos, editas la tabla, no la fórmula.', patch: { cells: ranges(row => `=BUSCARX(E${row};Rangos[Desde];Rangos[Rango];;-1)`), select: 'F4' } },
          { id: 'c', grade: 'ok', text: '=SI(E2>90;"+90";SI(E2>60;"61-90";SI(E2>30;"31-60";"0-30")))', feedback: 'Correcta: va de mayor a menor. Pero los límites quedan escritos dentro de la fórmula; cambiarlos obliga a editarla en todas las filas.', patch: { cells: ranges(row => `=SI(E${row}>90;"+90";SI(E${row}>60;"61-90";SI(E${row}>30;"31-60";"0-30")))`), select: 'F4' } },
        ],
      },
      {
        title: 'El resumen para gerencia',
        prompt: 'Gerencia quiere el total por cliente y por rango de mora. ¿Cómo lo armas?',
        options: [
          { id: 'a', grade: 'ok', text: 'Una matriz con SUMAR.SI.CONJUNTO para cada cliente y cada rango', feedback: 'El resultado es correcto, pero cada cliente nuevo obliga a agregar filas y fórmulas a mano.' },
          { id: 'b', grade: 'bad', text: 'Filtro por cliente, copio los valores y los pego en otra hoja', feedback: 'Es un resumen congelado: no se actualiza y es fácil saltarse una fila al copiar.' },
          { id: 'c', grade: 'best', text: 'Una tabla dinámica con Cliente en filas, Rango en columnas y Valor en valores, conectada a la consulta', feedback: 'Así se hace: los clientes nuevos aparecen solos. El lunes actualizas todo y el reporte está listo en dos minutos.' },
        ],
      },
    ],
    outcomes: {
      high: { label: 'Reporte automatizado', text: 'Limpias con Power Query, cruzas con BUSCARX, clasificas con tablas y resumes con tablas dinámicas. Tu reporte se repite solo cada lunes.' },
      mid: { label: 'Funciona, pero frágil', text: 'Los números salen, pero algunas decisiones dependen de rehacer trabajo a mano o de fórmulas que se rompen con pequeños cambios.' },
      low: { label: 'A automatizar', text: 'Practica Power Query, BUSCARX con coincidencia exacta y tablas dinámicas: son lo que convierte un reporte de horas en uno de minutos.' },
    },
  },
};
