import React from "react";
import { streakDays, streakMessage } from "../streakText";
import FlameIcon from "./FlameIcon";
import StreakCalendar from "./StreakCalendar";
import StreakWeek from "./StreakWeek";
import "./StreakOverview.css";

/**
 * StreakOverview — la racha completa de la persona, para el panel lateral: los días seguidos y la mejor racha, qué
 * hacer hoy, la semana y el calendario mes a mes.
 *
 * @param {object} streak - La racha como la da /streak (current, longest, days, gold_days, today, week, practiced_today, gold_today…).
 */
const StreakOverview = ({ streak }) => (
  <div className="streak-overview">
    <div className="streak-overview__head">
      <h4 className="streak-overview__count"><FlameIcon size={22} lit gold={streak.gold_today} /> {streakDays(streak.current)}</h4>
      <span>Mejor racha: {streakDays(streak.longest)}</span>
    </div>
    <p className="streak-overview__message">{streakMessage(streak)}</p>
    {streak.week && <StreakWeek week={streak.week} />}
    <StreakCalendar days={streak.days} goldDays={streak.gold_days} today={streak.today} />
  </div>
);

export default StreakOverview;
