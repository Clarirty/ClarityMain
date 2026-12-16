/** Textos de la racha. */

export const streakDays = (count) => `${count} ${count === 1 ? "día" : "días"}`;

/** Qué decirle a la persona según su racha. */
export const streakMessage = (streak) => {
  if (!streak) return "";
  if (streak.gold_today) return "¡Día dorado! Hiciste todos tus desafíos de hoy.";
  if (streak.practiced_today) {
    return streak.current === 1
      ? "¡Encendiste tu racha! Vuelve mañana para llegar a 2 días."
      : `¡Hoy ya practicaste! Vuelve mañana para llegar a ${streakDays(streak.current + 1)}.`;
  }
  if (streak.at_risk) return `Practica hoy para no perder tu racha de ${streakDays(streak.current)}.`;
  return "Avanza en un curso o termina un desafío para encender tu racha.";
};
