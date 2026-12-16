/**
 * Desafío: El descuadre de los 4,2 millones (Pensamiento analítico y crítico, escena simulada).
 *
 * Si cambias el contenido, sube `version`: el desafío deja de verse hasta que Developer publique la versión nueva.
 */
export default {
  id: 'el-descuadre-de-los-cuatro-millones',
  version: 1,
  engine: 'scene',
  title: 'El descuadre de los 4,2 millones',
  competency: 'Pensamiento analítico y crítico',
  format: 'Escena simulada',
  level: 'Medio',
  minutes: 5,
  summary: 'La conciliación de noviembre no cuadra y todos tienen una teoría. Ayuda a encontrar la causa sin saltar a conclusiones.',
  intro: 'Es 2 de diciembre y la conciliación bancaria de noviembre tiene una diferencia de $4.200.000. Julián, de tesorería, ya tiene un culpable en mente.',
  tasks: [
    'Responde cada mensaje como lo harías en la vida real.',
    'Fíjate en cómo cambia la conversación según tu forma de razonar.',
  ],
  evaluates: ['Separar hechos de supuestos', 'Descomponer el problema', 'Buscar patrones', 'Verificar con datos'],
  scene: {
    channel: 'Chat de cierre contable',
    participants: 'Julián (tesorería) y Laura (gerente financiera)',
    note: 'Se evalúa cómo razonas: si buscas evidencia antes de concluir, no si adivinas la causa.',
    target: 'analitico',
    styles: {
      analitico: {
        label: 'Analítico', tone: 'ok',
        coach: 'Razonamiento analítico: separas lo que sabes de lo que supones y propones cómo comprobarlo.',
        verdict: 'Descompones el problema, buscas evidencia y verificas antes de concluir. Así se encuentran las causas de verdad.',
      },
      apresurado: {
        label: 'Apresurado', tone: 'warn',
        coach: 'Conclusión apresurada: cierras el tema rápido, pero sin evidencia el problema puede volver.',
        verdict: 'Tiendes a cerrar rápido con la primera explicación. Practica preguntarte "¿cómo lo compruebo?" antes de decidir.',
      },
      sesgado: {
        label: 'Sesgado', tone: 'err',
        coach: 'Juicio sesgado: partes de una idea previa (o de un culpable) y buscas lo que la confirma.',
        verdict: 'Tiendes a partir de una idea previa y a buscar culpables. Practica describir los hechos antes de interpretarlos.',
      },
    },
    mixed: {
      label: 'Mixto',
      verdict: 'A veces razonas con evidencia y a veces concluyes rápido. Busca la constancia: primero los hechos, luego la hipótesis, luego la prueba.',
    },
    steps: [
      {
        who: 'Julián · tesorería',
        message: 'La conciliación no cuadra por $4.200.000. Seguro es el banco otra vez, siempre se equivocan.',
        options: [
          { id: 'a', style: 'apresurado', text: 'Seguro sí. Hagamos un ajuste por la diferencia y lo revisamos el otro mes.', reply: 'Listo… aunque antes de ajustar voy a mirar el extracto una vez más.' },
          { id: 'b', style: 'sesgado', text: 'El banco no suele equivocarse. Debe ser un error tuyo al registrar.', reply: '¿Mío? Bueno, reviso mis registros contra el extracto…' },
          { id: 'c', style: 'analitico', text: 'Antes de culpar a alguien, separemos: ¿es una sola partida o varias? Comparemos movimiento por movimiento desde el último saldo conciliado.', reply: 'Va. Ya veo algo: hay tres consignaciones en el extracto que no están en el libro.' },
        ],
      },
      {
        who: 'Julián · tesorería',
        message: 'Las tres consignaciones suman justo $4.200.000. ¡Las registro como ingresos y listo!',
        options: [
          { id: 'a', style: 'analitico', text: 'Espera: confirmemos de qué cliente es cada una y si alguna ya está registrada en otra cuenta, para no duplicar.', reply: 'Buena idea. Dos son de Clínica Santa Ana y una no tiene referencia. Ninguna estaba registrada.' },
          { id: 'b', style: 'sesgado', text: 'Regístralas a nombre del cliente más grande, seguro son de él.', reply: 'Hecho… aunque si no son de él, le vamos a descontar plata que no pagó.' },
          { id: 'c', style: 'apresurado', text: 'Perfecto, como ingresos varios y cerramos.', reply: 'Listo. Aunque el cliente seguirá apareciendo con deuda.' },
        ],
      },
      {
        who: 'Laura · gerente financiera',
        message: 'En septiembre también hubo consignaciones sin identificar. ¿Qué está fallando?',
        options: [
          { id: 'a', style: 'apresurado', text: 'Fue un mes atípico, no creo que se repita.', reply: 'Ya van dos meses. Eso no suena atípico.' },
          { id: 'b', style: 'analitico', text: 'Dos meses seguidos sugieren un patrón: los clientes pagan sin referencia. Propongo contar cuántas llegan así cada mes y pedir que paguen con el número de factura.', reply: 'Tiene sentido. Trae los números del último semestre y lo vemos.' },
          { id: 'c', style: 'sesgado', text: 'Es que Julián no revisa el banco a diario.', reply: 'No busco un culpable, busco entender por qué pasa.' },
        ],
      },
      {
        who: 'Laura · gerente financiera',
        message: 'Si pedimos la referencia obligatoria, ¿cómo sabremos si funcionó?',
        options: [
          { id: 'a', style: 'sesgado', text: 'Es obvio que va a funcionar, no hace falta medirlo.', reply: 'Lo obvio también hay que comprobarlo.' },
          { id: 'b', style: 'apresurado', text: 'Lo sabremos porque ya no habrá descuadres.', reply: 'Los descuadres pueden tener otras causas. Necesito algo más preciso.' },
          { id: 'c', style: 'analitico', text: 'Midamos las consignaciones sin identificar al cierre: hoy son 3 de 40. Si en dos meses no bajan, revisamos otra causa.', reply: 'Perfecto: un número, una meta y una fecha para revisar. Así sí.' },
        ],
      },
    ],
  },
};
