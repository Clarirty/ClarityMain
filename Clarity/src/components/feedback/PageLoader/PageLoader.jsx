import React from "react";
import "./PageLoader.css";

/**
 * Pantalla de espera de página completa, para los momentos en que la app
 * todavía no sabe a dónde mandar a alguien: ¿hay sesión? (`AuthContext` al
 * montar), ¿el rol alcanza para esta ruta? (`ProtectedRoute`), ¿la
 * invitación existe? (`AcceptInvite`). Antes esos huecos, aunque duraran
 * una fracción de segundo, dejaban ver la pantalla de abajo (el propio
 * login, por ejemplo) antes de redirigir — un "flash" confuso. Un spinner
 * de marca en vez de uno genérico, y siempre el mismo en toda la app.
 */
const PageLoader = () => (
  <div className="page-loader theme-light">
    <div className="page-loader-ring" aria-hidden="true" />
    <p className="page-loader-text">Clarity Learning</p>
  </div>
);

export default PageLoader;
