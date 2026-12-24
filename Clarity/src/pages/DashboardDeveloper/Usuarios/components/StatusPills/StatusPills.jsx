import React from "react";
import { ACCESS_STATUS_OPTIONS } from "@/features/people/status";

const PILLS = [{ value: "", label: "Todos" }, ...ACCESS_STATUS_OPTIONS];

/** Filtro de estado de acceso como píldoras (usuarios y administradores). */
const StatusPills = ({ label, value, onChange }) => (
  <div className="filter-bar__pills" role="group" aria-label={label}>
    {PILLS.map((pill) => (
      <button key={pill.value || "all"} type="button" className={`filter-pill ${value === pill.value ? "active" : ""}`} aria-pressed={value === pill.value} onClick={() => onChange(pill.value)}>
        {pill.label}
      </button>
    ))}
  </div>
);

export default StatusPills;
