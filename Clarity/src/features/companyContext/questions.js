import { Building2, HeartHandshake, Layers, Target, TrendingUp, Users } from "lucide-react";

/**
 * Preguntas del cuestionario de información de la empresa. Las claves y los
 * mínimos de caracteres deben coincidir con backend/validations/companyContext.js
 * (el backend es quien los hace cumplir de verdad).
 *
 * `example` es solo una guía de qué tan específica es una buena respuesta:
 * nunca se inserta en el campo.
 */
export const CONTEXT_QUESTIONS = [
  {
    key: "activity",
    title: "Actividad de la empresa",
    icon: Building2,
    label: "¿A qué se dedica tu empresa y a quién le presta sus servicios?",
    hint: "Describe el negocio, los productos o servicios y el tipo de clientes.",
    placeholder: "Describe a qué se dedica tu empresa...",
    min: 40,
    example:
      "Somos una distribuidora de insumos médicos con sede en Bogotá. Vendemos equipos y material de curación a clínicas y hospitales privados de la región andina, con unos 120 clientes activos.",
  },
  {
    key: "goals",
    title: "Objetivos de capacitación",
    icon: Target,
    label: "¿Qué quieren lograr con la capacitación de su equipo en los próximos 12 meses?",
    hint: "Piensa en resultados concretos para el negocio, no solo en temas. Si puedes, incluye cifras o plazos.",
    placeholder: "Describe los objetivos de capacitación...",
    min: 60,
    example:
      "Reducir los errores en el despacho de pedidos en un 30 % antes de diciembre, que todo el equipo comercial maneje el nuevo CRM en el primer semestre y preparar a tres coordinadores para asumir cargos de jefatura.",
  },
  {
    key: "gaps",
    title: "Brechas del equipo",
    icon: TrendingUp,
    label: "¿Qué dificultades o brechas ven hoy en el equipo?",
    hint: "Cosas que se repiten: errores frecuentes, habilidades que faltan, procesos que cuestan.",
    placeholder: "Describe las brechas que ves hoy...",
    min: 50,
    example:
      "El equipo de bodega comete errores al registrar inventario porque no domina el sistema. Además, los vendedores nuevos tardan mucho en cerrar su primera venta y hay poca comunicación entre ventas y logística.",
  },
  {
    key: "team",
    title: "Equipo",
    icon: Users,
    label: "¿Cómo está compuesto el equipo que se va a capacitar?",
    hint: "Cantidad aproximada de personas, áreas, años de experiencia y nivel de manejo de tecnología.",
    placeholder: "Describe cómo es el equipo...",
    min: 40,
    example:
      "Son cerca de 60 personas: 25 en bodega y logística, 20 en ventas y 15 en administración. La mayoría lleva más de tres años en la empresa y el manejo de herramientas digitales es básico.",
  },
  {
    key: "culture",
    title: "Valores y cultura",
    icon: HeartHandshake,
    label: "¿Qué valores o forma de trabajar quieren que se vean reflejados en los cursos?",
    hint: "Valores, estilo de trabajo o cosas que los distinguen como empresa.",
    placeholder: "Describe los valores y la cultura de la empresa...",
    min: 40,
    example:
      "Valoramos la puntualidad, el servicio al cliente y el trabajo en equipo. Preferimos ejemplos prácticos y cercanos a la operación diaria antes que teoría extensa.",
  },
  {
    key: "tools",
    title: "Herramientas y sistemas",
    icon: Layers,
    label: "¿Qué herramientas o sistemas usa el equipo en su trabajo diario?",
    hint: "Programas, plataformas o sistemas internos que se usan a diario y que los cursos deberían tener en cuenta.",
    placeholder: "Menciona las herramientas y sistemas que usa el equipo...",
    min: 20,
    example: "Usamos SAP para el inventario, el CRM Zoho para ventas y hojas de Excel para los reportes semanales.",
  },
];

/** Aviso al responsable de la empresa: qué pasa con lo que escribe y qué no debe escribir. */
export const AI_PROCESSING_NOTICE =
  "Para personalizar los exámenes y cursos usamos inteligencia artificial de un tercero. Por favor no escribas nombres de personas, correos ni números de identificación.";
