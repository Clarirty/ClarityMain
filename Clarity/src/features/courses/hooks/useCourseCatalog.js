import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/feedback";
import { lessonCount } from "@/lib/courseContent";
import { COURSE_CATEGORIES } from "../constants/courseConfig";
import { getContentNeeds, getCourseContext, getCourseTaxonomy } from "../services/courseService";
import { groupCourseFamilies } from "../utils/courseVersions";

// La cola de necesidades de contenido es solo de Developer: si esta cuenta no puede verla, el catálogo sigue igual.
const ignoreMissingNeeds = (error) => {
  if (error.status === 403) return [];
  throw error;
};

/**
 * Catálogo de cursos: carga, filtros, orden y estadísticas.
 *
 * Para el usuario un curso y sus versiones son una sola tarjeta, por eso casi todo
 * se calcula sobre "familias" de cursos y no sobre cada versión.
 *
 * Fuera del panel de proveedor (`reviewMode`) carga además el contexto de gestión por empresa
 * (cupo, empresas, puede crear), las necesidades de contenido y las competencias del catálogo.
 */
export function useCourseCatalog({ api, loadTaxonomy, reviewMode, scope = null }) {
  const toast = useToast();
  const { getCourses } = api;

  const [courses, setCourses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [management, setManagement] = useState({ context: null, contentNeeds: [], taxonomy: [] });
  const [error, setError] = useState(null);

  // Estados de Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [reviewFilter, setReviewFilter] = useState(""); // solo panel Developer: revisión de cursos de proveedores
  const [ownerFilter, setOwnerFilter] = useState(""); // solo panel Developer: de qué proveedor (o de Clarity) es el curso
  const [visibilityFilter, setVisibilityFilter] = useState(""); // gestión por empresa: borrador, público (de empresas) o global
  const [sortBy, setSortBy] = useState("newest");

  /* ── Carga de datos ── */
  const fetchCourses = () =>
    Promise.all([
      getCourses(),
      reviewMode ? null : getCourseContext(),
      reviewMode ? loadTaxonomy() : getCourseTaxonomy(),
      reviewMode ? [] : getContentNeeds().catch(ignoreMissingNeeds),
    ])
      .then(([data, context, taxonomy, contentNeeds]) => {
        setCourses(data || []);
        setManagement({ context, contentNeeds, taxonomy: taxonomy || [] });
        setError(null);
      })
      .catch((cause) => {
        setError(cause);
        toast.error(cause.message || "No se pudieron cargar los cursos. Intenta de nuevo.");
      })
      .finally(() => setIsLoading(false));

  // Categorías dinámicas sincronizadas con la taxonomía (si trae categorías; si no, las estáticas).
  const categoryOptions = useMemo(() => {
    const categories = [...new Set(management.taxonomy.map((item) => item.category))].filter(Boolean);
    return categories.length > 0 ? categories.map((category) => ({ value: category, label: category })) : COURSE_CATEGORIES;
  }, [management.taxonomy]);

  // Después de cada acción la lista se vuelve a cargar mostrando el indicador. Al abrir la
  // pantalla no hace falta marcarlo: isLoading ya empieza en true.
  const loadCourses = () => {
    setIsLoading(true);
    return fetchCourses();
  };

  // Solo al abrir la pantalla. `fetchCourses` se vuelve a crear en cada render (usa props y estado del momento): si fuera
  // una dependencia, el efecto se repetiría sin parar y recargaría la lista en bucle.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchCourses(); }, []);

  /* ── Cursos y sus versiones: para el usuario es un solo curso, con una tarjeta ── */
  const families = useMemo(() => groupCourseFamilies(courses), [courses]);
  // El admin de empresa separa sus cursos de los que solo puede poner a disposición (`can_manage` en falso).
  const scoped = useMemo(() => (scope ? families.filter((family) => (family.representative.can_manage === false) === (scope === "catalog")) : families), [families, scope]);
  const representatives = useMemo(() => scoped.map((family) => family.representative), [scoped]);
  const familyByCourseId = useMemo(() => new Map(families.flatMap((family) => family.versions.map((version) => [version.id, family]))), [families]);

  // Opciones del filtro por proveedor: "Clarity" (cursos propios) y cada proveedor que tiene cursos.
  const ownerOptions = useMemo(() => {
    const providers = new Map();
    for (const course of courses) if (course.provider_id) providers.set(course.provider_id, course.provider_name || "Proveedor");
    const sorted = [...providers].sort((a, b) => a[1].localeCompare(b[1], "es")).map(([value, label]) => ({ value, label }));
    return [{ value: "own", label: "Clarity (propios)" }, { value: "companies", label: "Empresas" }, ...sorted];
  }, [courses]);

  /* ── Estadísticas derivadas (por curso, no por versión) ── */
  const stats = useMemo(() => {
    // En el panel de proveedor «borrador» y «en revisión» salen del estado de revisión: el de publicación es borrador para ambos.
    const byReview = (state) => representatives.filter((c) => c.review_status === state).length;
    return {
      total:       scoped.length,
      published:   scoped.filter((family) => family.current).length,
      drafts:      reviewMode ? byReview("draft") : scoped.filter((family) => !family.current && family.representative.status === "draft").length,
      inReview:    byReview("in_review"),
      totalBlocks: representatives.reduce((acc, curr) => acc + lessonCount(curr), 0),
      pendingReview: courses.filter((c) => c.provider_id && c.review_status === "in_review").length,
    };
  }, [scoped, representatives, courses, reviewMode]);

  // Los cursos solo traen competencias: su categoría sale de la taxonomía.
  const skillCategories = useMemo(() => {
    const map = new Map();
    for (const item of management.taxonomy) {
      const key = item.skill?.toLowerCase();
      if (key && item.category) map.set(key, [...(map.get(key) || []), item.category]);
    }
    return map;
  }, [management.taxonomy]);

  /* ── Lógica de Filtrado y Ordenamiento Avanzada ── */
  const filteredCourses = useMemo(() => {
    let result = representatives.filter((c) => {
      const matchSearch =
        c.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.provider_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.competencies || []).some((comp) => comp.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchCategory = categoryFilter === "" || categoryFilter === "Todas" || c.category_id === categoryFilter || c.category === categoryFilter
        || (c.competencies || []).some((comp) => skillCategories.get(comp.toLowerCase())?.includes(categoryFilter));
      const matchStatus = statusFilter === "" || (reviewMode && statusFilter !== "archived" ? c.review_status : c.status) === statusFilter;
      const matchReview = reviewMode || reviewFilter === "" || c.review_status === reviewFilter;
      const matchOwner = reviewMode || ownerFilter === "" || (ownerFilter === "own" ? !c.provider_id && !c.owner_company_id : ownerFilter === "companies" ? Boolean(c.owner_company_id) : c.provider_id === ownerFilter);
      // «Público» y «Global» solo valen para lo ya publicado (en el proveedor, el resto sigue en borrador).
      const matchVisibility = visibilityFilter === "" || (c.status === "draft" ? "draft" : c.visibility) === visibilityFilter;

      return matchSearch && matchCategory && matchStatus && matchReview && matchOwner && matchVisibility;
    });

    // Ordenamiento por fecha
    result.sort((a, b) => {
      const dateA = new Date(a.created_at || a.createdAt || 0);
      const dateB = new Date(b.created_at || b.createdAt || 0);
      return sortBy === "newest" ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [representatives, searchQuery, categoryFilter, statusFilter, reviewFilter, ownerFilter, visibilityFilter, sortBy, reviewMode, skillCategories]);

  // Solo una versión nueva en preparación a la vez (el servidor también lo exige).
  const canCreateVersion = (course) => !courses.some((c) => c.parent_course_id === course.id && c.review_status !== "approved");

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("");
    setStatusFilter("");
    setReviewFilter("");
    setOwnerFilter("");
    setVisibilityFilter("");
  };

  return {
    isLoading,
    clearFilters,
    error,
    context: management.context,
    contentNeeds: management.contentNeeds,
    taxonomy: management.taxonomy,
    loadCourses,
    hasCourses: representatives.length > 0,
    families,
    familyByCourseId,
    filteredCourses,
    stats,
    canCreateVersion,
    filters: {
      searchQuery, setSearchQuery,
      categoryFilter, setCategoryFilter,
      statusFilter, setStatusFilter,
      reviewFilter, setReviewFilter,
      ownerFilter, setOwnerFilter,
      visibilityFilter, setVisibilityFilter,
      sortBy, setSortBy,
      categoryOptions,
      ownerOptions,
    },
  };
}
