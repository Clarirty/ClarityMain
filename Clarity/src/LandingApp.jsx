import React, { useLayoutEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { Navbar, ScrollToTop } from "./components";
import { ToastProvider } from "./components/feedback";

import Home from "./pages/Home/Home";
import About from "./pages/About/About";
import Privacy from "./pages/Legal/Privacy";
import Terms from "./pages/Legal/Terms";

/** La landing sola: sin sesión ni paneles. Cualquier otra dirección lleva a la portada. */
function LandingApp() {
  // El tema claro se decide en <body> (como en App.jsx): sin esta clase los textos usan los colores del tema oscuro.
  useLayoutEffect(() => {
    document.body.classList.add("theme-light");
    return () => document.body.classList.remove("theme-light");
  }, []);

  return (
    <ToastProvider>
      <Router>
        <ScrollToTop />
        <Navbar />
        <div className="main-layout">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/quienes-somos" element={<About />} />
            <Route path="/privacidad" element={<Privacy />} />
            <Route path="/terminos" element={<Terms />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </Router>
    </ToastProvider>
  );
}

export default LandingApp;
