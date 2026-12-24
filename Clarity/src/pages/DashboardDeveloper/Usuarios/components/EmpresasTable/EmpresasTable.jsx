import React, { useMemo, useState } from "react";
import { Building2, Search } from "lucide-react";
import { Badge, Card, DataTable, DataToolbar, EmptyState, Pagination } from "@/components/ui";
import { Input } from "@/components/form";
import CreateCompanyDialog from "@/features/people/CreateCompanyDialog";
import { createCompany } from "../../services/adminService";
import CompanyDetailPanel from "../CompanyDetailPanel/CompanyDetailPanel";
import { usePagedList } from "../../hooks/usePagedList";
import { COMPANY_STATUS_LABEL, COMPANY_STATUS_VARIANT } from "@/features/people/status";

const STATUS_PILLS = [
  { value: "", label: "Todas" },
  { value: "active", label: "Activas" },
  { value: "inactive", label: "Inactivas" },
];

/**
 * Tabla de empresas (= Organizations de WorkOS). Reemplaza a la vieja
 * CompanyTable (CRUD directo sobre `public.companies`): acá crear una
 * empresa crea una Organization + manda invitación a su administrador, y el
 * detalle se ve en un panel deslizante con miembros e invitaciones.
 */
const EmpresasTable = ({ companies, onRefresh }) => {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedCompany, setSelectedCompany] = useState(null);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return companies.filter((company) => {
      const matchesQuery =
        !normalized ||
        company.name.toLowerCase().includes(normalized) ||
        company.adminEmail?.toLowerCase().includes(normalized);
      const matchesStatus = !statusFilter || company.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [companies, query, statusFilter]);

  const { page, setPage, pageCount, pageItems, totalItems, pageSize } = usePagedList(filtered);

  return (
    <div className="data-tab">
      <DataToolbar>
        <Input
          size="sm"
          iconLeft={<Search size={16} aria-hidden="true" />}
          placeholder="Buscar empresa o correo"
          aria-label="Buscar empresa o correo"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          fullWidth
        />
        <div className="filter-bar__pills" role="group" aria-label="Estado de la empresa">
          {STATUS_PILLS.map((pill) => (
            <button key={pill.value || "all"} type="button" className={`filter-pill ${statusFilter === pill.value ? "active" : ""}`} aria-pressed={statusFilter === pill.value} onClick={() => setStatusFilter(pill.value)}>
              {pill.label}
            </button>
          ))}
        </div>
        <CreateCompanyDialog create={createCompany} onCreated={onRefresh} />
      </DataToolbar>

      <Card padding="none">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Building2 size={32} />}
            title={companies.length === 0 ? "No hay empresas" : "Sin resultados"}
            description={
              companies.length === 0
                ? "Cuando crees una empresa, aparecerá aquí."
                : "Intenta con otro nombre, correo o filtro."
            }
          />
        ) : (
          <>
            <DataTable clickable>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Estado</th>
                    <th className="col-num">Personas</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((company) => (
                    <tr
                      key={company.id}
                      tabIndex={0}
                      onClick={() => setSelectedCompany(company)}
                      onKeyDown={(e) => e.key === "Enter" && setSelectedCompany(company)}
                    >
                      <td>
                        <div className="col-name">{company.name}</div>
                        <div className="col-sub">{company.adminEmail ?? "Sin administrador"}</div>
                      </td>
                      <td>
                        <Badge variant={COMPANY_STATUS_VARIANT[company.status]}>
                          {COMPANY_STATUS_LABEL[company.status]}
                        </Badge>
                      </td>
                      <td className="col-num">{Number(company.memberCount ?? 0).toLocaleString("es-CO")}</td>
                    </tr>
                  ))}
                </tbody>
            </DataTable>
            <Pagination page={page} pageCount={pageCount} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>

      {selectedCompany && (
        <CompanyDetailPanel
          organizationId={selectedCompany.id}
          initialCompany={selectedCompany}
          onClose={() => setSelectedCompany(null)}
          onChanged={onRefresh}
        />
      )}
    </div>
  );
};

export default EmpresasTable;
