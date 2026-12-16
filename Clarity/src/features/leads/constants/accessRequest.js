import { Briefcase, Building2, Mail, Smartphone, User } from "lucide-react";
import { LEGAL_ROUTES } from "@/lib/site";

/** Pasos del formulario y los campos de cada uno (para mostrar sus errores y volver al paso de un error). */
export const ACCESS_STEPS = [
  { label: "Sobre usted", fields: ["name", "role", "email", "phone"] },
  { label: "Su empresa", fields: ["company", "size", "country"] },
  { label: "Su interés", fields: ["interests", "message", "consent"] },
];

export const PERSON_FIELDS = [
  { name: "name", label: "Nombre y apellido", icon: User, autoComplete: "name", placeholder: "Ej.: Laura Martínez" },
  { name: "role", label: "Su cargo", icon: Briefcase, autoComplete: "organization-title", placeholder: "Ej.: Directora de talento humano" },
  { name: "email", label: "Correo corporativo", icon: Mail, type: "email", autoComplete: "email", placeholder: "nombre@empresa.com" },
  { name: "phone", label: "Teléfono (opcional)", icon: Smartphone, type: "tel", autoComplete: "tel", placeholder: "+57 300 000 0000" },
];

export const COMPANY_FIELDS = [
  { name: "company", label: "Empresa", icon: Building2, autoComplete: "organization", placeholder: "Nombre de la empresa" },
];

// Deben coincidir con las listas del backend (backend/validations/accessRequest.js).
const toOptions = (labels) => labels.map((label) => ({ value: label, label }));

export const COMPANY_SIZES = toOptions(["1 a 50", "51 a 200", "201 a 1.000", "Más de 1.000"]);
export const COUNTRIES = toOptions(["Colombia", "México", "Perú", "Chile", "Ecuador", "Otro"]);

export const INTERESTS = [
  "Diagnóstico de competencias",
  "Cursos generados con IA",
  "Seguimiento y reportes",
  "Varias empresas o sedes",
];

export const EMPTY_ACCESS_REQUEST = {
  name: "", role: "", email: "", phone: "",
  company: "", size: "", country: "Colombia",
  interests: [], message: "", consent: false,
  website: "", // campo trampa: las personas no lo ven; si llega lleno, lo llenó un bot
};

export const PRIVACY_POLICY_URL = LEGAL_ROUTES.privacy;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mensaje de error por campo; un campo sin error no aparece en el resultado. */
export const validateAccessRequest = (values) => {
  const errors = {};
  if (!values.name.trim()) errors.name = "Escriba su nombre.";
  if (!values.role.trim()) errors.role = "Indique su cargo.";
  if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = "Escriba un correo válido.";
  if (!values.company.trim()) errors.company = "Escriba el nombre de la empresa.";
  if (!values.size) errors.size = "Elija un rango.";
  if (!values.consent) errors.consent = "Necesitamos su autorización para contactarle.";
  return errors;
};
