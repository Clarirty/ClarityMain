import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SectionBlock } from '@/components/layout';
import { Badge, Button, EmptyState } from '@/components/ui';
import { Alert, LoadingState, useToast } from '@/components/feedback';
import { Input } from '@/components/form';
import { BookOpen, Info, Search, SearchX } from 'lucide-react';
import { Carousel } from '@/components/ui';
import LearnerCourseCard from './components/LearnerCourseCard';
import CourseViewer from '@/features/courses/components/CourseViewer/CourseViewer';
import LearningContextPanel from './components/LearningContextPanel';
import { useLearningCatalog } from './hooks/useLearningCatalog';
import { completeLearningBlock, enrollInCourse, getLearningCourse, saveLearningPosition, submitLearningQuiz } from './services/coursesService';
import { notifyPractice } from '@/features/streak/services/streakService';
import '@/features/courses/components/CoursePublicationFields.css';
import './ExplorarCursos.css';

/** Sección del catálogo: título con línea y, si no hay cursos, qué falta para verlos. */
function LearningSection({ title, courses, emptyTitle, emptyDescription, action, children, className = '' }) {
  return <SectionBlock className={`learning-section ${className}`.trim()} title={title} action={action}>
    {courses.length > 0 ? children : <div className="learning-section__empty"><strong>{emptyTitle}</strong><span>{emptyDescription}</span></div>}
  </SectionBlock>;
}

/**
 * Cursos de la persona, en una sola página: arriba lo que está haciendo ("Continúa aprendiendo"), luego el buscador
 * y el catálogo por secciones (asignados por su diagnóstico, sugeridos por su empresa, su espacio personal y todos los
 * demás). Lo terminado queda al final, en "Completados".
 */
export default function ExplorarCursos({ basePath = '/employee' }) {
  const navigate = useNavigate();
  const data = useLearningCatalog();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [pendingCourse, setPendingCourse] = useState(null);
  const [actionError, setActionError] = useState('');
  const courses = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es');
    return data.courses
      .filter(course => [course.title, course.description, ...(course.competencies || [])].some(text => text?.toLocaleLowerCase('es').includes(query)))
      .map(course => ({ ...course, can_manage: false }));
  }, [data.courses, search]);
  // Cada curso aparece en una sola sección: los asignados por el diagnóstico van juntos (con su plazo); de los demás,
  // los empezados van arriba y los terminados al final; el resto se reparte por quién lo sugiere.
  const sections = useMemo(() => {
    // Asignados: refuerzos del diagnóstico y lo que asignó la empresa (obligatorio, no listado o desde Equipo).
    const assigned = courses.filter(course => course.opportunity?.is_reinforcement || ['diagnostic', 'company'].includes(course.opportunity?.enrollment_origin));
    const others = courses.filter(course => !assigned.includes(course));
    const enrolled = course => Boolean(course.opportunity?.enrollment_id);
    const done = course => course.opportunity?.relationship === 'completed';
    const continuing = others.filter(course => enrolled(course) && !done(course));
    const completed = others.filter(course => enrolled(course) && done(course));
    const rest = others.filter(course => !enrolled(course));
    const personal = rest.filter(course => course.opportunity?.matches_personal_goal);
    const featured = new Set(personal.map(course => course.id));
    return { continuing, assigned, personal, remaining: rest.filter(course => !featured.has(course.id)), completed };
  }, [courses]);
  const inProgress = data.courses.filter(course => course.opportunity?.enrollment_id && course.opportunity?.relationship !== 'completed').length;
  const finished = data.courses.filter(course => course.opportunity?.relationship === 'completed').length;

  async function preview(course) {
    if (pendingCourse) return;
    setPendingCourse(course.id); setActionError('');
    try { setSelected({ ...await getLearningCourse(course.id), opportunity: course.opportunity }); }
    catch (error) { setActionError(error.message); }
    finally { setPendingCourse(null); }
  }

  async function contextSaved({ content_gaps: gaps = [], ...saved }) {
    data.acceptContext(saved);
    toast.success('Guardamos tu plan. Tus sugerencias ya lo tienen en cuenta; puedes cambiarlo cuando quieras.');
    if (gaps.length) {
      const names = gaps.map(gap => gap.skill).join(', ');
      toast.info(`Aún no hay un curso para ${names}. Avisamos al equipo de Clarity y te lo asignaremos cuando esté disponible.`);
    }
    await data.reload();
  }

  const renderCard = (course, showReason = false) => <LearnerCourseCard key={course.id} course={course} onOpen={preview} busy={pendingCourse === course.id} showReason={showReason} />;
  const renderGrid = (items, showReason = false) => <div className="learning-grid">{items.map(course => renderCard(course, showReason))}</div>;
  const renderRow = items => <Carousel label="Todos los cursos disponibles" itemWidth={240}>{items.map(course => renderCard(course))}</Carousel>;
  const renderCompleted = items => <ul className="learning-done">{items.map(course => <li key={course.id} className="learning-done__row">
    <div><strong>{course.title}</strong>{course.competencies?.[0] && <span>{course.competencies[0]}</span>}</div>
    <Badge variant="success">Completado</Badge>
    <Button size="sm" variant="ghost" onClick={() => preview(course)} disabled={Boolean(pendingCourse)} aria-label={`Repasar ${course.title}`}>Repasar</Button>
  </li>)}</ul>;

  if (selected) {
    const enrollmentId = selected.opportunity?.enrollment_id;
    // Sin inscripción es solo una vista previa del curso: no hay avance que registrar.
    const study = enrollmentId ? {
      // El estado del curso abierto se actualiza con lo que responde el servidor; el catálogo se recarga al salir.
      onCompleteBlock: async (blockId, nextBlockId) => {
        const saved = await completeLearningBlock(enrollmentId, blockId, data.learner, nextBlockId);
        setSelected(current => current ? { ...current, opportunity: { ...current.opportunity, progress: saved.progress, enrollment_status: saved.status } } : current);
        notifyPractice(); // avanzar en un curso cuenta para la racha
        return saved;
      },
      onSubmitQuiz: async (blockId, answers) => {
        const result = await submitLearningQuiz(enrollmentId, blockId, answers, data.learner);
        if (result?.passed) notifyPractice();
        return result;
      },
      onPosition: async blockId => {
        const saved = await saveLearningPosition(enrollmentId, blockId, data.learner);
        setSelected(current => current ? { ...current, opportunity: { ...current.opportunity, progress: saved.progress, enrollment_status: saved.status } } : current);
        return saved;
      },
    } : {};
    const startCourse = async () => {
      if (pendingCourse) return;
      setPendingCourse(selected.id);
      try {
        const saved = await enrollInCourse(selected.id, data.learner);
        setSelected(current => current ? { ...current, opportunity: { ...current.opportunity, enrollment_id: saved.id, enrollment_status: saved.status, progress: saved.progress } } : current);
        await data.reload();
      } catch (error) {
        toast.error(error.message || 'No pudimos iniciar el curso. Inténtalo de nuevo.');
      } finally {
        setPendingCourse(null);
      }
    };
    const leave = async () => { if (enrollmentId) await data.reload(); setSelected(null); };
    return <CourseViewer key={`${selected.id}:${enrollmentId || 'preview'}`} course={selected} onBack={leave} onGoHome={() => navigate(`${basePath}/dashboard`)} onStartCourse={enrollmentId ? undefined : startCourse} isStartingCourse={pendingCourse === selected.id} learningProgress={selected.opportunity?.progress} {...study} />;
  }
  return <div className="learning-explore" aria-busy={data.loading}>
    <header className="learning-explore__head">
      <h1>Cursos</h1>
      <p>{data.hasLoaded && (inProgress > 0 || finished > 0) ? `${inProgress} en curso · ${finished} ${finished === 1 ? 'completado' : 'completados'}` : 'Retoma lo que empezaste y encuentra tu próximo curso.'}</p>
    </header>
    {!data.hasLoaded ? data.error ? <EmptyState icon={<Info size={32} />} title="Estamos preparando tu aprendizaje" description={data.error.message} action={<Button variant="outline" onClick={() => data.reload()}>Reintentar</Button>} /> : <LoadingState label="Cargando tus cursos y objetivos…" /> : <>
      {data.error && <Alert variant="danger" icon={<Info size={18} />}>{data.error.message}<Button variant="ghost" onClick={() => data.reload()}>Reintentar</Button></Alert>}
      {actionError && <Alert variant="danger" icon={<Info size={18} />}>{actionError}</Alert>}
      {!search && sections.continuing.length > 0 && <LearningSection className="learning-section--continue" title="Continúa aprendiendo" courses={sections.continuing}>{renderGrid(sections.continuing)}</LearningSection>}
      <div className="learning-explore__search"><Input id="learning-course-search" aria-label="Buscar cursos" placeholder="Título, tema o competencia" iconLeft={<Search size={16} aria-hidden="true" />} value={search} onChange={event => setSearch(event.target.value)} /></div>
      {search ? courses.length ? <LearningSection title="Resultados" courses={courses} action={<span className="learning-section__count">{courses.length}</span>}>{renderGrid(courses, true)}</LearningSection> : <EmptyState variant="soft" icon={<SearchX size={28} />} title="No encontramos cursos con esa búsqueda" description="Prueba otro término para seguir explorando." action={<Button variant="outline" onClick={() => setSearch('')}>Limpiar búsqueda</Button>} /> : <>
        <LearningSection title="Asignados para ti" courses={sections.assigned} emptyTitle="No tienes cursos obligatorios ahora" emptyDescription="Cuando tu empresa o tu diagnóstico te asignen un curso, aparecerá aquí.">{renderGrid(sections.assigned, true)}</LearningSection>
        <LearningContextPanel key={`${data.learner?.user_id}:${data.learner?.company_id}:${data.context?.version || 0}`} learner={data.learner} context={data.context} taxonomy={data.taxonomy} onSaved={contextSaved} onReload={() => data.reload()} />
        <LearningSection title="Tu espacio personal" courses={sections.personal} emptyTitle={data.context ? 'Aún no hay cursos para esa meta' : 'Tu espacio personal está listo para empezar'} emptyDescription={data.context ? 'Prueba elegir otras áreas en tu plan personal para afinar las sugerencias.' : 'Cuéntanos en tu plan personal qué te gustaría aprender, como Excel, liderazgo o manejo de equipos.'}>{renderGrid(sections.personal, true)}</LearningSection>
        {sections.remaining.length > 0 && <LearningSection title="Todos los cursos disponibles" courses={sections.remaining}>{renderRow(sections.remaining)}</LearningSection>}
        {sections.completed.length > 0 && <LearningSection className="learning-section--completed" title="Completados" courses={sections.completed} action={<span className="learning-section__count">{sections.completed.length}</span>}>{renderCompleted(sections.completed)}</LearningSection>}
        {!courses.length && <EmptyState variant="soft" icon={<BookOpen size={28} />} title="Tu catálogo está listo para empezar" description="Cuando haya cursos publicados para tu organización, los encontrarás aquí." />}
      </>}
    </>}
  </div>;
}
