import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

const CONTACT = CONTACT_EMAIL ?? "el correo de contacto publicado en este sitio";

/**
 * BORRADOR para revisión legal: describe lo que la plataforma hace hoy; no sustituye el criterio de un abogado.
 * Falta agregar los datos de la sociedad (razón social, NIT, domicilio) y confirmar los plazos y proveedores.
 * Marco de referencia: Ley 1581 de 2012 y Decreto 1377 de 2013 (Colombia).
 */
export const PRIVACY = {
  title: "Política de tratamiento de datos personales",
  intro: `Esta política explica qué datos personales trata ${SITE_NAME}, para qué los usa y cómo puede ejercer sus derechos sobre ellos.`,
  updatedAt: "15 de diciembre de 2026",
  sections: [
    {
      title: "Quién es el responsable",
      body: [`${SITE_NAME} es el responsable del tratamiento de los datos que usted nos entrega a través de este sitio. Para cualquier consulta sobre esta política puede escribirnos a ${CONTACT}.`],
    },
    {
      title: "Qué datos recogemos",
      body: [
        "Cuando solicita acceso desde este sitio, le pedimos:",
        ["Nombre, cargo, correo electrónico y, si quiere, teléfono.", "Empresa, número de colaboradores y país.", "Los temas que le interesan y el mensaje que decida escribir."],
        "Cuando una empresa usa la plataforma, tratamos por encargo suyo los datos de las personas que la utilizan: nombre, correo, cargo, resultados de las evaluaciones y avance en la formación.",
      ],
    },
    {
      title: "Para qué los usamos",
      body: [
        "Usamos sus datos únicamente para:",
        ["Responder su solicitud de acceso y agendar una conversación.", "Prestar el servicio a las empresas que lo contratan, incluido el soporte.", "Mantener la seguridad de la plataforma y cumplir obligaciones legales."],
        "No usaremos sus datos para fines distintos sin pedirle antes su autorización.",
      ],
    },
    {
      title: "Su autorización",
      body: ["Al enviar el formulario usted marca una casilla de autorización. Guardamos la fecha y hora en que la aceptó y la versión del texto que aceptó, para poder demostrarla. Puede revocarla en cualquier momento escribiéndonos."],
    },
    {
      title: "Con quién los compartimos",
      body: [
        "Compartimos datos solo con proveedores que nos prestan servicios para operar la plataforma, como alojamiento de la información, autenticación, envío de correo y generación de contenido con inteligencia artificial. Ellos únicamente los tratan para prestarnos ese servicio.",
        "También podemos entregarlos a una autoridad cuando la ley lo exija.",
      ],
    },
    {
      title: "Sus derechos",
      body: [
        "Como titular de los datos, usted tiene derecho a:",
        ["Conocer, actualizar y rectificar sus datos.", "Solicitar prueba de la autorización que nos dio.", "Ser informado del uso que damos a sus datos.", "Revocar la autorización y solicitar la supresión de sus datos.", "Presentar quejas ante la Superintendencia de Industria y Comercio.", "Acceder de forma gratuita a sus datos."],
      ],
    },
    {
      title: "Cómo ejercer sus derechos",
      body: [`Escríbanos a ${CONTACT} indicando qué quiere hacer y con qué correo se registró. Responderemos dentro de los plazos que establece la Ley 1581 de 2012.`],
    },
    {
      title: "Seguridad",
      body: ["Aplicamos medidas técnicas y organizativas razonables para proteger la información, como separar el acceso por empresa y registrar las acciones que modifican datos. Ningún sistema es completamente infalible, pero trabajamos para reducir los riesgos."],
    },
    {
      title: "Cuánto tiempo los conservamos",
      body: ["Conservamos sus datos mientras sean necesarios para las finalidades descritas o para cumplir obligaciones legales. Si una empresa deja de usar la plataforma y lo solicita, eliminamos sus datos."],
    },
    {
      title: "Cambios a esta política",
      body: ["Si cambiamos esta política, publicaremos la nueva versión en esta página con su fecha de actualización. Si el cambio afecta la finalidad de sus datos, le pediremos de nuevo su autorización."],
    },
  ],
};
