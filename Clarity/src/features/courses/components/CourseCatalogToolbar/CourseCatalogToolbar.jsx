import React, { useState } from "react";
import { SectionHeader } from "@/components/layout";
import { Alert } from "@/components/feedback";
import { Input, Select } from "@/components/form";
import { StatCard, Button, Tabs } from "@/components/ui";
import { Plus, Info, Clock, Search, OctagonAlert, TriangleAlert, LayoutGrid, List } from "lucide-react";
import "./CourseCatalogToolbar.css";

/**
 * Parte superior del catálogo de cursos: encabezado, aviso de cursos que esperan revisión (Developer),
 * estadísticas y la barra de búsqueda con los estados en píldoras. Fuera del panel de proveedor muestra
 * además los avisos de la gestión por empresa (cupo, borradores antiguos, competencias por configurar).
 * "Competencias sin curso" va al final del catálogo (ContentNeedsPanel, en CursosManagement).
 */

// Las píldoras se combinan entre grupos (estado, revisión, visibilidad); dentro de un grupo se reemplazan.
const MANAGE_PILLS = [
  { value: "", label: "Todos" },
  { value: "status:draft", label: "Borrador" },
  { value: "review:in_review", label: "En revisión", developerOnly: true },
  { value: "status:published", label: "Publicado" },
  { value: "visibility:public", label: "Público" },
  { value: "visibility:global", label: "Global" },
  { value: "review:approved", label: "Aprobado", developerOnly: true },
  { value: "review:rejected", label: "Rechazado", developerOnly: true },
  { value: "status:archived", label: "Anterior" },
];
const REVIEW_PILLS = [
  { value: "", label: "Todos" },
  { value: "status:draft", label: "Borrador" },
  { value: "status:in_review", label: "En revisión" },
  { value: "status:approved", label: "Aprobado o publicado" },
  { value: "visibility:public", label: "Público" },
  { value: "visibility:global", label: "Global" },
  { value: "status:rejected", label: "Rechazado" },
  { value: "status:archived", label: "Anterior" },
];
const VIEWS = [{ id: "grid", label: "Grilla", Icon: LayoutGrid }, { id: "list", label: "Lista", Icon: List }];

const CourseCatalogToolbar = ({ reviewMode, stats, filters, onCreate, extraActions = null, context = null, taxonomy = [], company = null, ownerName = null, view = "grid", onView, broken = false }) => {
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
  // El admin de empresa ve el aviso del cupo siempre (abajo) y el botón queda inactivo cuando está lleno.
  const create = () => (quotaFull ? setQuotaNotice(value => value + 1) : onCreate());
  const quota = context?.quota;
  const left = quota ? quota.limit - quota.used : 0;
  const quotaLow = Boolean(quota) && quota.limit > 0 && !quotaFull && left <= Math.max(3, Math.ceil(quota.limit * 0.3));

  const pills = reviewMode ? REVIEW_PILLS : MANAGE_PILLS.filter((pill) => !pill.developerOnly || isDeveloper);
  const groups = { status: [statusFilter, setStatusFilter], review: [reviewFilter, setReviewFilter], visibility: [visibilityFilter, setVisibilityFilter] };
  const clearPills = () => Object.values(groups).forEach(([, set]) => set(""));
  const isActive = (value) => {
    if (!value) return !statusFilter && !reviewFilter && !visibilityFilter;
    const [kind, key] = value.split(":");
    return groups[kind][0] === key;
  };
  const togglePill = (value) => {
    if (!value) return clearPills();
    const [kind, key] = value.split(":");
    const [current, set] = groups[kind];
    set(current === key ? "" : key);
  };
  const showOnlyInReview = () => { clearPills(); setReviewFilter("in_review"); };

  return (
    <>
      <SectionHeader
        title={company ? "Formación" : reviewMode ? "Mis cursos" : "Contenido Educativo"}
        subtitle={
          company
            ? `Cursos de ${company.name || "tu empresa"}`
            : reviewMode
            ? ownerName || "Crea tus cursos y envíalos a revisión. Clarity los aprueba antes de que lleguen a las empresas."
            : isCompanyAdmin
              ? "Cursos de tu empresa y los que Clarity pone a tu disposición."
              : "Cursos de Clarity, de las empresas y de los proveedores."
        }
        actions={<div className="course-catalog__actions">
          {extraActions}
          <Button variant="primary" onClick={create} disabled={!canOpenCreate || Boolean(company && quotaFull)} iconLeft={<Plus size={18} />}>
            Crear curso
          </Button>
        </div>}
      />

      {company && quotaFull && quota && (
        <Alert variant="danger" className="course-catalog__review-alert" icon={<OctagonAlert size={18} />} title={quota.limit === 0 ? "Tu empresa aún no tiene cupo de cursos" : `Cupo agotado: usas ${quota.used} de ${quota.limit} cursos propios`}>
          <span>No puedes crear otro hasta liberar un cupo o pedir ampliación. Tus borradores también cuentan.</span>
          <Button variant="secondary" size="sm" onClick={company.onQuota}>Ver cupo</Button>
        </Alert>
      )}
      {!company && quotaNotice > 0 && quotaFull && (
        <Alert key={quotaNotice} variant="warning" dismissible icon={<Info size={18} />} title={context.quota?.limit === 0 ? "Tu empresa aún no tiene cupo de cursos" : "Alcanzaste el límite de cursos"}>
          Pide más cupo con un ticket a Clarity. Puedes seguir editando tus cursos.
        </Alert>
      )}
      {!reviewMode && isCompanyAdmin && quotaLow && (
        <Alert variant="warning" className={company ? "course-catalog__review-alert" : ""} icon={<TriangleAlert size={18} />} title={`Cursos propios usados: ${quota.used} / ${quota.limit}`}>
          <span>Quedan {left}. Los borradores también cuentan.</span>
          {company && <Button variant="secondary" size="sm" onClick={company.onQuota}>Ver cupo</Button>}
        </Alert>
      )}

      {/* Cursos de proveedores pendientes de revisión (Developer) */}
      {!reviewMode && stats.pendingReview > 0 && (
        <Alert variant="info" icon={<Clock size={16} />} className="course-catalog__review-alert" title={`${stats.pendingReview} ${stats.pendingReview === 1 ? "curso espera" : "cursos esperan"} tu revisión`}>
          <span>Son cursos enviados por proveedores. No pueden editarlos mientras tanto.</span>
          <Button variant="outline" size="sm" onClick={showOnlyInReview}>Ver solo en revisión</Button>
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

      {/* Sin catálogo no hay nada que contar ni filtrar: solo el error y su reintento. */}
      {!broken && <>
      {/* Estadísticas del catálogo. */}
        <div className={`cursos-stats-grid ${isDeveloper || reviewMode ? "cursos-stats-grid--5" : ""}`}>
          <StatCard label="Cursos totales"  value={stats.total} />
          <StatCard label="Publicados"      value={stats.published} />
          <StatCard label="En borrador"     value={stats.drafts} />
          {isDeveloper && <StatCard label="En revisión" value={stats.pendingReview} />}
          {reviewMode && <StatCard label="En revisión" value={stats.inReview} />}
          <StatCard label="Bloques creados" value={stats.totalBlocks} />
        </div>

      {company && (
        <Tabs variant="line" ariaLabel="Cursos propios o disponibles" activeTab={company.scope} onChange={company.onScope}
          tabs={[{ id: "own", label: "Cursos propios" }, { id: "catalog", label: "Catálogo disponible" }]} />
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
          {onView && (
            <div className="course-catalog__views" role="group" aria-label="Forma de ver el catálogo">
              {VIEWS.map(({ id, label, Icon }) => (
                <button key={id} type="button" className={`filter-pill ${view === id ? "active" : ""}`} aria-pressed={view === id} onClick={() => onView(id)}>
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="filter-bar__pills course-catalog__pills" role="group" aria-label="Estado del curso">
          {pills.map((pill) => (
            <button
              key={pill.value || "all"}
              type="button"
              className={`filter-pill ${isActive(pill.value) ? "active" : ""}`}
              aria-pressed={isActive(pill.value)}
              onClick={() => togglePill(pill.value)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>
      </>}
    </>
  );
};

export default CourseCatalogToolbar;
