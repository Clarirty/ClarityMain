import React from "react";
import { Button, DataTable } from "@/components/ui";
import { versionLabel } from "../../utils/courseVersions";
import CourseActionsMenu from "../CourseActionsMenu/CourseActionsMenu";
import CourseStatusBadge from "../CourseStatusBadge/CourseStatusBadge";
import { courseCardModel } from "./courseCardModel";
import "./CourseList.css";

const CourseRow = ({ course, family, canCreateVersion, currentReviewerId, reviewMode, ownerName, handlers }) => {
  const { versionCount, primary, primaryIsMain, menuItems, blocks, duration, topic, ownerLabel, showStatus } =
    courseCardModel(course, { family, canCreateVersion, currentReviewerId, reviewMode, handlers });
  return (
    <tr>
      <th scope="row">
        <span className="course-list__title">{course.title}</span>
        <span className="course-list__sub">{[topic, versionCount > 1 ? versionLabel(course) : null].filter(Boolean).join(" · ")}</span>
        {course.review_status === "rejected" && course.review_notes && <span className="course-list__sub course-list__sub--danger">{course.review_notes}</span>}
      </th>
      <td>{showStatus && <CourseStatusBadge course={course} reviewMode={reviewMode} />}</td>
      <td className="course-list__num course-list__blocks">{blocks}</td>
      <td className="course-list__num course-list__optional">{duration || "—"}</td>
      <td className="course-list__optional">{ownerLabel ?? ownerName ?? "—"}</td>
      <td className="col-actions">
        <div className="course-list__actions">
          {primary && (
            <Button variant={primaryIsMain ? "primary" : "outline"} size="sm" disabled={primary.disabled} title={primary.title} onClick={primary.onClick}>
              {primary.id === "preview" ? "Vista previa" : primary.label}
            </Button>
          )}
          <CourseActionsMenu items={menuItems} title={course.title} />
        </div>
      </td>
    </tr>
  );
};

/** El catálogo como tabla: las mismas reglas de acciones que las tarjetas. */
const CourseList = ({ courses, familyOf, canCreateVersion, currentReviewerId, reviewMode, ownerName, ...handlers }) => (
  <div className="course-list">
    <DataTable>
      <thead>
        <tr>
          <th scope="col">Curso</th>
          <th scope="col">Estado</th>
          <th scope="col" className="course-list__num course-list__blocks">Bloques</th>
          <th scope="col" className="course-list__num course-list__optional">Duración</th>
          <th scope="col" className="course-list__optional">Origen</th>
          <th scope="col" className="col-actions">Acciones</th>
        </tr>
      </thead>
      <tbody>
        {courses.map((course) => (
          <CourseRow
            key={course.id}
            course={course}
            family={familyOf?.(course)}
            canCreateVersion={canCreateVersion}
            currentReviewerId={currentReviewerId}
            reviewMode={reviewMode}
            ownerName={ownerName}
            handlers={handlers}
          />
        ))}
      </tbody>
    </DataTable>
  </div>
);

export default CourseList;
