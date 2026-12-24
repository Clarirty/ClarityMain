import React, { useMemo, useState } from "react";
import { Search, Users as UsersIcon } from "lucide-react";
import { Avatar, Badge, Card, DataTable, DataToolbar, EmptyState, Pagination } from "@/components/ui";
import { Input, Select } from "@/components/form";
import InviteUserDialog from "../InviteUserDialog/InviteUserDialog";
import StatusPills from "../StatusPills/StatusPills";
import UserDetailPanel from "../UserDetailPanel/UserDetailPanel";
import { usePagedList } from "../../hooks/usePagedList";
import { ACCESS_STATUS_LABEL, ACCESS_STATUS_VARIANT, displayName } from "@/features/people/status";

/**
 * Tabla de usuarios (globales en WorkOS, no por empresa). Reemplaza a la
 * vieja UserTable (CRUD directo con contraseña): acá "invitar" manda un
 * correo y el detalle muestra las empresas a las que pertenece.
 */
const UsuariosTable = ({ users, companies, onRefresh, onDeleted }) => {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return users.filter((user) => {
      const matchesQuery =
        !normalized || displayName(user).toLowerCase().includes(normalized) || user.email.toLowerCase().includes(normalized);
      const matchesStatus = !statusFilter || user.status === statusFilter;
      const matchesCompany = !companyFilter || user.companyIds.includes(companyFilter);
      return matchesQuery && matchesStatus && matchesCompany;
    });
  }, [users, query, statusFilter, companyFilter]);

  const { page, setPage, pageCount, pageItems, totalItems, pageSize } = usePagedList(filtered);
  const companyNames = new Map(companies.map((company) => [company.id, company.name]));
  // La primera empresa por nombre; si hay más, se cuentan. Sin nombre conocido queda solo el conteo.
  const companyLabel = (user) => {
    const names = (user.companyIds ?? []).map((id) => companyNames.get(id)).filter(Boolean);
    if (names.length === 0) return user.companyCount || "—";
    return user.companyCount > 1 ? `${names[0]} +${user.companyCount - 1}` : names[0];
  };

  return (
    <div className="data-tab">
      <DataToolbar>
        <Input size="sm" iconLeft={<Search size={16} aria-hidden="true" />} placeholder="Buscar por nombre o correo" value={query} onChange={(e) => setQuery(e.target.value)} fullWidth />
        <Select
          placeholder="Todas las empresas"
          value={companyFilter}
          onChange={setCompanyFilter}
          options={companies.map((c) => ({ value: c.id, label: c.name }))}
        />
        <StatusPills label="Estado del usuario" value={statusFilter} onChange={setStatusFilter} />
        <InviteUserDialog companies={companies} onInvited={onRefresh} />
      </DataToolbar>

      <Card padding="none">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<UsersIcon size={32} />}
            title={users.length === 0 ? "No hay usuarios" : "Sin resultados"}
            description={users.length === 0 ? "Cuando invites a alguien, aparecerá aquí." : "Intenta con otro nombre, correo o filtro."}
          />
        ) : (
          <>
            <DataTable clickable>
                <thead>
                  <tr>
                    <th>Persona</th>
                    <th>Empresa</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((user) => (
                    <tr key={user.id} tabIndex={0} onClick={() => setSelectedUser(user)} onKeyDown={(e) => e.key === "Enter" && setSelectedUser(user)}>
                      <td>
                        <div className="data-table__name-cell">
                          <Avatar name={displayName(user)} size="sm" />
                          <div>
                            <div className="col-name">{displayName(user)}</div>
                            <div className="col-sub">{user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>{companyLabel(user)}</td>
                      <td>
                        <Badge variant={ACCESS_STATUS_VARIANT[user.status]}>{ACCESS_STATUS_LABEL[user.status]}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
            </DataTable>
            <Pagination page={page} pageCount={pageCount} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>

      {selectedUser && (
        <UserDetailPanel userId={selectedUser.id} initialUser={selectedUser} companies={companies} onClose={() => setSelectedUser(null)} onChanged={onRefresh} onDeleted={onDeleted} />
      )}
    </div>
  );
};

export default UsuariosTable;
