/**
 * Desafío: Las facturas del mes (Excel Básico, hoja de cálculo simulada).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 * Las cifras están calculadas a mano: subtotal × 19 % = IVA; subtotal + IVA = total.
 */
const ivaRows = {
  C3: { value: '655.500', formula: '=B3*19%' }, D3: { value: '4.105.500', formula: '=B3+C3' },
  C4: { value: '1.102.000', formula: '=B4*19%' }, D4: { value: '6.902.000', formula: '=B4+C4' },
  C5: { value: '72.200', formula: '=B5*19%' }, D5: { value: '452.200', formula: '=B5+C5' },
  C6: { value: '817.000', formula: '=B6*19%' }, D6: { value: '5.117.000', formula: '=B6+C6' },
};

const approval = formula => ({
  E2: { value: '', formula: formula(2) }, E3: { value: '', formula: formula(3) },
  E4: { value: 'Aprobación', formula: formula(4) }, E5: { value: '', formula: formula(5) },
  E6: { value: 'Aprobación', formula: formula(6) },
});

export default {
  id: 'las-facturas-del-mes',
  version: 1,
  engine: 'decisions',
  title: 'Las facturas del mes',
  competency: 'Excel Básico',
  format: 'Hoja de cálculo',
  level: 'Básico',
  minutes: 6,
  summary: 'Completa la relación de facturas de proveedores: IVA, totales, una regla de aprobación y el total del mes.',
  intro: 'Tesorería necesita hoy la relación de facturas de noviembre con su IVA y su total. Tienes los subtotales; falta todo lo demás.',
  tasks: [
    'Elige en cada paso la fórmula o la acción que usarías.',
    'Mira cómo cambia la hoja con tu decisión y lee por qué.',
  ],
  evaluates: ['Fórmulas aritméticas', 'Referencias a celdas', 'Condicionales con SI', 'Rangos y SUMA'],
  decisions: {
    note: 'En Excel en español las funciones van en español y los argumentos se separan con punto y coma (;).',
    workspace: {
      kind: 'sheet',
      file: 'Facturas_noviembre.xlsx',
      header: ['Proveedor', 'Subtotal', 'IVA 19%', 'Total', 'Revisión'],
      rows: [
        ['Papelería Andina', '1.200.000', '', '', ''],
        ['Transportes del Valle', '3.450.000', '', '', ''],
        ['Soluciones TI SAS', '5.800.000', '', '', ''],
        ['Cafetería El Roble', '380.000', '', '', ''],
        ['Aseo Integral', '4.300.000', '', '', ''],
        ['Total del mes', '', '', '', ''],
      ],
    },
    steps: [
      {
        title: 'El IVA de la primera factura',
        prompt: '¿Qué escribes en C2 para calcular el IVA (19 %) de Papelería Andina?',
        focus: 'C2',
        options: [
          { id: 'a', grade: 'bad', text: '=B2*19', feedback: 'Multiplicaste por 19, no por 19 %: el IVA quedó cien veces más grande. El símbolo % (o 0,19) es lo que convierte el número en porcentaje.', patch: { cells: { C2: { value: '22.800.000', formula: '=B2*19' } }, select: 'C2' } },
          { id: 'b', grade: 'best', text: '=B2*19%', feedback: 'Exacto. Usas la celda del subtotal, así que si el valor cambia, el IVA se recalcula solo.', patch: { cells: { C2: { value: '228.000', formula: '=B2*19%' } }, select: 'C2' } },
          { id: 'c', grade: 'ok', text: 'Escribo 228000 a mano', feedback: 'El número es correcto hoy, pero no es una fórmula: si el subtotal cambia, el IVA queda desactualizado y nadie lo nota.', patch: { cells: { C2: { value: '228.000', formula: '228000' } }, select: 'C2' } },
        ],
      },
      {
        title: 'El total de la factura',
        prompt: '¿Qué escribes en D2 para obtener el total (subtotal más IVA)?',
        focus: 'D2',
        options: [
          { id: 'a', grade: 'bad', text: '=B2*C2', feedback: 'Multiplicar subtotal por IVA da un número enorme sin sentido. El total es una suma.', patch: { cells: { D2: { value: '273.600.000.000', formula: '=B2*C2' } }, select: 'D2' } },
          { id: 'b', grade: 'bad', text: '=B2+19%', feedback: 'Sumaste 0,19 pesos al subtotal. El IVA ya está calculado en C2: hay que sumar esa celda.', patch: { cells: { D2: { value: '1.200.000,19', formula: '=B2+19%' } }, select: 'D2' } },
          { id: 'c', grade: 'best', text: '=B2+C2', feedback: 'Correcto: subtotal más el IVA de la misma fila. Clara y fácil de revisar.', patch: { cells: { D2: { value: '1.428.000', formula: '=B2+C2' } }, select: 'D2' } },
        ],
      },
      {
        title: 'Las demás facturas',
        prompt: 'Las fórmulas de C2 y D2 están bien. ¿Cómo las llevas a las facturas de las filas 3 a 6?',
        focus: 'D2',
        options: [
          { id: 'a', grade: 'best', text: 'Selecciono C2:D2 y arrastro el controlador de relleno hasta la fila 6', feedback: 'Así es. Las referencias relativas se ajustan solas: en la fila 3 la fórmula usa B3 y C3, y así sucesivamente.', patch: { cells: ivaRows, select: 'D6' } },
          { id: 'b', grade: 'bad', text: 'Copio D2 y pego solo el valor en D3:D6', feedback: 'Pegar valores copia el número 1.428.000, no la fórmula: todas las facturas quedan con el mismo total y el IVA sigue vacío.', patch: { cells: { D3: '1.428.000', D4: '1.428.000', D5: '1.428.000', D6: '1.428.000' }, select: 'D4' } },
          { id: 'c', grade: 'ok', text: 'Escribo cada fórmula a mano, fila por fila', feedback: 'El resultado es correcto, pero toma más tiempo y es fácil equivocarse de fila. Con el relleno lo haces en un segundo.', patch: { cells: ivaRows, select: 'D6' } },
        ],
      },
      {
        title: 'La regla de aprobación',
        prompt: 'Toda factura que supere $5.000.000 necesita aprobación de gerencia. ¿Qué escribes en E2 (y luego rellenas hacia abajo)?',
        focus: 'E2',
        options: [
          { id: 'a', grade: 'bad', text: '=SI(D2>"5000000";"Aprobación";"")', feedback: 'Con comillas, 5000000 es texto, no número, y Excel siempre considera un número menor que un texto: ninguna factura queda marcada.', patch: { cells: { E2: { value: '', formula: '=SI(D2>"5000000";"Aprobación";"")' }, E3: '', E4: '', E5: '', E6: '' }, select: 'E4' } },
          { id: 'b', grade: 'best', text: '=SI(D2>5000000;"Aprobación";"")', feedback: 'Perfecto: compara el total con el número y marca solo las que superan el tope (Soluciones TI y Aseo Integral).', patch: { cells: approval(row => `=SI(D${row}>5000000;"Aprobación";"")`), select: 'E4' } },
          { id: 'c', grade: 'ok', text: '=SI(D2>=5000000;"Aprobación";"")', feedback: 'Hoy da lo mismo, pero >= también marca una factura de exactamente $5.000.000, y la regla dice "supere". Lee la regla con lupa antes de escribirla.', patch: { cells: approval(row => `=SI(D${row}>=5000000;"Aprobación";"")`), select: 'E4' } },
        ],
      },
      {
        title: 'El total del mes',
        prompt: '¿Qué escribes en D7 para el total de todas las facturas?',
        focus: 'D7',
        options: [
          { id: 'a', grade: 'ok', text: '=D2+D3+D4+D5+D6', feedback: 'Da el valor correcto, pero si alguien inserta una factura nueva en medio, la fórmula no la incluye. Un rango se ajusta solo.', patch: { cells: { D7: { value: '18.004.700', formula: '=D2+D3+D4+D5+D6' } }, select: 'D7' } },
          { id: 'b', grade: 'bad', text: '=SUMA(B2:B6)', feedback: 'Sumaste los subtotales, sin IVA. Tesorería pagaría $2.874.700 de menos en su proyección.', patch: { cells: { D7: { value: '15.130.000', formula: '=SUMA(B2:B6)' } }, select: 'D7' } },
          { id: 'c', grade: 'best', text: '=SUMA(D2:D6)', feedback: 'Exacto: $18.004.700. Y si insertas filas dentro del rango, la suma las incluye.', patch: { cells: { D7: { value: '18.004.700', formula: '=SUMA(D2:D6)' } }, select: 'D7' } },
        ],
      },
    ],
    outcomes: {
      high: { label: 'Lo dominas', text: 'Usas referencias, porcentajes, condicionales y rangos con criterio. Tu hoja se recalcula sola y es fácil de auditar.' },
      mid: { label: 'Vas bien', text: 'La hoja quedó casi lista. Repasa los pasos marcados: pequeños detalles (un %, unas comillas, un rango) cambian el resultado.' },
      low: { label: 'A repasar lo básico', text: 'Practica escribir fórmulas con referencias a celdas, el símbolo % y la función SUMA. Repite el desafío cuando quieras.' },
    },
  },
};
