import React, { useState } from "react";
import { Select } from "@/components/form";
import { useToast } from "@/components/feedback";
import "./RoleSelect.css";

const ROLE_OPTIONS = [
  { value: "member", label: "Usuario" },
  { value: "admin", label: "Administrador" },
];

/**
 * Selector de rol (Usuario/Administrador) de una membresía de empresa —
 * reemplaza a un item escondido en un menú de tres puntos: es un dato que se
 * quiere ver de un vistazo, no una acción que haya que ir a buscar.
 *
 * Optimista: cambia visualmente al toque y llama a `onChange` (el PATCH
 * real); si falla, revierte solo y avisa con un toast, en vez de dejar
 * mostrando un rol que en realidad no se guardó.
 */
const RoleSelect = ({ roleSlug, onChange }) => {
  const toast = useToast();
  const [value, setValue] = useState(roleSlug === "admin" ? "admin" : "member");

  // Si la lista se recarga con un roleSlug distinto (por ejemplo, lo cambió
  // otra persona), reflejarlo acá — mismo patrón de "sincronizar con una
  // prop que cambió" que ya usan los demás paneles de este módulo.
  const [loadedRoleSlug, setLoadedRoleSlug] = useState(roleSlug);
  if (loadedRoleSlug !== roleSlug) {
    setLoadedRoleSlug(roleSlug);
    setValue(roleSlug === "admin" ? "admin" : "member");
  }

  const handleChange = async (next) => {
    if (next === value) return;
    const previous = value;
    setValue(next);
    try {
      await onChange(next);
    } catch (err) {
      setValue(previous);
      toast.error(err.message || "No pudimos cambiar el rol.");
    }
  };

  return <Select className="role-select" options={ROLE_OPTIONS} value={value} onChange={handleChange} />;
};

export default RoleSelect;
