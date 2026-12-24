import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, CheckCircle2, Clock, Plus, Send } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { Alert, Spinner, useToast } from "@/components/feedback";
import { Badge, Button, EmptyState, StatCard } from "@/components/ui";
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
  { title: "Crea tu curso", text: "Arma el contenido con textos, videos y mini pruebas. Se guarda como borrador." },
  { title: "Envíalo a revisión", text: "Cuando esté listo, envíalo. Mientras Clarity lo revisa queda bloqueado para edición." },
  { title: "Clarity lo aprueba", text: "Si lo aprueban, se publica para las empresas. Si lo rechazan, verás el motivo para corregirlo." },
];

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
const Panel = ({ title, subtitle, action, children }) => (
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

  const goToCourses = () => navigate("/provider/cursos");
  const providerName = user?.providerName ?? user?.providerAccess?.providerName;

  const header = (
    <SectionHeader
      title={providerName ? `Hola, ${providerName}` : "Panel de proveedor"}
      subtitle="Así van tus cursos en Clarity."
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
        <StatCard icon={<BookOpen size={20} />} label="Cursos totales" value={stats.total} variant="primary" />
        <StatCard icon={<CheckCircle2 size={20} />} label="Aprobados" value={stats.approved} variant="success" />
        <StatCard icon={<Send size={20} />} label="En revisión" value={stats.inReview} variant="info" />
        <StatCard icon={<Clock size={20} />} label="Borradores/Rechazados" value={stats.toFix} variant="warning" />
      </div>

      <div className="provider-dashboard__grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {courses.length === 0 ? (
            <Panel title="Empieza aquí" subtitle="Todavía no has creado ningún curso.">
              <EmptyState
                icon={<BookOpen size={32} />}
                title="Crea tu primer curso"
                description="Sube tu contenido y envíalo a revisión para que llegue a las empresas."
                action={
                  <Button variant="primary" onClick={goToCourses}>
                    Crear mi primer curso
                  </Button>
                }
              />
            </Panel>
          ) : (
            <>
              <Panel title="Requiere tu atención" subtitle="Cursos que debes corregir o enviar a revisión">
                {needsAttention.length === 0 ? (
                  <EmptyState icon={<CheckCircle2 size={32} color="var(--success-fg)" />} title="Todo al día" description="No tienes cursos pendientes de corregir ni de enviar." />
                ) : (
                  <div className="provider-panel__body">
                    {needsAttention.map((course) => (
                      <CourseRow
                        key={course.id}
                        course={course}
                        onOpen={goToCourses}
                        detail={
                          course.review_status === "rejected" ? (
                            <span className="provider-row__meta provider-row__meta--danger">
                              {course.review_notes ? `Motivo: ${course.review_notes}` : "Rechazado: corrígelo y vuelve a enviarlo."}
                            </span>
                          ) : (
                            <span className="provider-row__meta">Borrador sin enviar a revisión</span>
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </Panel>

              <Panel
                title="Cursos recientes"
                subtitle="Lo último que tocaste"
                action={
                  <Button variant="outline" size="sm" onClick={goToCourses} iconRight={<ArrowRight size={14} />}>
                    Ver todos
                  </Button>
                }
              >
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

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <Panel title="Cómo funciona" subtitle="De tu curso a las empresas">
            <ol className="provider-steps">
              {STEPS.map((step, index) => (
                <li key={step.title} className="provider-step">
                  <span className="provider-step__number">{index + 1}</span>
                  <div>
                    <h4 className="provider-step__title">{step.title}</h4>
                    <p className="provider-step__text">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>

          {isOwner && team && (
            <Panel
              title="Tu equipo"
              subtitle="Profesores de tu corporación"
              action={
                <Button variant="outline" size="sm" onClick={() => navigate("/provider/equipo")} iconRight={<ArrowRight size={14} />}>
                  Gestionar
                </Button>
              }
            >
              <div className="provider-team-summary">
                <div>
                  <span className="provider-team-summary__value">{team.members.filter((member) => member.status === "active").length}</span>
                  <span className="provider-team-summary__label">Miembros activos</span>
                </div>
                <div>
                  <span className="provider-team-summary__value">{team.invitations.length}</span>
                  <span className="provider-team-summary__label">Invitaciones pendientes</span>
                </div>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardProveedor;
