import React from "react";
import { Minus, Star } from "lucide-react";
import FlameIcon from "./FlameIcon";

const DAY_NAMES = { L: "lunes", M: "martes", X: "miércoles", J: "jueves", V: "viernes", S: "sábado", D: "domingo" };

/**
 * La semana de lunes a domingo: los días con práctica encendidos (dorados si hizo todos sus desafíos), hoy con un
 * anillo si aún falta practicar.
 * @param {boolean} celebrate - Hoy se enciende con un pequeño salto (en la celebración).
 */
const StreakWeek = ({ week, celebrate = false }) => (
  <ol className="streak-week" aria-label="Tu semana">
    {week.map((day) => {
      const state = day.done ? "done" : day.today ? "today" : day.future ? "future" : "missed";
      const status = day.gold ? "día dorado" : day.done ? "practicaste" : day.today ? "hoy, aún sin practicar" : day.future ? "por venir" : "sin práctica";
      return (
        <li key={day.day} className={`streak-week__day streak-week__day--${state}${day.gold ? " streak-week__day--gold" : ""}${celebrate && day.today && day.done ? " streak-week__day--celebrate" : ""}`}>
          <span className="streak-week__dot" aria-label={`${DAY_NAMES[day.label] || day.label}: ${status}`}>
            {day.gold ? <Star size={16} fill="currentColor" aria-hidden="true" /> : day.done || day.today ? <FlameIcon size={16} lit={day.done} /> : <Minus size={12} aria-hidden="true" />}
          </span>
          <span className="streak-week__label" aria-hidden="true">{day.label}</span>
        </li>
      );
    })}
  </ol>
);

export default StreakWeek;
