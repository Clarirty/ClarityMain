import React, { useState } from "react";
import { SectionHeader } from "@/components/layout";
import { Alert } from "@/components/feedback";
import { FilterBar } from "@/components/form";
import { StatCard, Button } from "@/components/ui";
import ContentNeedsPanel from "../ContentNeedsPanel";
import { Plus, Info } from "lucide-react";
import { COURSE_STATUS, REVIEW_STATUS } from "../../constants/courseConfig";
import "./CourseCatalogToolbar.css";

/**
 * Parte superior del catálogo de cursos: encabezado, estadísticas (Developer), aviso de
 * cursos pendientes de revisión y barra de filtros. Fuera del panel de proveedor muestra
 * además lo de la gestión por empresa: necesidades de contenido, avisos y el permiso de crear.
 */
const VISIBILITY_OPTIONS = [
  { value: "draft", label: "Borrador" },
  { value: "public", label: "Público" },
  { value: "global", label: "Global" },
];

const CourseCatalogToolbar = ({ reviewMode, stats, filters, onCreate, extraActions = null, context = null, contentNeeds = [], taxonomy = [] }) => {
  const {
    searchQuery, setSearchQuery,
    categoryFilter, setCategoryFilter,
    statusFilter, setStatusFilter,
    reviewFilter, setReviewFilter,
    ownerFilter, setOwnerFilter,
    visibilityFilter, setVisibilityFilter,
    sortBy, setSortBy,
    categoryOptions,
    ownerOptions,
  } = filters;

  const isCompanyAdmin = context?.role === "Admin";
  // En gestión por empresa se crea si existen competencias en el catálogo y queda cupo. Sin cupo el botón sigue
  // activo: al pulsarlo se explica por qué no se puede (un aviso que se cierra), en vez de dejarlo fijo en pantalla.
  const canOpenCreate = reviewMode || (Boolean(context) && taxonomy.length > 0);
  const quotaFull = !reviewMode && Boolean(context) && !context.can_create;
  const [quotaNotice, setQuotaNotice] = useState(0);
  const create = () => (quotaFull ? setQuotaNotice(value => value + 1) : onCreate());

  return (
    <>
      <SectionHeader
        badge={reviewMode ? "Proveedor" : "Gestión Académica"}
        title={reviewMode ? "Mis cursos" : "Contenido Educativo"}
        subtitle={
          reviewMode
            ? "Crea tus cursos y envíalos a revisión. Clarity los aprueba antes de que lleguen a las empresas."
            : isCompanyAdmin
              ? "Crea contenido para tu empresa y consulta los cursos disponibles para tu organización."
              : "Administra el catálogo maestro de cursos, su audiencia y la capacidad de creación de las empresas."
        }
        actions={<div className="course-catalog__actions">
          {extraActions}
          <Button variant="primary" onClick={create} disabled={!canOpenCreate} iconLeft={<Plus size={18} />}>
            Crear
          </Button>
        </div>}
      />

      {quotaNotice > 0 && quotaFull && (
        <Alert key={quotaNotice} variant="warning" dismissible icon={<Info size={18} />} title={context.quota?.limit === 0 ? "Tu empresa aún no tiene cupo de cursos" : "Alcanzaste el límite de cursos"}>
          Pide más cupo con un ticket a Clarity. Puedes seguir editando tus cursos.
        </Alert>
      )}
      {!reviewMode && isCompanyAdmin && context.quota?.limit > 0 && !quotaFull && context.quota.limit - context.quota.used <= Math.max(3, Math.ceil(context.quota.limit * 0.3)) && (
        <Alert variant="warning" title={`Cursos propios usados: ${context.quota.used} / ${context.quota.limit}`}>
          Quedan {context.quota.limit - context.quota.used}. Los borradores también cuentan.
        </Alert>
      )}
      {!reviewMode && context?.role === "Developer" && <ContentNeedsPanel needs={contentNeeds} />}
      {!reviewMode && context?.legacy_drafts > 0 && (
        <Alert variant="info" icon={<Info size={18} />}>
          Hay {context.legacy_drafts} borrador(es) antiguo(s) sin autor registrado. El equipo debe vincular a sus creadores antes de recuperarlos en sus cuentas.
        </Alert>
      )}
      {!reviewMode && context && taxonomy.length === 0 && (
        <Alert variant="info" icon={<Info size={18} />}>
          Aún no hay competencias configuradas. Clarity debe prepararlas antes de crear nuevos cursos.
        </Alert>
      )}

      {/* Estadísticas del catálogo (Developer). El proveedor las ve en su Dashboard, no se repiten acá. */}
      {!reviewMode && (
        <div className="cursos-stats-grid">
          <StatCard label="Cursos totales"  value={stats.total} />
          <StatCard label="Publicados"      value={stats.published} />
          <StatCard label="En borrador"     value={stats.drafts} />
          <StatCard label="Bloques creados" value={stats.totalBlocks} />
        </div>
      )}

      {/* Aviso de cursos de proveedores pendientes de revisión (Developer) */}
      {!reviewMode && stats.pendingReview > 0 && (
        <Alert variant="info" title={`${stats.pendingReview} ${stats.pendingReview === 1 ? "curso espera" : "cursos esperan"} tu revisión`}>
          Son cursos enviados por proveedores.{" "}
          <button type="button" className="catalog-link-button" onClick={() => setReviewFilter("in_review")}>
            Ver solo los pendientes
          </button>
        </Alert>
      )}

      {/* Barra de Filtros Global */}
      <FilterBar
        search={{
          placeholder: reviewMode ? "Buscar por título, descripción o competencia..." : "Buscar por título, productor o competencia...",
          value: searchQuery,
          onChange: setSearchQuery
        }}
        selects={[
          {
            placeholder: "Todas las categorías",
            options: categoryOptions,
            value: categoryFilter,
            onChange: setCategoryFilter
          },
          {
            placeholder: "Todos los estados",
            options: reviewMode ? REVIEW_STATUS : COURSE_STATUS,
            value: statusFilter,
            onChange: setStatusFilter
          },
          ...(reviewMode
            ? []
            : [
                { placeholder: "Todos los productores", options: ownerOptions, value: ownerFilter, onChange: setOwnerFilter },
                { placeholder: "Toda revisión", options: REVIEW_STATUS, value: reviewFilter, onChange: setReviewFilter },
                { placeholder: "Toda la visibilidad", options: VISIBILITY_OPTIONS, value: visibilityFilter, onChange: setVisibilityFilter },
              ]),
        ]}
        sort={{
          value: sortBy,
          onChange: setSortBy,
          options: [
            { label: "Más recientes", value: "newest" },
            { label: "Más antiguos", value: "oldest" }
          ]
        }}
      />
    </>
  );
};

export default CourseCatalogToolbar;
