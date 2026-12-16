import React from "react";
import { ArrowLeft } from "lucide-react";
import "./PanelBackLink.css";

/** Enlace "Volver a <nombre>" de las vistas internas de un panel. */
const PanelBackLink = ({ name, onClick }) => (
  <button type="button" className="panel-back-link" onClick={onClick}>
    <ArrowLeft size={15} />
    Volver a {name}
  </button>
);

export default PanelBackLink;
