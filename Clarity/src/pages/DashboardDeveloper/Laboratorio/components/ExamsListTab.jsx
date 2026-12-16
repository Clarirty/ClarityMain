import React from "react";
import { Button, Card } from "@/components/ui";
import { FilterBar } from "@/components/form";
import { FlaskConical } from "lucide-react";
import { ExamPreviewCard } from "@/features/laboratory/components/ExamPreviewCard";

export const ExamsListTab = ({
  existingExams = [],
  filteredExams = [],
  searchQuery = "",
  setSearchQuery,
  companyFilter = "",
  setCompanyFilter,
  onOpenExamForEdit,
  onSwitchToCreator
}) => {
  const companyOptions = Array.from(
    new Set(
      existingExams
        .map(e => e.user?.companies?.name || e.user?.company?.name)
        .filter(Boolean)
    )
  );

  return (
    <div className="lab-exams-list-view fade-in">
      {/* Barra de Filtro Minimalista */}
      {existingExams.length > 0 && (
        <div className="lab-filter-bar-wrapper mb-4">
          <FilterBar
            search={{
              placeholder: "Buscar por cargo, usuario o email...",
              value: searchQuery,
              onChange: setSearchQuery
            }}
            selects={[
              {
                placeholder: "Todas las Empresas",
                options: companyOptions,
                value: companyFilter,
                onChange: setCompanyFilter
              }
            ]}
          />
        </div>
      )}

      {filteredExams.length === 0 ? (
        <Card className="lab-empty-card">
          <div className="empty-content">
            <FlaskConical size={44} className="empty-icon" />
            <h3>No se encontraron exámenes</h3>
            <p>
              {existingExams.length === 0
                ? "Aún no se han creado exámenes diagnósticos."
                : "No hay resultados que coincidan con la búsqueda o filtro."}
            </p>
            <Button variant="primary" size="md" onClick={onSwitchToCreator}>
              Crear
            </Button>
          </div>
        </Card>
      ) : (
        <div className="exams-grid">
          {filteredExams.map((exam) => <ExamPreviewCard key={exam.id} exam={exam} onOpen={onOpenExamForEdit} />)}
        </div>
      )}
    </div>
  );
};
