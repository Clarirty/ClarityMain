/** Duración legible: "45 min", "2 h", "1 h 30 min". */
export const formatHours = hours => {
  const value = Number(hours) || 0;
  if (!value) return null;
  const whole = Math.floor(value);
  const minutes = Math.round((value - whole) * 60);
  if (!whole) return `${minutes} min`;
  return minutes ? `${whole} h ${minutes} min` : `${whole} h`;
};
