import React, { useRef, useEffect, useState } from "react";
import { LoadError, RowsSkeleton, Spinner, useToast } from "@/components/feedback";
import { EmptyState, Button, SlideOver } from "@/components/ui";
import { BookOpen, Gauge, Plus, SearchX } from "lucide-react";

// Componentes del Módulo
import CourseGrid   from "./components/CourseGrid/CourseGrid";
import CourseWizard from "./components/CourseWizard/CourseWizard";
import CourseViewer from "./components/CourseViewer/CourseViewer";
import CourseCatalogToolbar from "./components/CourseCatalogToolbar/CourseCatalogToolbar";
import ContentNeedsPanel from "./components/ContentNeedsPanel";
import CourseActionDialogs from "./components/CourseActionDialogs/CourseActionDialogs";
import CourseAccessPanel from "./components/CourseAccessPanel/CourseAccessPanel";
import CourseImportActions from "./components/CourseImport/CourseImportPanel";
import CourseCapacityDrawer from "./components/CourseCapacity/CourseCapacityDrawer";
import CompanyQuotaDrawer from "./components/CourseCapacity/CompanyQuotaDrawer";
import { useCourseCatalog } from "./hooks/useCourseCatalog";
import { useCourseActions } from "./hooks/useCourseActions";
import { useAuth } from "@/auth/useAuth";
import { canRunTeamActions } from "@/auth/clarityRole";
import { useInFlight } from "@/hooks/useInFlight";
import { developerApi } from "./services/courseService";
import "./CursosManagement.css";

/**
 * CursosManagement — Módulo principal de gestión de cursos.
 * Permite buscar, filtrar y organizar el catálogo, además de actuar como
 * orquestador para abrir el visualizador de cursos y el creador (Wizard).
 *
 * Lo usan dos paneles con el mismo diseño:
 *  - Developer (por defecto): catálogo completo y estado de publicación.
 *  - Proveedor (`reviewMode`): solo sus cursos, con estado de revisión
 *    (borrador → en revisión → aprobado/rechazado). Usa su propia `api` y
 *    `loadTaxonomy` (rutas /provider/*) y no puede publicar.
 *  - Admin de empresa (`companyAccess`): el mismo módulo que Developer, limitado por el servidor a su empresa
 *    (cupo de cursos propios). En los cursos de Clarity o de proveedores decide el acceso de su gente
 *    (sugerencia, obligatorio o no listado) sin poder editarlos.
 *
 * La lógica vive en hooks: useCourseCatalog (carga, filtros, estadísticas) y
 * useCourseActions (guardar, borrar, revisión y versiones).
 */
const CursosManagement = ({ api = developerApi, loadTaxonomy, reviewMode = false, companyAccess = false, wizardRequest = null, onWizardRequestHandled }) => {
  const { user } = useAuth();
  // El servidor registra al revisor con su id de `users`.
  const myReviewerId = user?.id ?? null;

  // Control de vistas principales: "catalog", "wizard", "preview"
  const [currentView, setCurrentView] = useState("catalog");
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [accessCourse, setAccessCourse] = useState(null);
  const [capacityOpen, setCapacityOpen] = useState(false);
  // Solo el admin de empresa: cursos propios o catálogo disponible, y el cajón de su cupo.
  const [scope, setScope] = useState("own");
  const [quotaOpen, setQuotaOpen] = useState(false);
  const [view, setView] = useState("grid");
  const providerName = reviewMode ? user?.providerName ?? user?.providerAccess?.providerName ?? null : null;
  const toast = useToast();
  const { run, busy: isOpening } = useInFlight();

  const catalog = useCourseCatalog({ api, loadTaxonomy, reviewMode, scope: companyAccess ? scope : null });

  // El asistente y la vista previa empiezan arriba, no a la altura de la tarjeta que se pulsó.
  useEffect(() => { document.documentElement.scrollTop = 0; }, [currentView]);

  /* ── Funciones de Navegación de Vistas ── */
  const goCatalog = () => {
    setCurrentView("catalog");
    setSelectedCourse(null);
  };

  const openCreateWizard = () => {
    setSelectedCourse(null);
    setCurrentView("wizard");
  };

  const showCourse = (view) => (course) => {
    setSelectedCourse(course);
    setCurrentView(view);
  };

  // Las listas solo traen cuántos bloques tiene cada curso: para verlo o editarlo se pide completo.
  const withFullContent = (show) => (course) => (
    Array.isArray(course.content_blocks)
      ? show(course)
      : run(async () => {
          try { show(await api.getCourse(course.id)); } catch (cause) { toast.error(cause.message || "No pudimos abrir el curso."); }
        }, "open")
  );

  const openEditWizard = withFullContent(showCourse("wizard"));
  const openPreview = withFullContent(showCourse("preview"));

  // Desde el dashboard se puede llegar pidiendo el asistente (nuevo o de un curso concreto), una sola vez.
  const wizardRequested = useRef(false);
  useEffect(() => {
    if (!wizardRequest || catalog.isLoading || wizardRequested.current) return;
    wizardRequested.current = true;
    onWizardRequestHandled?.();
    // Fuera del efecto: abrir el asistente cambia estado.
    Promise.resolve().then(() => {
      if (!wizardRequest.courseId) { openCreateWizard(); return; }
      const course = catalog.familyByCourseId.get(wizardRequest.courseId)?.versions.find((item) => item.id === wizardRequest.courseId);
      if (course) openEditWizard(course);
    });
  });

  const actions = useCourseActions({
    api,
    reviewMode,
    loadCourses: catalog.loadCourses,
    familyByCourseId: catalog.familyByCourseId,
    setCurrentView,
    setSelectedCourse,
    openPreview,
    openEditWizard,
  });

  // Aprobar, rechazar y tomar una revisión publican o bloquean un curso de proveedor: el servidor las limita al rol
  // `admin` del equipo, así que a un `member` no se le ofrecen.
  const courseHandlers = canRunTeamActions(user)
    ? actions.courseHandlers
    : { ...actions.courseHandlers, onReview: undefined, onClaim: undefined, onRelease: undefined };

  const versionsFamily = catalog.families.find((family) => family.key === actions.versionsFamilyKey) ?? null;

  /* ── RENDERIZADO POR VISTAS ── */

  // VISTA: CREADOR / EDITOR DE CURSOS (WIZARD COMPLETO)
  if (currentView === "wizard") {
    return (
      <CourseWizard
        initialData={selectedCourse}
        onCancel={goCatalog}
        onSave={actions.handleSaveCourse}
        context={catalog.context}
        taxonomy={catalog.taxonomy}
        hideStatus={reviewMode}
        onSubmitReview={reviewMode ? actions.handleSaveAndSubmit : undefined}
        loadReviewEvents={reviewMode ? api.getCourseReviews : undefined}
      />
    );
  }

  // VISTA: PREVIEW DEL CURSO
  if (currentView === "preview") {
    return (
      <CourseViewer
        course={selectedCourse}
        onBack={goCatalog}
      />
    );
  }

  // Carga masiva desde Markdown: solo el equipo de Clarity (el servidor también lo exige).
  // VISTA POR DEFECTO: CATÁLOGO
  const isClarity = !reviewMode && !companyAccess && catalog.context?.role === "Developer";
  // Sin cursos todavía no es lo mismo que sin resultados para lo que se buscó.
  const canCreate = !(catalog.context && !catalog.context.can_create) && (reviewMode || Boolean(catalog.context && catalog.taxonomy.length));
  const emptyState = catalog.hasCourses ? (
    <div className="course-catalog__empty">
      <EmptyState icon={<SearchX size={24} />} title="Ningún curso coincide" description="Cambia la búsqueda o quita filtros." action={<Button variant="secondary" size="sm" onClick={catalog.clearFilters}>Limpiar filtros</Button>} />
    </div>
  ) : (
    <div className="course-catalog__empty">
      <EmptyState
        icon={<BookOpen size={24} />}
        title={companyAccess && scope === "catalog" ? "Aún no hay cursos disponibles" : "Aún no tienes cursos"}
        description={companyAccess && scope === "catalog" ? "Cuando Clarity publique cursos para tu empresa, los verás aquí." : "Crea el primero: se guarda como borrador hasta que lo publiques."}
        action={canCreate && !(companyAccess && scope === "catalog") ? <Button size="sm" iconLeft={<Plus size={14} />} onClick={openCreateWizard}>Crear el primer curso</Button> : null}
      />
    </div>
  );
  return (
    <div className="cursos-management fade-in">
      <CourseCatalogToolbar
        reviewMode={reviewMode}
        stats={catalog.stats}
        filters={catalog.filters}
        onCreate={openCreateWizard}
        extraActions={isClarity ? (
          <>
            <Button variant="secondary" iconLeft={<Gauge size={16} />} onClick={() => setCapacityOpen(true)}>Capacidad por empresa</Button>
            <CourseImportActions onImported={catalog.loadCourses} />
          </>
        ) : null}
        context={catalog.context}
        taxonomy={catalog.taxonomy}
        ownerName={providerName}
        view={view}
        onView={setView}
        broken={Boolean(catalog.error) && !catalog.isLoading && !catalog.hasCourses}
        company={companyAccess ? { name: user?.company, scope, onScope: setScope, onQuota: () => setQuotaOpen(true) } : null}
      />

      {companyAccess && quotaOpen && catalog.context?.quota && <CompanyQuotaDrawer quota={catalog.context.quota} onClose={() => setQuotaOpen(false)} />}

      {isClarity && capacityOpen && <CourseCapacityDrawer companies={catalog.context.companies || []} onChanged={catalog.loadCourses} onClose={() => setCapacityOpen(false)} />}

      {companyAccess && <SlideOver isOpen={Boolean(accessCourse)} onClose={() => setAccessCourse(null)} title="Acceso al curso" description={accessCourse?.title} size="md">
        {accessCourse && <CourseAccessPanel key={accessCourse.id} course={accessCourse} onCancel={() => setAccessCourse(null)} onSaved={() => { setAccessCourse(null); catalog.loadCourses(); }} />}
      </SlideOver>}

      {/* Grilla de cursos */}
      {catalog.error && !catalog.isLoading ? (
        <LoadError title="No pudimos cargar el catálogo" description={catalog.error.message} onRetry={catalog.loadCourses} />
      ) : isOpening ? (
        <div className="cursos-loading">
          <Spinner size="lg" />
          <p>Abriendo el curso...</p>
        </div>
      ) : catalog.isLoading ? (
        <RowsSkeleton label="Cargando catálogo" />
      ) : (
        <CourseGrid
          courses={catalog.filteredCourses}
          layout={view}
          emptyState={emptyState}
          ownerName={providerName}
          familyOf={(course) => catalog.familyByCourseId.get(course.id)}
          canCreateVersion={catalog.canCreateVersion}
          currentReviewerId={myReviewerId}
          reviewMode={reviewMode}
          {...courseHandlers}
          onAccess={companyAccess ? setAccessCourse : undefined}
        />
      )}

      {/* Competencias que alguien necesita y ningún curso cubre (Developer), al final del catálogo. */}
      {!reviewMode && !catalog.isLoading && catalog.context?.role === "Developer" && <ContentNeedsPanel needs={catalog.contentNeeds} />}

      <CourseActionDialogs
        dialogs={actions.dialogs}
        reviewMode={reviewMode}
        versionsFamily={versionsFamily}
        canCreateVersion={catalog.canCreateVersion}
        currentReviewerId={myReviewerId}
        courseHandlers={courseHandlers}
        loadReviewEvents={api.getCourseReviews}
      />
    </div>
  );
};

export default CursosManagement;
