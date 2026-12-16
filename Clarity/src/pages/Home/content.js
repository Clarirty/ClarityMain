import { BookOpen, Briefcase, ChartColumn, ChartLine, ClipboardCheck, Compass, History, Layers, Scan, ShieldCheck, UserCheck, Users } from "lucide-react";

/** Textos de la landing. Se editan aquí, no en los componentes de cada sección. */

export const METHOD_STEPS = [
  { icon: Briefcase, title: "Cargo", text: "Se registra el cargo y su contexto en la empresa." },
  { icon: Layers, title: "Competencias", text: "La IA propone competencias y niveles esperados." },
  { icon: ClipboardCheck, title: "Diagnóstico", text: "Cada persona presenta un examen hecho para su cargo." },
  { icon: BookOpen, title: "Formación", text: "Se generan cursos enfocados en la brecha detectada." },
  { icon: ChartLine, title: "Seguimiento", text: "Un tablero muestra el avance por persona, área y cargo." },
];

export const DIAGNOSIS_OUTCOMES = [
  { label: "Para la empresa", text: "Prioridades de formación por área y cargo" },
  { label: "Para la persona", text: "Una ruta corta con lo que le falta" },
];

export const ROLES = [
  { icon: ChartColumn, title: "Dirección y talento humano", text: "Visibilidad del nivel de competencia de la organización para decidir dónde invertir en formación." },
  { icon: Users, title: "Líderes de área", text: "Saber qué competencia frena a su equipo y a quién acompañar primero." },
  { icon: Compass, title: "Colaboradores", text: "Una ruta clara con su nivel actual y lo que necesita para el siguiente." },
];

export const PRINCIPLES = [
  { icon: UserCheck, title: "La IA propone, su equipo decide", text: "Competencias, exámenes y cursos se revisan y aprueban antes de llegar a los colaboradores." },
  { icon: Scan, title: "Nada genérico", text: "Cada examen se crea para un cargo y una empresa concretos, no desde un banco de preguntas común." },
  // Respaldado por: audit_log (0016), historial de revisión de cursos y eventos de cada examen (0031).
  { icon: History, title: "Trazabilidad de principio a fin", text: "Queda registro de quién creó, aprobó o cambió cada competencia, examen y curso, y de cuándo cada persona recibió, abrió y respondió su examen." },
  { icon: ShieldCheck, title: "Sus datos, bajo su control", text: "Cada empresa solo ve su propia información, y si deja de usar Clarity eliminamos sus datos cuando lo solicite." },
];

export const FOUNDER_PERKS = [
  "Implementación acompañada por nuestro equipo",
  "Influencia directa en las próximas funciones",
];

export const NEXT_STEPS = [
  "Le escribimos para agendar una conversación.",
  "Revisamos juntos sus cargos y prioridades de formación.",
  "Definimos el primer cargo con el que empezar.",
];

export const FAQS = [
  { q: "¿Qué necesito para empezar?", a: "La lista de cargos que quiere evaluar y las personas que los ocupan. Con eso preparamos las competencias de cada cargo." },
  { q: "¿Cómo se mide el nivel de cada persona?", a: "Cada competencia tiene niveles del 1 al 4. El examen diagnóstico ubica a la persona en uno de ellos y lo compara con el nivel que exige su cargo." },
  { q: "¿Evalúa competencias técnicas y también blandas?", a: "Sí. Para cada cargo puede incluir competencias técnicas y blandas, como negociación, servicio al cliente o trabajo en equipo." },
  { q: "¿Los exámenes son iguales para todas las empresas?", a: "No. Cada examen se crea para un cargo y una empresa concretos, con el contexto de su operación." },
  { q: "¿Qué ven los líderes y talento humano?", a: "Un tablero con el avance por persona, área y cargo, y las brechas que conviene atender primero." },
  { q: "¿Funciona si tenemos varias empresas, sedes o áreas?", a: "Sí. Puede organizar empresas, áreas y cargos por separado y ver el avance de cada uno." },
];
