import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Badge, Button, SlideOver } from "@/components/ui";
import { plural } from "@/lib/plural";
import "./ChallengeDemandPanel.css";

/**
 * Panel lateral de Developer › Desafíos: qué competencias piden desafíos según el último diagnóstico de cada
 * persona, cuántos hay publicados de cada una y cuántos están listos para publicar. Las que no tienen ninguno en
 * el catálogo hay que crearlas en el código (por PR).
 *
 * `demand` viene de /challenge-admin: { target, threshold, uncovered, competencies: [{ competency, people, published, ready }] }.
 * `shortToday`: cuántas personas recibieron hoy menos desafíos de los que les tocan.
 * `onShow(competency)`: filtra la lista por esa competencia (solo si hay desafíos de ella en el catálogo).
 */
const ChallengeDemandPanel = ({ isOpen, onClose, demand, shortToday = 0, onShow }) => {
  if (!demand) return null;
  const { target, threshold, competencies } = demand;
  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      title="Competencias que piden desafíos"
      description={`Las que quedaron bajo ${threshold}% en el último diagnóstico de cada persona. Con ${target} publicados una competencia queda cubierta.`}
      bodyClassName="challenge-demand"
    >
      {shortToday > 0 && (
        <p className="challenge-demand__today">
          <AlertTriangle size={16} aria-hidden="true" />
          Hoy {shortToday === 1 ? "1 persona recibió" : `${shortToday} personas recibieron`} menos desafíos de los que le tocan.
        </p>
      )}
      {competencies.length === 0 ? (
        <p className="challenge-demand__empty">
          <CheckCircle2 size={18} aria-hidden="true" />
          Nadie tiene competencias bajo la meta en su último diagnóstico.
        </p>
      ) : (
        <ul className="challenge-demand__list">
          {competencies.map((item) => {
            const covered = item.published >= target;
            const inCatalog = item.published + item.ready > 0;
            return (
              <li key={item.competency} className="challenge-demand__item">
                <div className="challenge-demand__main">
                  <span className="challenge-demand__name">{item.competency}</span>
                  <span className="challenge-demand__facts">
                    {plural(item.people, "persona la necesita", "personas la necesitan")}
                    {" · "}{item.published} de {target} publicados
                    {item.ready > 0 && ` · ${plural(item.ready, "listo para publicar", "listos para publicar")}`}
                    {!inCatalog && " · hay que crearlos por PR"}
                  </span>
                </div>
                <div className="challenge-demand__side">
                  <Badge variant={covered ? "success" : "warning"}>{covered ? "Cubierta" : `Faltan ${target - item.published}`}</Badge>
                  {inCatalog && onShow && (
                    <Button variant="ghost" size="sm" onClick={() => onShow(item.competency)} aria-label={`Ver desafíos de ${item.competency}`}>Ver</Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SlideOver>
  );
};

export default ChallengeDemandPanel;
