import React from "react";
import { Archive, Building2, CircleCheck, CircleX, Clock, FilePen, Globe, Send } from "lucide-react";
import { Badge } from "@/components/ui";
import { COURSE_STATUS, REVIEW_STATUS } from "../../constants/courseConfig";
import "./CourseStatusBadge.css";

const reviewLabel = (value) => REVIEW_STATUS.find((status) => status.value === value)?.label || value;

/**
 * Estado de un curso: texto, color e ícono (nunca solo color). En `reviewMode` (proveedor) manda la revisión;
 * un curso aprobado que ya está publicado dice hasta dónde llega (Público o Global).
 */
const describe = (course, reviewMode) => {
  if (reviewMode) {
    if (course.status === "archived") return { label: "Versión anterior", variant: "neutral", Icon: Archive };
    if (course.review_status === "rejected") return { label: reviewLabel("rejected"), variant: "danger", Icon: CircleX };
    if (course.review_status === "in_review") return { label: reviewLabel("in_review"), variant: "info", Icon: Clock };
    if (course.review_status === "approved") {
      if (course.status !== "published") return { label: reviewLabel("approved"), variant: "success", Icon: CircleCheck };
      if (course.visibility === "global") return { label: "Global", variant: "info", Icon: Globe };
      if (course.visibility === "public") return { label: "Público", variant: "primary", Icon: Building2 };
      return { label: reviewLabel("approved"), variant: "success", Icon: CircleCheck };
    }
    return { label: reviewLabel(course.review_status), variant: "neutral", Icon: FilePen };
  }
  if (course.status === "draft") return { label: "Borrador · Solo tú", variant: "neutral", Icon: FilePen };
  if (course.status === "archived") return { label: COURSE_STATUS.find((status) => status.value === "archived")?.label || "Anterior", variant: "neutral", Icon: Archive };
  if (course.status !== "published") return { label: "Público", variant: "warning", Icon: Send };
  return course.visibility === "global" ? { label: "Global", variant: "info", Icon: Globe } : { label: "Público", variant: "primary", Icon: Building2 };
};

const CourseStatusBadge = ({ course, reviewMode = false }) => {
  const { label, variant, Icon } = describe(course, reviewMode);
  return (
    <Badge variant={variant} className="course-status">
      <Icon size={12} aria-hidden="true" />
      {label}
    </Badge>
  );
};

export default CourseStatusBadge;
