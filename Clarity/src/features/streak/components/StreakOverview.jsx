import React from "react";
import { BookOpen, CalendarDays, Crown, RotateCcw } from "lucide-react";
import { streakDays } from "../streakText";
import StreakCalendar from "./StreakCalendar";
import "./StreakOverview.css";

const RULES = [
  { icon: BookOpen, text: "Avanzar en un curso o terminar un desafío enciende el día." },
  { icon: Crown, text: "Si haces todos los desafíos que te tocan ese día, queda dorado." },
  { icon: RotateCcw, text: "Si pasa un día entero sin practicar, la racha vuelve a empezar." },
];

/**
 * StreakOverview — la racha completa de la persona, para el panel lateral: tres cifras (mejor racha, días con
 * práctica y días dorados), el calendario mes a mes y, al pie, cómo funciona. La racha de hoy ya está en la página,
 * así que aquí no se repite. Llena el alto del panel: si sobra espacio, la tarjeta del calendario crece y su leyenda baja al pie.
 *
 * @param {object} streak - La racha como la da /streak (current, longest, days, gold_days, today, practiced_today, gold_today…).
 */
const StreakOverview = ({ streak }) => {
  const stats = [
    { label: "Mejor racha", value: streakDays(streak.longest) },
    { label: "Días con práctica", value: streak.days.length },
    { label: "Días dorados", value: streak.gold_days?.length || 0, gold: true },
  ];
  return (
    <div className="streak-overview">
      <dl className="streak-overview__stats">
        {stats.map((item) => (
          <div key={item.label} className={item.gold ? "is-gold" : ""}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>

      <div className="streak-overview__calendar">
        <StreakCalendar days={streak.days} goldDays={streak.gold_days} today={streak.today} />
      </div>

      <section className="streak-overview__how" aria-labelledby="streak-overview-how">
        <h3 id="streak-overview-how"><CalendarDays size={16} aria-hidden="true" /> Cómo funciona</h3>
        <ul>
          {RULES.map((rule) => {
            const Icon = rule.icon;
            return <li key={rule.text}><span aria-hidden="true"><Icon size={15} /></span>{rule.text}</li>;
          })}
        </ul>
      </section>
    </div>
  );
};

export default StreakOverview;
