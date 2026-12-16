import React, { useCallback, useEffect, useState } from "react";
import { SectionHeader } from "@/components/layout";
import { Tabs } from "@/components/ui";
import { Spinner, useToast } from "@/components/feedback";
import EmpresasTable from "./components/EmpresasTable/EmpresasTable";
import UsuariosTable from "./components/UsuariosTable/UsuariosTable";
import AdministradoresPanel from "./components/AdministradoresPanel/AdministradoresPanel";
import ProveedoresTable from "./components/ProveedoresTable/ProveedoresTable";
import { listCompanies, listUsers, listAdmins, listAdminInvitations, listProviders } from "./services/adminService";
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

  const loadCompanies = useCallback(() => {
    listCompanies()
      .then(setCompanies)
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar las empresas.");
        setCompanies([]);
      });
  }, [toast]);

  const loadUsers = useCallback(() => {
    listUsers()
      .then(setUsers)
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar los usuarios.");
        setUsers([]);
      });
  }, [toast]);

  const loadAdmins = useCallback(() => {
    Promise.all([listAdmins(), listAdminInvitations()])
      .then(([a, i]) => {
        setAdmins(a);
        setAdminInvitations(i);
      })
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar el equipo administrador.");
        setAdmins([]);
        setAdminInvitations([]);
      });
  }, [toast]);

  const loadProviders = useCallback(() => {
    listProviders()
      .then(setProviders)
      .catch((err) => {
        toast.error(err.message || "No pudimos cargar los proveedores.");
        setProviders([]);
      });
  }, [toast]);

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

  const companyOptions = (companies ?? []).map(({ id, name }) => ({ id, name }));
  const isLoadingActiveTab =
    (activeTab === "empresas" && companies === null) ||
    (activeTab === "usuarios" && (users === null || companies === null)) ||
    (activeTab === "administradores" && (admins === null || adminInvitations === null)) ||
    (activeTab === "proveedores" && providers === null);

  return (
    <div className="usuarios-management fade-in">
      <SectionHeader
        badge="Identidad y acceso"
        title="Usuarios"
        subtitle="Empresas, usuarios, equipo administrador y proveedores de cursos — todo gestionado a través de WorkOS."
      />

      <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />

      <div className="usuarios-management__content">
        {isLoadingActiveTab ? (
          <div className="usuarios-management__loading">
            <Spinner size="lg" />
          </div>
        ) : (
          <>
            {activeTab === "empresas" && <EmpresasTable companies={companies} onRefresh={loadCompanies} />}
            {activeTab === "usuarios" && <UsuariosTable users={users} companies={companyOptions} onRefresh={loadUsers} />}
            {activeTab === "administradores" && (
              <AdministradoresPanel admins={admins} invitations={adminInvitations} onRefresh={loadAdmins} />
            )}
            {activeTab === "proveedores" && <ProveedoresTable providers={providers} onRefresh={loadProviders} />}
          </>
        )}
      </div>
    </div>
  );
};

export default UsuariosManagement;
