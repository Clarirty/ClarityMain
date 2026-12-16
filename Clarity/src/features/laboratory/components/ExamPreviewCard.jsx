import React from 'react';
import { Avatar, Badge, Button, Card } from '@/components/ui';
import { Eye } from 'lucide-react';
import { plural } from '@/lib/plural';
import './ExamPreviewCard.css';

const STATUS_LABEL = { approved: 'Aprobado', draft: 'Borrador', pending: 'Pendiente' };

export function ExamPreviewCard({ exam, onOpen }) {
  return <Card className="exam-card-item">
    <div className="exam-card-header">
      <span className="badge-job-title">{exam.jobTitle}</span>
      <Badge variant={exam.status === 'approved' ? 'success' : 'warning'}>{STATUS_LABEL[exam.status] || exam.status}</Badge>
    </div>
    <div className="exam-card-user">
      <Avatar name={exam.user?.full_name || 'Usuario'} size="md" />
      <div className="user-meta">
        <strong>{exam.user?.full_name || 'Usuario asignado'}</strong>
        <span>{exam.user?.email || 'Sin correo'}</span>
        {exam.user?.companies?.name && <span className="user-company-badge">{exam.user.companies.name}</span>}
      </div>
    </div>
    <div className="exam-card-footer">
      <div className="exam-card-stats">
        <div className="stat-pill"><span>{plural(exam.totalQuestions, 'pregunta', 'preguntas')}</span></div>
        <div className="stat-pill"><span>{plural(exam.skillIds?.length || 0, 'habilidad', 'habilidades')}</span></div>
      </div>
      <Button variant="outline" size="sm" onClick={() => onOpen(exam)} iconLeft={<Eye size={15} />}>Ver ficha</Button>
    </div>
  </Card>;
}
