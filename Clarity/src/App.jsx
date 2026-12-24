import React, { Suspense, useLayoutEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Navbar, ScrollToTop } from "./components";
import { PageLoader, ToastProvider } from "./components/feedback";
import { AuthProvider } from "./auth/AuthContext";
import ProtectedRoute from "./auth/ProtectedRoute";
import { useAuth } from "./auth/useAuth";
import { isProviderOwner } from "./pages/DashboardProvider/providerRole";

import Home from "./pages/Home/Home";
import Privacy from "./pages/Legal/Privacy";
import Terms from "./pages/Legal/Terms";
// Catálogo de componentes: solo en desarrollo, y en un chunk aparte para que no viaje en producción.
const UIKit = React.lazy(() => import("./pages/UIKit"));
// Banco visual del rediseño de la app (componentes con data-ui="app"): también solo en desarrollo.
const UIKitApp = React.lazy(() => import("./pages/UIKitApp/UIKitApp"));
import Login from "./pages/Login/Login";
import AcceptInvite from "./pages/AcceptInvite/AcceptInvite";
import AcceptInviteSuccess from "./pages/AcceptInviteSuccess/AcceptInviteSuccess";
import NotFound from "./pages/NotFound/NotFound";
import { canEnterEmployeePanel } from "./auth/panelAccess";
import Forbidden from "./pages/Forbidden/Forbidden";
import SessionExpired from "./pages/SessionExpired/SessionExpired";
import ServerError from "./pages/ServerError/ServerError";
const Onboarding = React.lazy(() => import("./pages/Onboarding/Onboarding"));
const CompanyOnboarding = React.lazy(() => import("./pages/CompanyOnboarding/CompanyOnboarding"));
const InfoEmpresa = React.lazy(() => import("./pages/DashboardAdmin/InfoEmpresa/InfoEmpresa"));
const CargoConflict = React.lazy(() => import("./pages/CargoConflict/CargoConflict"));
const AccountSuspended = React.lazy(() => import("./pages/AccountSuspended/AccountSuspended"));

// Cada panel y los pasos posteriores al login se descargan solo cuando alguien entra:
// un empleado no baja el código de Developer, ni al revés (ver SuspendedOutlet en cada panel).

// Rutas de DashboardDeveloper
const DashboardDeveloper = React.lazy(() => import("./pages/DashboardDeveloper/DashboardDeveloper"));
const Dashboard = React.lazy(() => import("./pages/DashboardDeveloper/Dashboard/Dashboard"));
const UsuariosManagement = React.lazy(() => import("./pages/DashboardDeveloper/Usuarios/UsuariosManagement"));
const TicketsManagement = React.lazy(() => import("./features/tickets/TicketsManagement"));
const CursosManagement = React.lazy(() => import("./features/courses/CursosManagement"));
const SettingsManagement = React.lazy(() => import("./pages/DashboardDeveloper/Settings/SettingsManagement"));
const LaboratorioManagement = React.lazy(() => import("./pages/DashboardDeveloper/Laboratorio/LaboratorioManagement"));
const DesafiosManagement = React.lazy(() => import("./pages/DashboardDeveloper/Desafios/DesafiosManagement"));

// Rutas de DashboardAdmin
const DashboardAdmin = React.lazy(() => import("./pages/DashboardAdmin/DashboardAdmin"));
const AdminDashboard = React.lazy(() => import("./pages/DashboardAdmin/Dashboard/Dashboard"));
const EquipoManagement = React.lazy(() => import("./pages/DashboardAdmin/Equipo"));
const LaboratorioEmpresa = React.lazy(() => import("./pages/DashboardAdmin/Laboratorio"));
const SoporteManagement = React.lazy(() => import("./pages/DashboardAdmin/Soporte/SoporteManagement"));

// Rutas de DashboardProvider (corporaciones que suben cursos)
const DashboardProvider = React.lazy(() => import("./pages/DashboardProvider/DashboardProvider"));
const DashboardProveedor = React.lazy(() => import("./pages/DashboardProvider/Dashboard/DashboardProveedor"));
const MisCursosProveedor = React.lazy(() => import("./pages/DashboardProvider/Cursos/MisCursosProveedor"));
const EquipoProveedor = React.lazy(() => import("./pages/DashboardProvider/Equipo/EquipoProveedor"));

// Rutas de DashboardEmployee
const DashboardEmployeeLayout = React.lazy(() => import("./pages/DashboardEmployee/Layout/DashboardEmployeeLayout"));
const DashboardEmployee = React.lazy(() => import("./pages/DashboardEmployee/Dashboard/DashboardEmployee"));
const ExplorarCursos = React.lazy(() => import("./pages/DashboardEmployee/Cursos/ExplorarCursos"));
const Evaluaciones = React.lazy(() => import("./pages/DashboardEmployee/Evaluaciones/Evaluaciones"));
const Rendimiento = React.lazy(() => import("./pages/DashboardEmployee/Rendimiento/Rendimiento"));
const Desafios = React.lazy(() => import("./pages/DashboardEmployee/Desafios/Desafios"));

// Solo estas quieren el navbar de marketing (menú, "Solicitar acceso", etc.).
// Todo lo demás es standalone por defecto — antes era al revés (una lista de
// prefijos que SÍ ocultaban el navbar), y cualquier ruta nueva que no
// estuviera en esa lista se colaba con el navbar de la landing puesto encima
// sin sentido. Le pasó a las páginas de error: /forbidden, /session-expired,
// /error, y cualquier 404 (la ruta "*" no tiene un prefijo que listar).
const MARKETING_PAGES = ["/", "/privacidad", "/terminos", "/ui-kit"];

// Páginas con fondo oscuro de marca (el resto, landing incluida, usa el tema claro). Login lo es
// porque su mitad izquierda es oscura; su formulario se pone claro por su cuenta.
const DARK_PAGES = ["/ui-kit", "/login"];

// Rutas de la app autenticada: reciben `data-ui="app"`, que activa los tokens del rediseño (tokens.css, sección 7).
// La landing, las legales, el login y las páginas de estado quedan fuera y no cambian.
const APP_PREFIXES = ["/developer", "/admin", "/employee", "/provider", "/onboarding", "/company-onboarding", "/cargo-conflict", "/account-suspended", "/ui-kit/app"];
const isAppPath = (pathname) => APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

// «Equipo» solo es del jefe del proveedor: el menú ya lo oculta al profesor y el servidor lo rechaza; esto evita que
// llegue a una pantalla vacía escribiendo la URL.
const ProviderOwnerOnly = ({ children }) => {
  const { user } = useAuth();
  return isProviderOwner(user) ? children : <Navigate to="/provider/dashboard" replace />;
};

const LayoutManager = () => {
  const location = useLocation();
  const isStandalonePage = !MARKETING_PAGES.includes(location.pathname);

  // El tema se decide una sola vez, en <body>: claro en todo menos en las páginas oscuras.
  // Así los modales, paneles y avisos que se dibujan en portales a <body> heredan los mismos
  // tokens que el resto, sin parches por componente.
  useLayoutEffect(() => {
    const { body } = document;
    body.classList.toggle("theme-light", !DARK_PAGES.includes(location.pathname));
    if (isAppPath(location.pathname)) {
      body.dataset.ui = "app";
      body.dataset.theme = "light"; // el tema oscuro existe en tokens.css pero aún no se ofrece
    } else {
      delete body.dataset.ui;
      delete body.dataset.theme;
    }
    return () => {
      body.classList.remove("theme-light");
      delete body.dataset.ui;
      delete body.dataset.theme;
    };
  }, [location.pathname]);

  return (
    <>
      <ScrollToTop />
      {!isStandalonePage && <Navbar />}
      <div className={!isStandalonePage ? "main-layout" : ""}>
        <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Home />} />
          {import.meta.env.DEV && (
            <Route
              path="/ui-kit"
              element={
                <Suspense fallback={null}>
                  <UIKit />
                </Suspense>
              }
            />
          )}
          {import.meta.env.DEV && <Route path="/ui-kit/app" element={<UIKitApp />} />}
          <Route path="/privacidad" element={<Privacy />} />
          <Route path="/terminos" element={<Terms />} />
          <Route path="/login" element={<Login />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
          <Route path="/accept-invite/success" element={<AcceptInviteSuccess />} />
          <Route path="/forbidden" element={<Forbidden />} />
          <Route path="/session-expired" element={<SessionExpired />} />
          <Route path="/error" element={<ServerError />} />

          {/* Paso a paso post-invitación (confirmar nombre) — cualquier rol
              autenticado puede necesitarlo, por eso sin `allow`. */}
          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/company-onboarding" element={<CompanyOnboarding />} />
            <Route path="/cargo-conflict" element={<CargoConflict />} />
            <Route path="/account-suspended" element={<AccountSuspended />} />
          </Route>

          {/* Rutas de DashboardDeveloper Organizadas por Módulos */}
          <Route element={<ProtectedRoute allow={["Developer"]} />}>
          <Route path="/developer" element={<DashboardDeveloper />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="usuarios" element={<UsuariosManagement />} />
            <Route path="cursos" element={<CursosManagement />} />
            <Route path="desafios" element={<DesafiosManagement />} />
            <Route path="tickets" element={<TicketsManagement />} />
            <Route path="laboratorio" element={<LaboratorioManagement />} />
            <Route path="settings" element={<SettingsManagement />} />
          </Route>
          </Route>

          {/* Rutas de DashboardAdmin Organizadas por Módulos */}
          <Route element={<ProtectedRoute allow={["Admin"]} />}>
          <Route path="/admin" element={<DashboardAdmin />}>
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="empresas" element={<InfoEmpresa />} />
            <Route path="info-empresa" element={<InfoEmpresa />} />
            <Route path="empresa" element={<InfoEmpresa />} />
            <Route path="equipo" element={<EquipoManagement />} />
            <Route path="seguimiento" element={<EquipoManagement />} />
            <Route path="laboratorio" element={<LaboratorioEmpresa />} />
            <Route path="cursos" element={<CursosManagement companyAccess />} />
            <Route path="soporte" element={<SoporteManagement />} />
            <Route index element={<AdminDashboard />} />
          </Route>
          </Route>

          {/* Rutas de DashboardProvider: rol Provider, o quien tiene acceso de proveedor además de su rol principal. */}
          <Route element={<ProtectedRoute allow={["Provider"]} allowProviderAccess />}>
          <Route path="/provider" element={<DashboardProvider />}>
            <Route path="dashboard" element={<DashboardProveedor />} />
            <Route path="cursos" element={<MisCursosProveedor />} />
            <Route path="equipo" element={<ProviderOwnerOnly><EquipoProveedor /></ProviderOwnerOnly>} />
            <Route index element={<DashboardProveedor />} />
          </Route>
          </Route>

          {/* Rutas de DashboardEmployee — quien se capacita: empleados y administradores cuya empresa lo activó. Mismo criterio que el menú. */}
          <Route element={<ProtectedRoute allow={["Usuario", "Admin"]} canEnter={canEnterEmployeePanel} />}>
          <Route path="/employee" element={<DashboardEmployeeLayout />}>
            <Route path="dashboard" element={<DashboardEmployee />} />
            <Route path="cursos" element={<ExplorarCursos />} />
            {/* Mis cursos y Explorar cursos ahora son una sola página; el enlace viejo sigue funcionando. */}
            <Route path="explorar" element={<Navigate to="/employee/cursos" replace />} />
            <Route path="desafios" element={<Desafios />} />
            <Route path="desafios/:challengeId" element={<Desafios />} />
            <Route path="evaluaciones" element={<Evaluaciones />} />
            <Route path="rendimiento" element={<Rendimiento />} />
            <Route index element={<DashboardEmployee />} />
          </Route>
          </Route>

          {/* Catch-all: tiene que ser la última ruta. */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </div>
    </>
  );
};

function App() {
  return (
    <ToastProvider>
      <Router>
        <AuthProvider>
          <LayoutManager />
        </AuthProvider>
      </Router>
    </ToastProvider>
  );
}

export default App;
