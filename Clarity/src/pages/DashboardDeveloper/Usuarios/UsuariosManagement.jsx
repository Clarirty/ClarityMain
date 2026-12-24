import React, { useCallback, useEffect, useState } from "react";
import { SectionHeader } from "@/components/layout";
import { Tabs } from "@/components/ui";
import { LoadError, RowsSkeleton, useToast } from "@/components/feedback";
import CreateCompanyDialog from "@/features/people/CreateCompanyDialog";
import EmpresasTable from "./components/EmpresasTable/EmpresasTable";
import UsuariosTable from "./components/UsuariosTable/UsuariosTable";
import AdministradoresPanel from "./components/AdministradoresPanel/AdministradoresPanel";
import ProveedoresTable from "./components/ProveedoresTable/ProveedoresTable";
import { createCompany, listCompanies, listUsers, listAdmins, listAdminInvitations, listProviders } from "./services/adminService";
import "./UsuariosManagement.css";

const TABS = [
  { id: "empresas", label: "Empresas" },
  { id: "usuarios", label: "Usuarios" },
  { id: "administradores", label: "Administradores" },
  { id: "proveedores", label: "Proveedores" },
];

/**
 * UsuariosManagement — módulo de administración de identidad (Fase 4 de la
 * migración desde ClarityAuth). Reemplaza al CRUD directo anterior sobre
 * `public.users`/`public.companies`: acá todo pasa por WorkOS a través de
 * los endpoints de `/api/admin/*` (Fase 3).
 *
 * Tres pestañas — Empresas/Usuarios/Administradores — en vez de las dos
 * originales de ClarityAuth (que además separaba "Invitaciones" en su
 * propia página): acá las invitaciones se ven anidadas en el detalle de
 * cada empresa y en la pestaña de Administradores, más simple sin perder
 * nada, y evita inventar una cuarta pantalla que ClarityAuth tampoco tenía
 * como tal.
 */
const UsuariosManagement = () => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("empresas");

  const [companies, setCompanies] = useState(null);
  const [users, setUsers] = useState(null);
  const [admins, setAdmins] = useState(null);
  const [adminInvitations, setAdminInvitations] = useState(null);
  const [providers, setProviders] = useState(null);
  // Un fallo de carga NO es «no hay datos»: se guarda el motivo y se muestra con «Reintentar»; la lista queda sin cargar.
  const [loadErrors, setLoadErrors] = useState({});
  const setLoadError = useCallback((key, message) => setLoadErrors((current) => ({ ...current, [key]: message })), []);

  const loadCompanies = useCallback(() => {
    listCompanies()
      .then((data) => { setCompanies(data); setLoadError("empresas", null); })
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar las empresas.");
        setLoadError("empresas", err.message || "No pudimos cargar las empresas.");
      });
  }, [toast, setLoadError]);

  const loadUsers = useCallback(() => {
    listUsers()
      .then((data) => { setUsers(data); setLoadError("usuarios", null); })
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar los usuarios.");
        setLoadError("usuarios", err.message || "No pudimos cargar los usuarios.");
      });
  }, [toast, setLoadError]);

  const loadAdmins = useCallback(() => {
    Promise.all([listAdmins(), listAdminInvitations()])
      .then(([a, i]) => {
        setAdmins(a);
        setAdminInvitations(i);
        setLoadError("administradores", null);
      })
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar el equipo administrador.");
        setLoadError("administradores", err.message || "No pudimos cargar el equipo administrador.");
      });
  }, [toast, setLoadError]);

  const loadProviders = useCallback(() => {
    listProviders()
      .then((data) => { setProviders(data); setLoadError("proveedores", null); })
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar los proveedores.");
        setLoadError("proveedores", err.message || "No pudimos cargar los proveedores.");
      });
  }, [toast, setLoadError]);

  // Las listas se cargan una sola vez al entrar al módulo — cambiar de
  // pestaña no repite la llamada. `listCompanies()`/`listUsers()` comparten
  // trabajo del lado del backend (membresías deduplicadas por request), así
  // que no hay costo extra en pedirlas ambas de entrada.
  useEffect(() => {
    loadCompanies();
    loadUsers();
    loadAdmins();
    loadProviders();
  }, [loadCompanies, loadUsers, loadAdmins, loadProviders]);

  // Un cambio en una pestaña mueve las demás (borrar una empresa cambia a sus personas y al revés): se recargan todas.
  const reloadAll = useCallback(() => {
    loadCompanies();
    loadUsers();
    loadAdmins();
    loadProviders();
  }, [loadCompanies, loadUsers, loadAdmins, loadProviders]);

  // Lo borrado sale de la lista al momento, sin esperar a que WorkOS responda la recarga.
  const dropCompany = useCallback((id) => setCompanies((list) => list?.filter((company) => company.id !== id) ?? list), []);
  const dropUser = useCallback((id) => setUsers((list) => list?.filter((user) => user.id !== id) ?? list), []);

  const counts = { empresas: companies, usuarios: users, administradores: admins, proveedores: providers };
  const tabs = TABS.map((tab) => ({ ...tab, count: counts[tab.id]?.length ?? undefined }));
  const companyOptions = (companies ?? []).map(({ id, name }) => ({ id, name }));
  const isMissingActiveTab =
    (activeTab === "empresas" && companies === null) ||
    (activeTab === "usuarios" && (users === null || companies === null)) ||
    (activeTab === "administradores" && (admins === null || adminInvitations === null)) ||
    (activeTab === "proveedores" && providers === null);
  const activeTabError = loadErrors[activeTab] || (activeTab === "usuarios" ? loadErrors.empresas : null);
  const isLoadingActiveTab = isMissingActiveTab && !activeTabError;
  const retryActiveTab = () => {
    setLoadErrors((current) => ({ ...current, [activeTab]: null, ...(activeTab === "usuarios" ? { empresas: null } : {}) }));
    ({ empresas: [loadCompanies], usuarios: [loadUsers, loadCompanies], administradores: [loadAdmins], proveedores: [loadProviders] })[activeTab].forEach((load) => load());
  };

  return (
    <div className="usuarios-management fade-in">
      <SectionHeader
        title="Usuarios"
        subtitle="Empresas, personas y proveedores"
        actions={activeTab === "empresas" ? <CreateCompanyDialog create={createCompany} onCreated={reloadAll} /> : null}
      />

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      <div className="usuarios-management__content">
        {isLoadingActiveTab ? (
          <RowsSkeleton label="Cargando la lista…" />
        ) : isMissingActiveTab ? (
          <LoadError title="No pudimos cargar esta lista" description={activeTabError} onRetry={retryActiveTab} />
        ) : (
          <>
            {activeTab === "empresas" && <EmpresasTable companies={companies} onRefresh={reloadAll} onDeleted={dropCompany} />}
            {activeTab === "usuarios" && <UsuariosTable users={users} companies={companyOptions} onRefresh={reloadAll} onDeleted={dropUser} />}
            {activeTab === "administradores" && (
              <AdministradoresPanel admins={admins} invitations={adminInvitations} onRefresh={reloadAll} />
            )}
            {activeTab === "proveedores" && <ProveedoresTable providers={providers} onRefresh={reloadAll} />}
          </>
        )}
      </div>
    </div>
  );
};

export default UsuariosManagement;
