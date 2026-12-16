import { CONTACT_EMAIL, LEGAL_ROUTES, SITE_NAME } from "@/lib/site";

const CONTACT = CONTACT_EMAIL ?? "el correo de contacto publicado en este sitio";

/**
 * BORRADOR para revisión legal: describe cómo funciona la plataforma hoy; no sustituye el criterio de un abogado.
 * Falta confirmar con el contrato comercial vigente: titularidad de los datos, disponibilidad, responsabilidad y jurisdicción.
 */
export const TERMS = {
  title: "Términos y condiciones de uso",
  intro: `Estos términos regulan el uso de este sitio y de la plataforma ${SITE_NAME}. Léalos antes de usarla.`,
  updatedAt: "15 de diciembre de 2026",
  sections: [
    {
      title: "Aceptación",
      body: [`Al usar este sitio o la plataforma usted acepta estos términos y nuestra política de tratamiento de datos personales (${LEGAL_ROUTES.privacy}). Si no está de acuerdo, no la use.`],
    },
    {
      title: "Qué es la plataforma",
      body: [`${SITE_NAME} es una plataforma de desarrollo de competencias para empresas: define lo que cada cargo debe dominar, diagnostica a cada persona, genera la formación que cierra la brecha y permite hacer seguimiento del avance.`],
    },
    {
      title: "Cuentas y acceso",
      body: [
        "El acceso a la plataforma se da por invitación de la empresa cliente, que administra a sus usuarios. Usted es responsable de mantener la confidencialidad de su cuenta y de lo que se haga con ella.",
        "Si sospecha que alguien usó su cuenta sin permiso, avísenos de inmediato.",
      ],
    },
    {
      title: "Uso aceptable",
      body: [
        "Usted se compromete a no:",
        ["Intentar acceder a información de otras empresas o personas.", "Interferir con el funcionamiento o la seguridad de la plataforma.", "Usarla para fines ilegales o para suplantar a otra persona.", "Copiar, revender o redistribuir sus contenidos sin autorización."],
      ],
    },
    {
      title: "Contenido generado con inteligencia artificial",
      body: ["Las competencias, los exámenes y los cursos se generan con apoyo de inteligencia artificial y son revisados y aprobados por el equipo de la empresa antes de llegar a los colaboradores. Aun así pueden contener errores; la empresa es responsable de revisar y aprobar lo que publica."],
    },
    {
      title: "Propiedad intelectual",
      body: [`La plataforma, su diseño, marcas y contenidos propios son de ${SITE_NAME} o de sus licenciantes. Estos términos no le transfieren ningún derecho sobre ellos, salvo el de usarla según lo aquí descrito.`],
    },
    {
      title: "Datos de la empresa",
      body: ["La información que una empresa carga en la plataforma sigue siendo suya. Nosotros la tratamos solo para prestar el servicio, según la política de tratamiento de datos personales."],
    },
    {
      title: "Disponibilidad y cambios del servicio",
      body: ["Procuramos que la plataforma esté disponible, pero puede haber interrupciones por mantenimiento o por causas ajenas a nosotros. Podemos mejorar, cambiar o retirar funciones avisando con antelación razonable cuando sea posible."],
    },
    {
      title: "Limitación de responsabilidad",
      body: ["La plataforma es una herramienta de apoyo para la formación. No garantizamos resultados de desempeño específicos. En la medida en que la ley lo permita, no respondemos por daños indirectos derivados del uso de la plataforma."],
    },
    {
      title: "Ley aplicable",
      body: ["Estos términos se rigen por las leyes de la República de Colombia. Cualquier diferencia se resolverá ante los jueces competentes en ese país."],
    },
    {
      title: "Cambios y contacto",
      body: [`Podemos actualizar estos términos y publicaremos la nueva versión en esta página con su fecha. Para cualquier duda escríbanos a ${CONTACT}.`],
    },
  ],
};
