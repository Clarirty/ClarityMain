import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./StreakCalendar.css";

const WEEK = ["L", "M", "X", "J", "V", "S", "D"];
const monthName = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const capitalize = (text) => text.charAt(0).toLocaleUpperCase("es") + text.slice(1);

/** "2026-12" → el mes siguiente o el anterior. */
const shiftMonth = (month, delta) => {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
};

/** Las celdas del mes, de lunes a domingo; los huecos antes del día 1 van vacíos. */
const cellsOf = (month) => {
  const first = new Date(`${month}-01T12:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: total }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`),
  ];
};

/**
 * StreakCalendar — los días de racha en un calendario mensual: ✓ los días con práctica, ★ (dorado) los días en que
 * hizo todos los desafíos que le tocaban, y hoy con borde punteado. Se recorre mes a mes, desde el
 * primer mes con práctica hasta el actual.
 *
 * @param {boolean}  showSummary - Cuenta del mes bajo su nombre (la usa el panel de administración)
 * @param {string[]} days     - Días AAAA-MM-DD con práctica.
 * @param {string[]} goldDays - Días dorados.
 * @param {string}   today    - Hoy, AAAA-MM-DD (de Colombia, como lo da el servidor).
 */
const StreakCalendar = ({ days = [], goldDays = [], today, showSummary = false }) => {
  const current = today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const practiced = useMemo(() => new Set(days), [days]);
  const gold = useMemo(() => new Set(goldDays), [goldDays]);
  const firstMonth = days.length ? [...days].sort()[0].slice(0, 7) : current;

  const cells = cellsOf(month);
  const practicedCount = cells.filter((day) => day && practiced.has(day)).length;
  const goldCount = cells.filter((day) => day && gold.has(day)).length;
  const label = capitalize(monthName.format(new Date(`${month}-01T12:00:00Z`)));

  return (
    <section className="streak-calendar" aria-label={`Racha de ${label}`}>
      <header className="streak-calendar__head">
        <div className="streak-calendar__title">
          <strong>{label}</strong>
          {showSummary && <span>{practicedCount === 1 ? "1 día con práctica" : `${practicedCount} días con práctica`}{goldCount > 0 && ` · ${goldCount === 1 ? "1 dorado" : `${goldCount} dorados`}`}</span>}
        </div>
        <span className="streak-calendar__navs">
          <button type="button" className="streak-calendar__nav" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= firstMonth} aria-label="Mes anterior">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button type="button" className="streak-calendar__nav" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= current} aria-label="Mes siguiente">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </span>
      </header>

      <div className="streak-calendar__grid" role="grid" aria-readonly="true">
        <div className="streak-calendar__row" role="row">
          {WEEK.map((name) => <span key={name} className="streak-calendar__weekday" role="columnheader">{name}</span>)}
        </div>
        {Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) => (
          <div key={week} className="streak-calendar__row" role="row">
            {cells.slice(week * 7, week * 7 + 7).map((day, index) => {
              if (!day) return <span key={`empty-${index}`} className="streak-calendar__cell is-empty" role="gridcell" />;
              const isGold = gold.has(day);
              const isDone = practiced.has(day);
              const state = isGold ? "día dorado" : isDone ? "con práctica" : day > today ? "por venir" : "sin práctica";
              return (
                <span
                  key={day}
                  role="gridcell"
                  className={`streak-calendar__cell${isDone ? " is-done" : ""}${isGold ? " is-gold" : ""}${day === today ? " is-today" : ""}${day > today ? " is-future" : ""}`}
                  aria-label={`${dayName.format(new Date(`${day}T12:00:00Z`))}: ${state}`}
                  title={capitalize(state)}
                >
                  <span className="streak-calendar__number">{Number(day.slice(8))}</span>
                  {isDone && <span className="streak-calendar__mark" aria-hidden="true">{isGold ? "★" : "✓"}</span>}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="streak-calendar__legend">
        <li><span aria-hidden="true">✓</span> Cumplido</li>
        <li><span aria-hidden="true">★</span> Día dorado (todos los desafíos del día)</li>
        <li>Punteado: hoy</li>
      </ul>
    </section>
  );
};

export default StreakCalendar;
