import React from "react";
import { BookOpen, Clock, User, ChevronRight } from "lucide-react";
import "./CourseCard.css";

const SKILL_TYPE_CONFIG = {
  soft: {
    label: "Habilidad Blanda",
    className: "badge--soft",
  },
  technical: {
    label: "Habilidad Técnica",
    className: "badge--technical",
  },
};

const LEVEL_COLOR = {
  Básico: "var(--cyan-700)",
  Intermedio: "var(--blue-600)",
  Avanzado: "var(--blue-700)",
  Experto: "var(--cyan-900)",
};

/**
 * CourseCard
 * Tarjeta individual de curso. Muestra nombre, tipo de habilidad,
 * nivel, instructor, progreso y lecciones completadas.
 */
const CourseCard = ({ course }) => {
  const skillConfig = SKILL_TYPE_CONFIG[course.skillType];
  const levelColor = LEVEL_COLOR[course.level] ?? "var(--ink-500)";
  const isInProgress = course.status === "in-progress";

  return (
    <div className={`course-card ${isInProgress ? "course-card--in-progress" : "course-card--not-started"}`}>
      <div className="course-card__header">
        <div className="course-card__badges">
          <span className={`skill-badge ${skillConfig.className}`}>
            {skillConfig.label}
          </span>
          <span className="level-badge" style={{ color: levelColor, borderColor: levelColor }}>
            {course.level}
          </span>
        </div>
        <div className="course-card__icon-wrapper">
          <BookOpen size={20} />
        </div>
      </div>

      <div className="course-card__body">
        <h3 className="course-card__title">{course.name}</h3>
        <p className="course-card__description">{course.description}</p>
      </div>

      <div className="course-card__meta">
        <span className="course-meta-item">
          <User size={13} />
          {course.instructor}
        </span>
        <span className="course-meta-item">
          <Clock size={13} />
          {course.duration}
        </span>
      </div>

      <div className="course-card__footer">
        <div className="progress-info">
          <span className="lessons-count">
            {course.completedLessons}/{course.totalLessons} lecciones
          </span>
          <span className="progress-percent">{course.progress}%</span>
        </div>
        <div className="progress-bar-track">
          <div
            className="progress-bar-fill"
            style={{ width: `${course.progress}%` }}
          />
        </div>
        <button className="course-card__cta">
          {isInProgress ? "Continuar" : "Comenzar"}
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};

export default CourseCard;
