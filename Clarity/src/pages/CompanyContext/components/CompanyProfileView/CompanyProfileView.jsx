import React from "react";
import { Briefcase, CircleDashed, Heart, Layers, MailPlus, Target, TrendingUp, Users } from "lucide-react";
import { Badge, InlineEmpty, StatCard } from "@/components/ui";
import { Skeleton } from "@/components/feedback";
import ProfileCard, { FactList } from "./ProfileCard";
import "./CompanyProfileView.css";

/** Perfil vacío: la pantalla siempre muestra su estructura completa, aunque todavía no haya datos. */
const EMPTY_PROFILE = {
  objectives: [],
  gaps: [],
  team: { size: null, areas: [], experience: null, digitalLevel: null },
  values: [],
  tools: [],
};

const Bullets = ({ items }) => (
  <ul className="profile-list">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

/** Qué se ve cuando un bloque no tiene datos: qué falta y qué agregar para completarlo. */
const Missing = ({ children }) => <InlineEmpty icon={<CircleDashed size={16} />}>{children}</InlineEmpty>;

/** Relleno de una tarjeta mientras carga. */
const ProfileSkeleton = () => (
  <div className="profile-skeleton">
    <Skeleton height="1em" />
    <Skeleton height="1em" width="70%" />
  </div>
);

const PENDING_TEXT = "Pendiente: se completará cuando la información de tu empresa esté organizada.";

/**
 * Secciones del panel. `column` decide si va en la columna principal o en la
 * lateral. Cada una trae `content` (con datos) y `missing` (qué decir cuando
 * no hay nada). Los datos sueltos que falten dentro de una sección los marca
 * `FactList`: "Pendiente" mientras la información no está organizada y "Sin
 * información" cuando de verdad no se dijo.
 */
function buildSections(profile, { pending }) {
  const { team } = profile;
  const missingLabel = pending ? "Pendiente" : "Sin información";

  return [
    {
      column: "main",
      icon: Target,
      title: "Objetivos de capacitación",
      hasData: profile.objectives.length,
      missing: "Falta información: indica qué quieren lograr con la capacitación, con metas o plazos si los tienen.",
      content: (
        <ol className="profile-objectives">
          {profile.objectives.map((objective) => (
            <li key={objective.text}>
              <span className="profile-objectives__text">{objective.text}</span>
              <span className="profile-objectives__meta">
                {[objective.target, objective.deadline].filter(Boolean).join(" · ") || "Sin meta ni plazo definidos"}
              </span>
            </li>
          ))}
        </ol>
      ),
    },
    {
      column: "main",
      icon: TrendingUp,
      title: "Brechas del equipo",
      hasData: profile.gaps.length,
      missing: "Falta información: describe las dificultades o brechas que ven hoy en el equipo.",
      content: <Bullets items={profile.gaps} />,
    },
    {
      column: "side",
      icon: Users,
      title: "Equipo",
      hasData: team.size || team.areas.length || team.experience || team.digitalLevel,
      missing: "Falta información: indica cuántas personas son, en qué áreas y qué experiencia tienen.",
      content: (
        <FactList
          facts={[
            { label: "Tamaño", value: team.size, missingLabel },
            { label: "Áreas", value: team.areas, missingLabel },
            { label: "Experiencia", value: team.experience, missingLabel },
            { label: "Manejo digital", value: team.digitalLevel, missingLabel },
          ]}
        />
      ),
    },
    {
      column: "side",
      icon: Heart,
      title: "Valores y cultura",
      hasData: profile.values.length,
      missing: "Falta información: describe los valores o la forma de trabajar de la empresa.",
      content: <Bullets items={profile.values} />,
    },
    {
      column: "side",
      icon: Layers,
      title: "Herramientas y sistemas",
      hasData: profile.tools.length,
      missing: "Falta información: menciona los sistemas y herramientas que usa el equipo.",
      content: <Bullets items={profile.tools} />,
    },
  ];
}

/**
 * Cifras de arriba. Las tres primeras son datos reales del sistema (personas
 * con acceso, cargos, invitaciones); los objetivos salen del perfil. Lo que no
 * se pudo calcular se muestra como "—".
 */
function statsFor(profile, overview, loading) {
  const value = (number) => (loading ? <Skeleton width={36} height={28} /> : number ?? "—");
  return [
    { label: "Personas con acceso", value: value(overview?.members), icon: <Users size={24} />, color: "primary" },
    { label: "Cargos registrados", value: value(overview?.positions), icon: <Briefcase size={24} />, color: "info" },
    { label: "Invitaciones pendientes", value: value(overview?.pendingInvitations), icon: <MailPlus size={24} />, color: "warning" },
    { label: "Objetivos definidos", value: loading ? value() : profile.objectives.length || "—", icon: <Target size={24} />, color: "success" },
  ];
}

/**
 * Panel de la empresa: cifras arriba, columna principal con objetivos y
 * brechas, y columna lateral con equipo, cultura y herramientas. El nombre, la
 * descripción y los datos de la empresa van en `CompanyHeader`. Siempre muestra
 * la estructura completa y nunca las respuestas sin procesar:
 * - con perfil: los datos; donde falta algo, qué falta y qué agregar;
 * - sin perfil pero con respuestas (todavía no se organizó): cada bloque dice
 *   "pendiente", y una línea de estado lo explica;
 * - sin `context` (cargando): la estructura se ve completa y los datos, como skeleton.
 */
const CompanyProfileView = ({ context }) => {
  const loading = !context;
  const hasAnswers = Object.values(context?.answers ?? {}).some((answer) => answer?.final);
  const pending = !loading && !context.profile && hasAnswers;
  const profile = context?.profile ?? EMPTY_PROFILE;
  const sections = buildSections(profile, { pending });
  const hasAnyData = loading || sections.some((section) => section.hasData);

  const renderSections = () => sections.map(({ icon, title, hasData, missing, content }, index) => (
        <ProfileCard key={title} icon={icon} title={title} className={`company-profile__section company-profile__section--${index}`}>
          {loading ? <ProfileSkeleton /> : hasData ? content : <Missing>{pending ? PENDING_TEXT : missing}</Missing>}
        </ProfileCard>
      ));

  return (
    <div className="company-profile">
      {(pending || !hasAnyData) && (
        <p className="company-profile__status">
          {pending ? (
            <>
              <Badge variant="info">Organizando información</Badge>
              <span>Cuando esté lista verás aquí los objetivos, el equipo y las herramientas.</span>
            </>
          ) : (
            <>
              <Badge variant="warning">Información incompleta</Badge>
              <span>Usa «Editar» para revisar tus respuestas y agregar más detalle.</span>
            </>
          )}
        </p>
      )}

      <div className="company-profile__stats">
        {statsFor(profile, context?.overview, loading).map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <div className="company-profile__grid">
        {renderSections()}
      </div>
    </div>
  );
};

export default CompanyProfileView;
