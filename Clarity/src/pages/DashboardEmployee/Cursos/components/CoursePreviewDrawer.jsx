import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { Badge, Button, SlideOver } from '@/components/ui';
import { formatHours } from './courseHours';

const KIND = { rich_text: 'Lección', text: 'Lección', lesson: 'Lección', video: 'Video', quiz: 'Quiz' };

/** Vista del curso antes de inscribirse: de qué trata, qué trae y el botón para empezarlo. */
export default function CoursePreviewDrawer({ course, onClose, onStart, busy = false }) {
  if (!course) return null;
  const blocks = [...(course.content_blocks || [])].sort((a, b) => a.order - b.order);
  const meta = [course.competencies?.[0], formatHours(course.duration_hours)].filter(Boolean).join(' · ');
  return (
    <SlideOver
      isOpen
      onClose={onClose}
      title={course.title}
      footer={<>
        <Button variant="outline" onClick={onClose}>Cerrar</Button>
        <Button onClick={onStart} loading={busy}>Empezar curso</Button>
      </>}
    >
      <div className="course-peek">
        <div className="course-peek__cover">
          {course.thumbnail_url ? <img src={course.thumbnail_url} alt="" /> : <ImageIcon size={22} aria-hidden="true" />}
        </div>
        <div className="course-peek__meta">
          <Badge variant="neutral">Nuevo</Badge>
          {meta && <span>{meta}</span>}
        </div>
        {course.description && <p className="course-peek__text">{course.description}</p>}
        {blocks.length > 0 && (
          <ol className="course-peek__list">
            {blocks.map((block, index) => (
              <li key={block.id ?? index}>
                <span>{index + 1}. {block.title || KIND[block.type] || 'Módulo'}</span>
                {KIND[block.type] && <small>{KIND[block.type]}</small>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </SlideOver>
  );
}
