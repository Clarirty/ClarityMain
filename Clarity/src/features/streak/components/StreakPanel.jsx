import React from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui";
import { streakDays, streakMessage } from "../streakText";
import FlameIcon from "./FlameIcon";
import StreakWeek from "./StreakWeek";
import "./Streak.css";

/**
 * La racha en detalle: días seguidos, mensaje, la semana y la mejor racha. La llama es dorada el día que la
 * persona hizo todos los desafíos que le tocaban.
 * @param {"default"|"hero"} variant - "hero": grande y a todo el ancho, en la parte de arriba de una página (llama y
 *                                     número | semana | mejor racha y el calendario).
 * @param {Function} onOpenCalendar  - Si llega, muestra el botón "Ver calendario".
 */
const StreakPanel = ({ streak, headingId = "streak-panel-title", variant = "default", onOpenCalendar }) => {
  const hero = variant === "hero";
  if (!hero && onOpenCalendar) {
    // En la página de Desafíos: cifra y calendario arriba, mensaje y la semana debajo, sin pie.
    return (
      <div className={`streak-panel streak-panel--compact${streak.gold_today ? " streak-panel--gold" : ""}`}>
        <div className="streak-panel__top">
          <h2 id={headingId} className="streak-panel__count">
            <FlameIcon size={22} lit gold={streak.gold_today} /> {streakDays(streak.current)}
          </h2>
          <Button size="sm" variant="ghost" iconLeft={<CalendarDays size={16} />} onClick={onOpenCalendar}>Ver calendario</Button>
        </div>
        <p className="streak-panel__message">{streakMessage(streak)}</p>
        <StreakWeek week={streak.week} />
      </div>
    );
  }
  return (
    <div className={`streak-panel${hero ? " streak-panel--hero" : ""}${streak.gold_today ? " streak-panel--gold" : ""}`}>
      <div className="streak-panel__head">
        <span className="streak-panel__flame">
          <FlameIcon size={hero ? 60 : 44} lit={streak.practiced_today} gold={streak.gold_today} animated />
        </span>
        <div>
          <h2 id={headingId} className="streak-panel__count">
            {hero ? <><strong>{streak.current}</strong> <span>{streak.current === 1 ? "día" : "días"} de racha</span></> : <>{streakDays(streak.current)} <span>de racha</span></>}
          </h2>
          <p className="streak-panel__message">{streakMessage(streak)}</p>
        </div>
      </div>
      <StreakWeek week={streak.week} />
      <div className="streak-panel__foot">
        <span>Mejor racha: <strong>{streakDays(streak.longest)}</strong></span>
        {hero
          ? <span>Cuenta avanzar en un curso o terminar un desafío. Si haces todos los de tu día, la llama se vuelve dorada.</span>
          : <span>Cuenta avanzar en un curso o terminar un desafío.</span>}
        {onOpenCalendar && (
          <Button size="sm" variant="outline" iconLeft={<CalendarDays size={16} />} onClick={onOpenCalendar}>Ver calendario</Button>
        )}
      </div>
    </div>
  );
};

export default StreakPanel;
