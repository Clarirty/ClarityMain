import React, { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import "./CourseActionsMenu.css";

/** «…» de un curso: un diálogo con todo lo que se puede hacer con él. */
const CourseActionsMenu = ({ items, title }) => {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <>
      <Button variant="ghost" size="sm" className="course-actions-trigger" aria-label={`Más acciones de ${title}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <MoreHorizontal size={16} aria-hidden="true" />
      </Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Acciones del curso" size="sm" footer={<Button variant="ghost" onClick={() => setOpen(false)}>Cerrar</Button>}>
        <p className="course-actions__course">{title}</p>
        <div className="course-actions" role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={`course-actions__item${item.danger ? " is-danger" : ""}`}
              disabled={item.disabled}
              title={item.title}
              onClick={() => { setOpen(false); item.onClick(); }}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
};

export default CourseActionsMenu;
