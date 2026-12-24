import React from "react";
import { BookOpen } from "lucide-react";
import { Carousel, EmptyState } from "@/components/ui";
import { CourseCard } from "./CourseCard";
import CourseList from "./CourseList";
import "./CourseGrid.css";

/**
 * `courses` son las versiones representativas (una por curso); `familyOf(course)`
 * devuelve todas sus versiones. Las acciones del flujo de revisión y de versiones
 * se pasan tal cual a cada tarjeta.
 * layout="grid" o "list" (catálogo de quien administra) o "carousel" (lo que ve la
 * persona al explorar: una fila horizontal por sección, sin listas largas).
 * `renderAction(course)` añade una acción extra a cada tarjeta.
 */
const CourseGrid = ({ courses = [], onPreview, onEdit, onDelete, reviewMode = false, familyOf, renderAction, layout = "grid", label = "Cursos", emptyState = null, ownerName = null, ...reviewActions }) => {
  if (courses.length === 0) {
    return emptyState || (
      <EmptyState
        variant="soft"
        icon={<BookOpen size={32} />}
        title="Sin cursos en el catálogo"
        description="Cuando se publique el primer curso, lo verás aquí."
      />
    );
  }

  if (layout === "list") {
    return <CourseList courses={courses} familyOf={familyOf} onPreview={onPreview} onEdit={onEdit} onDelete={onDelete} reviewMode={reviewMode} ownerName={ownerName} {...reviewActions} />;
  }

  const cards = courses.map((course) => (
    <CourseCard
      key={course.id}
      course={course}
      family={familyOf?.(course)}
      onPreview={onPreview}
      onEdit={onEdit}
      onDelete={onDelete}
      reviewMode={reviewMode}
      ownerName={ownerName}
      action={renderAction?.(course)}
      {...reviewActions}
    />
  ));

  if (layout === "carousel") return <Carousel label={label} itemWidth={300}>{cards}</Carousel>;
  return <div className="course-grid">{cards}</div>;
};

export default CourseGrid;
