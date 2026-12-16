import React from "react";

/**
 * Red de última instancia para excepciones no controladas al renderizar
 * (un `.map()` sobre `undefined`, una prop que faltó, etc.) — sin esto,
 * React desmonta toda la app y el usuario ve una pantalla en blanco, sin
 * ninguna pista de qué pasó. Tiene que ser una clase: los error boundaries
 * de React todavía no existen como hook.
 *
 * La pantalla de error la pone quien lo usa (`fallback`): un componente común no debe importar páginas.
 */
export default class ErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Error no controlado en la UI:", error, info);
  }

  render() {
    if (this.state.hasError) return this.props.fallback ?? null;
    return this.props.children;
  }
}
