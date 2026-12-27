/**
 * Punto de entrada solo para compilar: convierte las páginas públicas en HTML para que los buscadores y los
 * rastreadores de IA, que no ejecutan JavaScript, lean su texto. En el navegador React vuelve a dibujar la página.
 */
import React from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { Navbar } from "./components";
import { ToastProvider } from "./components/feedback";
import Home from "./pages/Home/Home";
import About from "./pages/About/About";
import Privacy from "./pages/Legal/Privacy";
import Terms from "./pages/Legal/Terms";
import { ABOUT_META, HOME_META, PRIVACY_META, TERMS_META } from "./pages/pageMeta";

export const PAGES = [
  { ...HOME_META, file: "index.html", Page: Home },
  { ...ABOUT_META, file: "quienes-somos.html", Page: About },
  { ...PRIVACY_META, file: "privacidad.html", Page: Privacy },
  { ...TERMS_META, file: "terminos.html", Page: Terms },
];

export const render = ({ path, Page }) =>
  renderToString(
    <ToastProvider>
      <StaticRouter location={path}>
        <Navbar />
        <div className="main-layout">
          <Page />
        </div>
      </StaticRouter>
    </ToastProvider>,
  );
