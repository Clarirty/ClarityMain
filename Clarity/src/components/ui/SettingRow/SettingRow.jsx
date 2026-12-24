import React from "react";
import "./SettingRow.css";

/** Un dato de la empresa en una fila: etiqueta, valor y, si se puede cambiar, su botón a la derecha. */
const SettingRow = ({ label, value, note, action, missing = "Pendiente" }) => (
  <div className="setting-row">
    <div className="setting-row__text">
      <span className="setting-row__label">{label}</span>
      {value ? <span className="setting-row__value">{value}</span> : <span className="setting-row__missing">{missing}</span>}
      {note && <span className="setting-row__note">{note}</span>}
    </div>
    {action}
  </div>
);

export default SettingRow;
