import { createContext, useContext } from "react";

export const StreakContext = createContext(null);

/** La racha cargada, o null si todavía no llega (o no se pudo cargar). */
export const useStreak = () => useContext(StreakContext);
