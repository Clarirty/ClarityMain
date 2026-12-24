import React, { useState } from "react";
import { SectionHeader } from "@/components/layout";
import { Alert } from "@/components/feedback";
import { Input, Select } from "@/components/form";
import { StatCard, Button } from "@/components/ui";
import { Plus, Info, Clock, Search } from "lucide-react";
import { REVIEW_STATUS } from "../../constants/courseConfig";
import "./CourseCatalogToolbar.css";

/**
 * Parte superior del catálogo de cursos: encabezado, aviso de cursos que esperan revisión (Developer),
 * estadísticas y la barra de búsqueda con los estados en píldoras. Fuera del panel de proveedor muestra
 * además los avisos de la gestión por empresa (cupo, borradores antiguos, competencias por configurar).
 * "Competencias sin curso" va al final del catálogo (ContentNeedsPanel, en CursosManagement).
 */

// Cada píldora fija un solo filtro y limpia los demás de estado: un único "estado" visible a la vez.
const MANAGE_PILLS = [
  { value: "", label: "Todos" },
  { value: "status:draft", label: "Borrador" },
  { value: "review:in_review", label: "En revisión", developerOnly: true },
  { value: "status:published", label: "Publicado" },
  { value: "visibility:public", label: "Público" },
  { value: "visibility:global", label: "Global" },
  { value: "review:rejected", label: "Rechazado", developerOnly: true },
  { value: "status:archived", label: "Anterior" },
];
const REVIEW_PILLS = [{ value: "", label: "Todos" }, ...REVIEW_STATUS.map(({ value, label }) => ({ value: `status:${value}`, label }))];

const CourseCatalogToolbar = ({ reviewMode, stats, filters, onCreate, extraActions = null, context = null, taxonomy = [] }) => {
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
  const isDeveloper = context?.role === "Developer";
  // En gestión por empresa se crea si existen competencias en el catálogo y queda cupo. Sin cupo el botón sigue
  // activo: al pulsarlo se explica por qué no se puede (un aviso que se cierra), en vez de dejarlo fijo en pantalla.
  const canOpenCreate = reviewMode || (Boolean(context) && taxonomy.length > 0);
  const quotaFull = !reviewMode && Boolean(context) && !context.can_create;
  const [quotaNotice, setQuotaNotice] = useState(0);
  const create = () => (quotaFull ? setQuotaNotice(value => value + 1) : onCreate());

  const pills = reviewMode ? REVIEW_PILLS : MANAGE_PILLS.filter((pill) => !pill.developerOnly || isDeveloper);
  const activePill = statusFilter ? `status:${statusFilter}` : reviewFilter ? `review:${reviewFilter}` : visibilityFilter ? `visibility:${visibilityFilter}` : "";
  const choosePill = (value) => {
    const [kind, key = ""] = value.split(":");
    setStatusFilter(kind === "status" ? key : "");
    setReviewFilter(kind === "review" ? key : "");
    setVisibilityFilter(kind === "visibility" ? key : "");
  };

  return (
    <>
      <SectionHeader
        title={reviewMode ? "Mis cursos" : "Contenido Educativo"}
        subtitle={
          reviewMode
            ? "Crea tus cursos y envíalos a revisión. Clarity los aprueba antes de que lleguen a las empresas."
            : isCompanyAdmin
              ? "Cursos de tu empresa y los que Clarity pone a tu disposición."
              : "Cursos de Clarity, de las empresas y de los proveedores."
        }
        actions={<div className="course-catalog__actions">
          {extraActions}
          <Button variant="primary" onClick={create} disabled={!canOpenCreate} iconLeft={<Plus size={18} />}>
            Crear curso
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

      {/* Cursos de proveedores pendientes de revisión (Developer) */}
      {!reviewMode && stats.pendingReview > 0 && (
        <Alert variant="info" icon={<Clock size={16} />} className="course-catalog__review-alert" title={`${stats.pendingReview} ${stats.pendingReview === 1 ? "curso espera" : "cursos esperan"} tu revisión`}>
          <span>Son cursos enviados por proveedores. No pueden editarlos mientras tanto.</span>
          <Button variant="outline" size="sm" onClick={() => choosePill("review:in_review")}>Ver solo en revisión</Button>
        </Alert>
      )}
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

      {/* Estadísticas del catálogo. El proveedor las ve en su Dashboard, no se repiten acá. */}
      {!reviewMode && (
        <div className={`cursos-stats-grid ${isDeveloper ? "cursos-stats-grid--5" : ""}`}>
          <StatCard label="Cursos totales"  value={stats.total} />
          <StatCard label="Publicados"      value={stats.published} />
          <StatCard label="En borrador"     value={stats.drafts} />
          {isDeveloper && <StatCard label="En revisión" value={stats.pendingReview} />}
          <StatCard label="Bloques creados" value={stats.totalBlocks} />
        </div>
      )}

      <div className="course-catalog__filters" role="search">
        <div className="course-catalog__filters-row">
          <div className="course-catalog__search">
            <Input
              size="sm"
              iconLeft={<Search size={16} aria-hidden="true" />}
              placeholder={reviewMode ? "Buscar curso o competencia" : "Buscar curso, productor o competencia"}
              aria-label="Buscar cursos"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              fullWidth
            />
          </div>
          <Select
            className="course-catalog__select"
            ariaLabel="Competencia"
            options={[{ value: "", label: "Todas las categorías" }, ...categoryOptions.map((option) => (typeof option === "string" ? { value: option, label: option } : option))]}
            value={categoryFilter}
            onChange={setCategoryFilter}
            placeholder="Todas las categorías"
          />
          {!reviewMode && isDeveloper && (
            <Select
              className="course-catalog__select"
              ariaLabel="Productor"
              options={[{ value: "", label: "Todos los productores" }, ...ownerOptions]}
              value={ownerFilter}
              onChange={setOwnerFilter}
              placeholder="Todos los productores"
            />
          )}
          <Select
            className="course-catalog__select"
            ariaLabel="Orden"
            options={[{ label: "Más recientes", value: "newest" }, { label: "Más antiguos", value: "oldest" }]}
            value={sortBy}
            onChange={setSortBy}
          />
        </div>
        <div className="filter-bar__pills course-catalog__pills" role="group" aria-label="Estado del curso">
          {pills.map((pill) => (
            <button
              key={pill.value || "all"}
              type="button"
              className={`filter-pill ${activePill === pill.value ? "active" : ""}`}
              aria-pressed={activePill === pill.value}
              onClick={() => choosePill(pill.value)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

export default CourseCatalogToolbar;
