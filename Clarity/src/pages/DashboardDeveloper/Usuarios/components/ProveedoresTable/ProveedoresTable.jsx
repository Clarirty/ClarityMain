import React, { useMemo, useState } from "react";
import { Ban, GraduationCap, Mail, RotateCcw, Search } from "lucide-react";
import { ActionMenu, Badge, Card, DataTable, DataToolbar, EmptyState, Pagination } from "@/components/ui";
import { ConfirmActionModal, useToast } from "@/components/feedback";
import { Input } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";
import { useAuth } from "@/auth/useAuth";
import { canRunTeamActions } from "@/auth/clarityRole";
import CreateCompanyDialog from "@/features/people/CreateCompanyDialog";
import { usePagedList } from "../../hooks/usePagedList";
import { COMPANY_STATUS_LABEL, COMPANY_STATUS_VARIANT } from "@/features/people/status";
import { createProvider, resendProviderInvitation, setProviderStatus } from "../../services/adminService";

const PROVIDER_COPY = {
  action: "Crear proveedor",
  nameLabel: "Nombre de la corporación",
  namePlaceholder: "Corporación Educativa XYZ",
  adminNameLabel: "Nombre del jefe de la corporación",
  adminNamePlaceholder: "María Pérez",
  emailLabel: "Correo del jefe de la corporación",
  emailPlaceholder: "jefe@corporacion.com",
  description:
    "Se enviará una invitación a este correo. Quien la acepte será el jefe de la corporación y podrá subir cursos e invitar a sus profesores.",
  inviteFailed:
    "El proveedor se creó, pero no pudimos enviar la invitación. Usa «Reenviar invitación» desde el menú de acciones.",
  accessGranted:
    "El proveedor se creó. Ese correo ya tenía cuenta, así que se le habilitó el acceso directo: verá «Panel de proveedor» en su menú al volver a entrar.",
};

/**
 * Tabla de proveedores de cursos (corporaciones habilitadas por Clarity para
 * subir cursos). Misma estructura y estilos que EmpresasTable; crear uno
 * reutiliza CreateCompanyDialog con otros textos.
 */
const ProveedoresTable = ({ providers, onRefresh }) => {
  const { user: sessionUser } = useAuth();
  const canRunActions = canRunTeamActions(sessionUser);
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [confirmProvider, setConfirmProvider] = useState(null);
  const { run, isBusy } = useInFlight();
  const isSubmitting = isBusy("status");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return providers.filter(
      (provider) =>
        !normalized ||
        provider.name.toLowerCase().includes(normalized) ||
        provider.ownerEmail?.toLowerCase().includes(normalized)
    );
  }, [providers, query]);

  const { page, setPage, pageCount, pageItems, totalItems, pageSize } = usePagedList(filtered);

  const toggleStatus = () => run(changeStatus, "status");

  const changeStatus = async () => {
    try {
      await setProviderStatus(confirmProvider.id, confirmProvider.status === "active" ? "inactive" : "active");
      setConfirmProvider(null);
      onRefresh();
    } catch (err) {
      toast.error(err.message || "No pudimos cambiar el estado.");
    }
  };

  const resend = (provider) => run(() => sendInvitation(provider), `resend-${provider.id}`);

  const sendInvitation = async (provider) => {
    try {
      const result = await resendProviderInvitation(provider.id);
      toast.success(
        result?.accessGranted
          ? `${provider.ownerEmail} ya tenía cuenta: se le habilitó el acceso directo al panel de proveedor.`
          : `Invitación reenviada a ${provider.ownerEmail}.`
      );
    } catch (err) {
      toast.error(err.message || "No pudimos reenviar la invitación.");
    }
  };

  const actionsFor = (provider) => [
    { label: "Reenviar invitación / dar acceso", icon: <Mail size={15} />, onClick: () => resend(provider) },
    ...(!canRunActions
      ? []
      : [provider.status === "active"
        ? { label: "Suspender", icon: <Ban size={15} />, danger: true, onClick: () => setConfirmProvider(provider) }
        : { label: "Reactivar", icon: <RotateCcw size={15} />, onClick: () => setConfirmProvider(provider) }]),
  ];

  const isSuspending = confirmProvider?.status === "active";

  return (
    <div className="data-tab">
      <DataToolbar>
        <Input
          size="sm"
          iconLeft={<Search size={16} aria-hidden="true" />}
          placeholder="Buscar proveedor"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          fullWidth
        />
        <CreateCompanyDialog create={createProvider} copy={PROVIDER_COPY} onCreated={onRefresh} />
      </DataToolbar>

      <Card padding="none">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<GraduationCap size={32} />}
            title={providers.length === 0 ? "No hay proveedores" : "Sin resultados"}
            description={
              providers.length === 0
                ? "Cuando habilites una corporación para subir cursos, aparecerá aquí."
                : "Intenta con otro nombre o correo."
            }
          />
        ) : (
          <>
            <DataTable>
                <thead>
                  <tr>
                    <th>Proveedor</th>
                    <th>Jefe</th>
                    <th className="col-num">Equipo</th>
                    <th className="col-num">Cursos</th>
                    <th>Estado</th>
                    <th className="col-actions">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((provider) => (
                    <tr key={provider.id}>
                      <td className="col-name">{provider.name}</td>
                      <td className="col-muted">{provider.ownerEmail ?? "—"}</td>
                      <td className="col-num">{provider.memberCount ?? "—"}</td>
                      <td className="col-num">{provider.courseCount}</td>
                      <td>
                        <Badge variant={COMPANY_STATUS_VARIANT[provider.status]}>{COMPANY_STATUS_LABEL[provider.status]}</Badge>
                      </td>
                      <td className="col-actions">
                        <ActionMenu items={actionsFor(provider)} ariaLabel={`Acciones de ${provider.name}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
            </DataTable>
            <Pagination page={page} pageCount={pageCount} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>

      {confirmProvider && (
        <ConfirmActionModal
          isOpen
          onClose={() => setConfirmProvider(null)}
          onConfirm={toggleStatus}
          isSubmitting={isSubmitting}
          title={isSuspending ? "Suspender proveedor" : "Reactivar proveedor"}
          level={1}
          consequences={isSuspending
            ? ["Nadie de esta corporación podrá entrar ni subir cursos hasta que la reactives.", "Sus cursos no se borran."]
            : ["La corporación podrá volver a entrar y subir cursos."]}
          confirmLabel={isSuspending ? "Suspender" : "Reactivar"}
          tone={isSuspending ? "danger" : "default"}
        />
      )}
    </div>
  );
};

export default ProveedoresTable;
