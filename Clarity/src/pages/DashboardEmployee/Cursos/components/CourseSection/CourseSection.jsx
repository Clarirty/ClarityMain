import React from "react";
import CourseCard from "../CourseCard/CourseCard";
import "./CourseSection.css";

/**
 * CourseSection
 * Renderiza una sección de cursos con título, subtítulo y contador.
 * Muestra las tarjetas en un grid responsivo.
 *
 * @param {string}   title    - Título de la sección
 * @param {string}   subtitle - Descripción breve de la sección
 * @param {Course[]} courses  - Listado de cursos a mostrar
 * @param {React.ReactNode} icon - Ícono decorativo de la sección
 */
const CourseSection = ({ title, subtitle, courses, icon }) => {
  if (courses.length === 0) return null;

  return (
    <section className="course-section">
      <div className="course-section__header">
        <div className="course-section__title-group">
          <span className="course-section__icon">{icon}</span>
          <div>
            <h2 className="course-section__title">{title}</h2>
            <p className="course-section__subtitle">{subtitle}</p>
          </div>
        </div>
        <span className="course-section__count">{courses.length} cursos</span>
      </div>

      <div className="course-section__grid">
        {courses.map((course) => (
          <CourseCard key={course.id} course={course} />
        ))}
      </div>
    </section>
  );
};

export default CourseSection;
