import React from "react";
import { Check } from "lucide-react";
import "./CheckList.css";

/**
 * CheckList — lista de beneficios o requisitos con una marca de verificación por ítem.
 *
 * @param {Array<node>} items
 */
const CheckList = ({ items = [], className = "" }) => (
  <ul className={["check-list", className].filter(Boolean).join(" ")}>
    {items.map((item, index) => (
      <li key={index} className="check-list__item">
        <Check className="check-list__icon" size={20} strokeWidth={2.5} aria-hidden="true" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

export default CheckList;
