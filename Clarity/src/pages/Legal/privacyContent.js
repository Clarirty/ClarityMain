/**
 * Versión para clientes y usuarios de la Política de Tratamiento de Datos Personales (CL-PTD-01, versión 01).
 * El texto de cada apartado es el del documento institucional; aquí se omite lo de gestión interna.
 */
import { SECTIONS_DATOS } from "./privacy/sectionsDatos";
import { SECTIONS_DERECHOS } from "./privacy/sectionsDerechos";

export const PRIVACY = {
  title: "Política de Tratamiento de Datos Personales",
  intro: "Lo que necesita saber sobre sus datos en CLARITY LEARNING S.A.S. Puede solicitar la Política completa (CL-PTD-01, versión 01), sin costo, por los canales de atención.",
  updatedAt: "diciembre de 2026",
  sections: [...SECTIONS_DATOS, ...SECTIONS_DERECHOS],
};
