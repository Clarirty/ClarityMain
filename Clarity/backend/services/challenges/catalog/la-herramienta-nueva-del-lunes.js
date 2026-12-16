/**
 * Desafío: La herramienta nueva del lunes (Agilidad de aprendizaje y autoformación, escena simulada).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 */
export default {
  id: 'la-herramienta-nueva-del-lunes',
  version: 1,
  engine: 'scene',
  title: 'La herramienta nueva del lunes',
  competency: 'Agilidad de aprendizaje y autoformación',
  format: 'Escena simulada',
  level: 'Básico',
  minutes: 5,
  summary: 'El lunes arranca un módulo nuevo del ERP y la capacitación es en dos semanas. Decide cómo aprendes (y desaprendes) a tiempo.',
  intro: 'La empresa cambia la conciliación en Excel por el módulo automático del ERP. Arranca el lunes; la capacitación formal llega dos semanas después.',
  tasks: [
    'Responde cada mensaje como lo harías en la vida real.',
    'Fíjate en cómo cambia tu avance según tu forma de aprender.',
  ],
  evaluates: ['Aprender por iniciativa propia', 'Probar y comprender', 'Compartir lo aprendido', 'Desaprender lo que ya no sirve'],
  scene: {
    channel: 'Chat del proyecto ERP',
    participants: 'Sofía (líder del proyecto) y Camilo (compañero)',
    note: 'Se evalúa tu forma de aprender ante el cambio, no lo que ya sabes del ERP.',
    target: 'proactivo',
    styles: {
      proactivo: {
        label: 'Aprendiz activo', tone: 'ok',
        coach: 'Aprendizaje activo: buscas la información, practicas con casos reales y no esperas a que te enseñen.',
        verdict: 'Aprendes por tu cuenta, pruebas para entender y compartes lo que descubres. Así un cambio se vuelve una ventaja.',
      },
      dependiente: {
        label: 'Espera instrucciones', tone: 'warn',
        coach: 'Esperar instrucciones: es cómodo, pero el cambio llega antes que la capacitación y te toma por sorpresa.',
        verdict: 'Tiendes a esperar a que te enseñen. Practica buscar tú mismo el manual, un caso de prueba o a quien ya lo usa.',
      },
      resistente: {
        label: 'Se aferra a lo de antes', tone: 'err',
        coach: 'Resistencia al cambio: volver a lo conocido duplica el trabajo y retrasa el aprendizaje.',
        verdict: 'Tiendes a defender la forma anterior. Practica preguntarte qué ganas con lo nuevo y qué parte de lo viejo ya no sirve.',
      },
    },
    mixed: {
      label: 'Mixto',
      verdict: 'A veces tomas la iniciativa y a veces esperas o te aferras a lo conocido. Busca la constancia: explora, prueba, comparte y suelta lo que ya no sirve.',
    },
    steps: [
      {
        who: 'Sofía · líder del proyecto',
        message: 'El lunes arrancamos con la conciliación automática del ERP. La capacitación formal es en dos semanas.',
        options: [
          { id: 'a', style: 'proactivo', text: '¿Me compartes el manual y el ambiente de pruebas? Quiero practicar con la conciliación de octubre antes del lunes.', reply: '¡Claro! Te mando el acceso. Avísame qué dudas te salen.' },
          { id: 'b', style: 'dependiente', text: 'Bueno, cuando sea la capacitación lo aprendo.', reply: 'Ok, pero el lunes ya tienes que usarlo para el cierre.' },
          { id: 'c', style: 'resistente', text: 'Mi Excel funciona bien, ¿de verdad hay que cambiar?', reply: 'Sí: el Excel no se conecta con el banco y se cae con tantos movimientos.' },
        ],
      },
      {
        who: 'Camilo · compañero',
        message: 'El módulo me sugiere emparejar movimientos que yo nunca emparejaría. No le creo.',
        options: [
          { id: 'a', style: 'resistente', text: 'Hagámoslo en paralelo en Excel, como siempre, y no usemos las sugerencias.', reply: 'Eso es el doble de trabajo… pero bueno.' },
          { id: 'b', style: 'proactivo', text: 'Tomemos cinco sugerencias y veamos qué regla usa. Si entendemos la regla, sabremos cuándo confiar y cuándo no.', reply: 'Ya vi: empareja por valor y fecha, y falla cuando hay dos pagos iguales el mismo día.' },
          { id: 'c', style: 'dependiente', text: 'Esperemos a que Sofía nos diga qué hacer.', reply: 'Sofía está con otra área toda la semana…' },
        ],
      },
      {
        who: 'Sofía · líder del proyecto',
        message: 'Ya van dos semanas. ¿Cómo te ha ido con el módulo?',
        options: [
          { id: 'a', style: 'dependiente', text: 'Más o menos, sigo esperando la capacitación para entenderlo bien.', reply: 'La capacitación es mañana. Trae tus dudas anotadas, por favor.' },
          { id: 'b', style: 'resistente', text: 'Sigo haciendo todo en Excel también, por si acaso.', reply: 'Entiendo el miedo, pero así no se nota el ahorro de tiempo.' },
          { id: 'c', style: 'proactivo', text: 'Bien: concilio en la mitad del tiempo. Anoté tres dudas y armé una guía de una página para el equipo.', reply: '¡Excelente! ¿La presentas mañana en la capacitación?' },
        ],
      },
      {
        who: 'Camilo · compañero',
        message: 'Cambiaron la regla: ahora los pagos por PSE llegan agrupados. Lo que aprendimos ya no sirve.',
        options: [
          { id: 'a', style: 'proactivo', text: 'Sirve la mitad. Descartemos lo que ya no aplica, probemos el caso nuevo con un día de movimientos y actualizo la guía.', reply: 'Listo. En una hora ya entendimos cómo desagruparlos.' },
          { id: 'b', style: 'resistente', text: '¿Ves? Por eso no había que cambiar.', reply: 'Mmm… volver al Excel tampoco resuelve lo de PSE.' },
          { id: 'c', style: 'dependiente', text: 'Pidamos otra capacitación.', reply: 'Puede ser, pero la próxima es en un mes y el cierre es la otra semana.' },
        ],
      },
    ],
  },
};
