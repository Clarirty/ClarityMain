import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, Plus } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { Alert, Spinner, useToast } from "@/components/feedback";
import { Avatar, Badge, Button, EmptyState, StatCard } from "@/components/ui";
import { useAuth } from "@/auth/useAuth";
import { lessonCount } from "@/lib/courseContent";
import { REVIEW_STATUS, REVIEW_STATUS_VARIANT } from "@/features/courses/constants/courseConfig";
import { groupCourseFamilies } from "@/features/courses/utils/courseVersions";
import { providerCourseApi } from "../Cursos/services/providerCourseService";
import { listTeam } from "../Equipo/services/providerTeamService";
import { isProviderOwner } from "../providerRole";
import "@/features/courses/CursosManagement.css";
import "./DashboardProveedor.css";

const STEPS = [
  { title: "Crea", text: "Arma lecciones, videos y quizzes. Se guarda como borrador." },
  { title: "Envía a revisión", text: "Clarity revisa contenido y calidad. Mientras tanto no se edita." },
  { title: "Aprobado", text: "Si algo falta, te decimos qué corregir." },
  { title: "Llega a las empresas", text: "Se publica como Público o Global." },
];
const ROLE_LABEL = { owner: "Jefe", instructor: "Profesor" };

const statusLabel = (value) => REVIEW_STATUS.find((status) => status.value === value)?.label ?? value;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString("es-CO", { day: "numeric", month: "short" }) : "");

/** Fila de curso, compartida por "Requiere tu atención" y "Cursos recientes". */
const CourseRow = ({ course, detail, onOpen }) => (
  <div className="provider-row" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
    <div className="provider-row__main">
      <span className="provider-row__title">{course.title}</span>
      {detail}
    </div>
    <Badge variant={REVIEW_STATUS_VARIANT[course.review_status]} size="sm">
      {statusLabel(course.review_status)}
    </Badge>
    <ArrowRight size={14} aria-hidden="true" />
  </div>
);

/** Tarjeta con encabezado, mismo aspecto que las del dashboard del Developer. */
const Panel = ({ title, subtitle = null, action = null, children }) => (
  <section className="provider-panel">
    <div className="provider-panel__header">
      <div>
        <h3 className="provider-panel__title">{title}</h3>
        {subtitle && <p className="provider-panel__subtitle">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

/**
 * Dashboard del proveedor: resumen de sus cursos y qué debe hacer ahora. El
 * detalle y la gestión viven en "Mis cursos"; acá solo se orienta. Quien es
 * jefe ve además un resumen de su equipo.
 */
const DashboardProveedor = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOwner = isProviderOwner(user);

  const [courses, setCourses] = useState(null);
  const [team, setTeam] = useState(null);
  // Un fallo de carga no es «no tienes cursos»: se muestra el error con «Reintentar» y no el aviso de «crea tu primer curso».
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    providerCourseApi
      .getCourses()
      .then((list) => { if (active) { setCourses(list); setLoadError(false); } })
      .catch(() => {
        if (!active) return;
        toast.error("No pudimos cargar tus cursos.");
        setLoadError(true);
      });
    return () => { active = false; };
  }, [toast, attempt]);

  useEffect(() => {
    if (!isOwner) return;
    listTeam()
      .then(setTeam)
      .catch(() => setTeam(null));
  }, [isOwner]);

  const { stats, needsAttention, recent } = useMemo(() => {
    // Se cuenta por curso, no por versión: v1.0 archivada y v1.1 vigente son un solo curso.
    const families = groupCourseFamilies(courses ?? []);
    const list = families.map((family) => family.representative);
    const count = (state) => list.filter((c) => c.review_status === state).length;
    const byRecent = [...list].sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
    return {
      stats: { total: list.length, approved: families.filter((family) => family.current).length, inReview: count("in_review"), toFix: count("draft") + count("rejected") },
      // Primero los rechazados (hay algo que corregir), después los borradores sin enviar.
      needsAttention: [...list.filter((c) => c.review_status === "rejected"), ...list.filter((c) => c.review_status === "draft")].slice(0, 5),
      recent: byRecent.slice(0, 5),
    };
  }, [courses]);

  const showTeam = isOwner && Boolean(team);
  const goToCourses = () => navigate("/provider/cursos");
  const providerName = user?.providerName ?? user?.providerAccess?.providerName;

  const header = (
    <SectionHeader
      title={providerName ? `Hola, ${providerName}` : "Panel de proveedor"}
      subtitle={`${user?.full_name || user?.name || "Tu cuenta"} · ${isOwner ? "jefe del proveedor" : "profesor"}`}
      actions={<Button variant="primary" iconLeft={<Plus size={16} />} onClick={goToCourses}>Crear curso</Button>}
    />
  );

  if (courses === null && loadError) {
    return (
      <div className="provider-dashboard">
        {header}
        <Alert variant="danger" title="No pudimos cargar tus cursos">
          Revisa tu conexión e inténtalo de nuevo.
          <Button variant="outline" onClick={() => { setLoadError(false); setAttempt((n) => n + 1); }}>Reintentar</Button>
        </Alert>
      </div>
    );
  }

  if (courses === null) {
    return (
      <div className="provider-dashboard">
        {header}
        <div className="cursos-loading"><Spinner size="lg" /></div>
      </div>
    );
  }

  return (
    <div className="provider-dashboard fade-in">
      {header}

      <div className="cursos-stats-grid">
        <StatCard label="Cursos totales" value={stats.total} />
        <StatCard label="Aprobados" value={stats.approved} />
        <StatCard label="En revisión" value={stats.inReview} />
        <StatCard label="Borradores o rechazados" value={stats.toFix} />
      </div>

      <div className={`provider-dashboard__grid${showTeam ? "" : " provider-dashboard__grid--single"}`}>
        <div className="provider-dashboard__col">
          {courses.length === 0 ? (
            <Panel title="Empieza aquí">
              <EmptyState
                icon={<BookOpen size={32} />}
                title="Crea tu primer curso"
                description="Sube tu contenido y envíalo a revisión para que llegue a las empresas."
                action={<Button variant="primary" onClick={goToCourses}>Crear mi primer curso</Button>}
              />
            </Panel>
          ) : (
            <>
              <Panel title="Requiere tu atención">
                {needsAttention.length === 0 ? (
                  <p className="provider-panel__empty">Todo al día: no tienes cursos por corregir ni por enviar.</p>
                ) : (
                  <ul className="provider-attention">
                    {needsAttention.map((course) => {
                      const rejected = course.review_status === "rejected";
                      return (
                        <li key={course.id}>
                          <Badge variant={REVIEW_STATUS_VARIANT[course.review_status]}>{statusLabel(course.review_status)}</Badge>
                          <div className="provider-attention__main">
                            <span className="provider-row__title">{course.title}</span>
                            <span className={`provider-row__meta${rejected ? " provider-row__meta--danger" : ""}`}>
                              {rejected
                                ? (course.review_notes ? `Motivo: ${course.review_notes}` : "Rechazado: corrígelo y vuelve a enviarlo.")
                                : "Aún no lo envías a revisión"}
                            </span>
                          </div>
                          <Button variant={rejected ? "primary" : "outline"} size="sm" onClick={goToCourses}>
                            {rejected ? "Corregir" : "Continuar"}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>

              <Panel title="Cursos recientes" action={<Button variant="ghost" size="sm" onClick={goToCourses}>Ver todos</Button>}>
                <div className="provider-panel__body">
                  {recent.map((course) => {
                    const blocks = lessonCount(course);
                    return (
                      <CourseRow
                        key={course.id}
                        course={course}
                        onOpen={goToCourses}
                        detail={
                          <span className="provider-row__meta">
                            {blocks} {blocks === 1 ? "bloque" : "bloques"} · {formatDate(course.updated_at || course.created_at)}
                          </span>
                        }
                      />
                    );
                  })}
                </div>
              </Panel>
            </>
          )}
        </div>

        {showTeam && <div className="provider-dashboard__col">
          {(
            <Panel title="Tu equipo" action={<Button variant="ghost" size="sm" onClick={() => navigate("/provider/equipo")}>Gestionar</Button>}>
              <ul className="provider-team">
                {team.members.filter((member) => member.status === "active").slice(0, 5).map((member) => (
                  <li key={member.id}>
                    <Avatar name={member.name || member.email} size="sm" />
                    <div>
                      <span className="provider-row__title">{member.name || member.email}</span>
                      <span className="provider-row__meta">{ROLE_LABEL[member.role] || "Profesor"}</span>
                    </div>
                  </li>
                ))}
              </ul>
              {team.invitations.length > 0 && (
                <p className="provider-panel__foot">{team.invitations.length === 1 ? "1 invitación pendiente" : `${team.invitations.length} invitaciones pendientes`}</p>
              )}
            </Panel>
          )}
        </div>}
      </div>

      <section className="provider-how" aria-labelledby="provider-how-title">
        <h2 id="provider-how-title">Cómo funciona: de tu curso a las empresas</h2>
        <ol>
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="provider-how__number">{index + 1}</span>
              <strong>{step.title}</strong>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};

export default DashboardProveedor;
