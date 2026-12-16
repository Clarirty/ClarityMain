import React, { useCallback, useEffect, useRef, useState } from "react";
import StreakCelebration from "./components/StreakCelebration";
import { getStreak, PRACTICE_EVENT } from "./services/streakService";
import { StreakContext } from "./streakContext";

/**
 * Racha de la persona para todo el panel de usuario. Carga la racha al entrar, la vuelve a pedir cada vez que la
 * persona practica (evento PRACTICE_EVENT) y, si con eso se encendió la racha de hoy, muestra la celebración.
 * Si la racha no se puede cargar, simplemente no se muestra: nunca bloquea el panel.
 */

const REFRESH_ON_FOCUS_MS = 5 * 60 * 1000;

export const StreakProvider = ({ children }) => {
  const [streak, setStreak] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const latest = useRef(null);
  const loadedAt = useRef(0);

  /** Guarda la racha nueva y, si se pidió, celebra cuando hoy pasó de "sin practicar" a "practicó". */
  const apply = useCallback((data, celebrate) => {
    const before = latest.current;
    latest.current = data;
    loadedAt.current = Date.now();
    setStreak(data);
    if (celebrate && before && !before.practiced_today && data.practiced_today) {
      setCelebration({ from: before.current, streak: data });
    }
  }, []);

  // La racha es un extra: si el servidor no responde, el panel sigue igual.
  const load = useCallback((celebrate) => getStreak().then((data) => apply(data, celebrate)).catch(() => {}), [apply]);

  useEffect(() => {
    let active = true;
    getStreak().then((data) => { if (active) apply(data, false); }).catch(() => {});
    return () => { active = false; };
  }, [apply]);

  useEffect(() => {
    const onPractice = () => load(true);
    // Si la pestaña quedó abierta de un día para otro, al volver se actualiza.
    const onFocus = () => { if (Date.now() - loadedAt.current > REFRESH_ON_FOCUS_MS) load(false); };
    window.addEventListener(PRACTICE_EVENT, onPractice);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener(PRACTICE_EVENT, onPractice);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  return (
    <StreakContext.Provider value={streak}>
      {children}
      {celebration && (
        <StreakCelebration from={celebration.from} streak={celebration.streak} onClose={() => setCelebration(null)} />
      )}
    </StreakContext.Provider>
  );
};
