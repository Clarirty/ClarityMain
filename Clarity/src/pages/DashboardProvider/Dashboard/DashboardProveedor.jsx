import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Building2, CircleCheck, FilePen, Image as ImageIcon, Plus, Rocket, Send, TriangleAlert } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { Alert, LoadError, RowsSkeleton, useToast } from "@/components/feedback";
import { Avatar, Button, EmptyState, StatCard } from "@/components/ui";
import { useAuth } from "@/auth/useAuth";
import { lessonCount } from "@/lib/courseContent";
import CourseStatusBadge from "@/features/courses/components/CourseStatusBadge/CourseStatusBadge";
import { groupCourseFamilies } from "@/features/courses/utils/courseVersions";
import { providerCourseApi } from "../Cursos/services/providerCourseService";
import { listTeam } from "../Equipo/services/providerTeamService";
import { isProviderOwner } from "../providerRole";
import "@/features/courses/CursosManagement.css";
import "./DashboardProveedor.css";

const STEPS = [
  { title: "Crea", text: "Arma lecciones, videos y quizzes.", Icon: FilePen },
  { title: "Envía a revisión", text: "Clarity revisa contenido y calidad.", Icon: Send },
  { title: "Aprobado", text: "Si algo falta, te decimos qué corregir.", Icon: CircleCheck },
  { title: "Llega a las empresas", text: "Como Público o Global.", Icon: Building2 },
];
const ROLE_LABEL = { owner: "Jefe", instructor: "Profesor" };

const formatDate = (value) => (value ? new Date(value).toLocaleDateString("es-CO", { day: "numeric", month: "short" }) : "");

/** Curso reciente: portada en miniatura, cuánto trae y en qué va. */
const CourseRow = ({ course, onOpen }) => {
  const pieces = lessonCount(course);
  return (
    <div className="provider-row" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
      <span className={`provider-row__cover${course.thumbnail_url ? "" : " provider-row__cover--none"}`} aria-hidden="true">
        {course.thumbnail_url ? <img src={course.thumbnail_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <BookOpen size={16} />}
        {course.thumbnail_url && <ImageIcon size={16} />}
      </span>
      <div className="provider-row__main">
        <span className="provider-row__title">{course.title}</span>
        <span className="provider-row__meta">
          {pieces} {pieces === 1 ? "pieza" : "piezas"} · {formatDate(course.updated_at || course.created_at)}
        </span>
      </div>
      <CourseStatusBadge course={course} reviewMode />
    </div>
  );
};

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
  // El equipo es un extra: si no carga, el resto del panel sirve igual y se avisa.
  const [teamError, setTeamError] = useState(false);
  const [teamAttempt, setTeamAttempt] = useState(0);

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
      .then((data) => { setTeam(data); setTeamError(false); })
      .catch(() => setTeamError(true));
  }, [isOwner, teamAttempt]);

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

  const isNew = courses?.length === 0;
  // Sin cursos todavía, la pantalla es solo el primer paso.
  const showTeam = isOwner && !isNew && Boolean(team?.members);
  const goToCourses = () => navigate("/provider/cursos");
  const openWizard = (courseId = null) => navigate("/provider/cursos", { state: { wizard: { courseId } } });
  const providerName = user?.providerName ?? user?.providerAccess?.providerName;

  const header = (
    <SectionHeader
      title={providerName ? `Hola, ${providerName}` : "Panel de proveedor"}
      subtitle={`${user?.full_name || user?.name || "Tu cuenta"} · ${isOwner ? "jefe del proveedor" : "profesor"}`}
      actions={isNew ? undefined : <Button variant="primary" iconLeft={<Plus size={16} />} onClick={() => openWizard()}>Crear curso</Button>}
    />
  );

  if (courses === null && loadError) {
    return (
      <div className="provider-dashboard">
        {header}
        <LoadError title="No pudimos cargar tus cursos" description="Revisa tu conexión e inténtalo de nuevo. Lo que ya guardaste está a salvo." onRetry={() => { setLoadError(false); setAttempt((n) => n + 1); }} />
      </div>
    );
  }

  if (courses === null) {
    return (
      <div className="provider-dashboard">
        {header}
        <RowsSkeleton label="Cargando tu panel" />
      </div>
    );
  }

  return (
    <div className="provider-dashboard fade-in">
      {teamError && (
        <Alert variant="warning" icon={<TriangleAlert size={18} />} title="Se cargó solo una parte" className="provider-dashboard__partial">
          <span>El equipo no cargó. Tus cursos están al día.</span>
          <Button variant="secondary" size="sm" onClick={() => setTeamAttempt((n) => n + 1)}>Reintentar</Button>
        </Alert>
      )}
      {header}

      <div className="cursos-stats-grid">
        <StatCard label="Cursos totales" value={stats.total} />
        <StatCard label="Aprobados" value={stats.approved} />
        <StatCard label="En revisión" value={stats.inReview} />
        <StatCard label="Borradores o rechazados" value={stats.toFix} />
      </div>

      <div className={`provider-dashboard__grid${showTeam ? "" : " provider-dashboard__grid--single"}`}>
        <div className="provider-dashboard__col">
          {isNew ? (
            <div className="provider-panel provider-panel--start">
              <EmptyState
                icon={<Rocket size={24} />}
                title="Empieza aquí: crea tu primer curso"
                description="Son tres pasos y puedes guardarlo como borrador cuando quieras."
                action={<Button variant="primary" iconLeft={<Plus size={16} />} onClick={() => openWizard()}>Crear mi primer curso</Button>}
              />
            </div>
          ) : (
            <>
              <Panel title="Requiere tu atención">
                {needsAttention.length === 0 ? (
                  <EmptyState icon={<CircleCheck size={24} />} title="Todo al día" description="No hay cursos rechazados ni pendientes de envío." />
                ) : (
                  <ul className="provider-attention">
                    {needsAttention.map((course) => {
                      const rejected = course.review_status === "rejected";
                      return (
                        <li key={course.id}>
                          <CourseStatusBadge course={course} reviewMode />
                          <div className="provider-attention__main">
                            <span className="provider-row__title">{course.title}</span>
                            <span className="provider-row__meta">
                              {rejected
                                ? (course.review_notes ? `Motivo: ${course.review_notes}` : "Rechazado: corrígelo y vuelve a enviarlo.")
                                : "Aún no lo envías a revisión"}
                            </span>
                          </div>
                          <Button variant={rejected ? "primary" : "outline"} size="sm" onClick={() => openWizard(course.id)}>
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
                  {recent.map((course) => <CourseRow key={course.id} course={course} onOpen={goToCourses} />)}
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
          {STEPS.map(({ title, text, Icon }, index) => (
            <li key={title}>
              <span className="provider-how__number">{index + 1}</span>
              <Icon size={16} aria-hidden="true" />
              <strong>{title}</strong>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};

export default DashboardProveedor;
