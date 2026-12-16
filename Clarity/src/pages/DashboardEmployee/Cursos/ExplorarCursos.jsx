import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SectionHeader } from '@/components/layout';
import { Button, EmptyState } from '@/components/ui';
import { Alert, LoadingState, useToast } from '@/components/feedback';
import { Input } from '@/components/form';
import { BookOpen, Building2, CheckCircle2, ClipboardCheck, Info, PlayCircle, SearchX, Sparkles } from 'lucide-react';
import CourseGrid from '@/features/courses/components/CourseGrid/CourseGrid';
import CourseViewer from '@/features/courses/components/CourseViewer/CourseViewer';
import LearningContextPanel from './components/LearningContextPanel';
import { useLearningCatalog } from './hooks/useLearningCatalog';
import { completeLearningBlock, enrollInCourse, getLearningCourse, saveLearningPosition, submitLearningQuiz } from './services/coursesService';
import { notifyPractice } from '@/features/streak/services/streakService';
import '@/features/courses/components/CoursePublicationFields.css';
import './ExplorarCursos.css';

function LearningSection({ icon, title, description, courses, emptyTitle, emptyDescription, children, className = '' }) {
  return <section className={`learning-section ${className}`.trim()}>
    <header className="learning-section__header">
      <span className="learning-section__icon" aria-hidden="true">{icon}</span>
      <div><h2>{title}</h2><p>{description}</p></div>
      {courses.length > 0 && <span className="learning-section__count">{courses.length}</span>}
    </header>
    {courses.length > 0 ? children : <EmptyState variant="soft" icon={icon} title={emptyTitle} description={emptyDescription} />}
  </section>;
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
    const company = rest.filter(course => course.opportunity?.organization_suggested);
    const personal = rest.filter(course => !company.includes(course) && course.opportunity?.matches_personal_goal);
    const featured = new Set([...company, ...personal].map(course => course.id));
    return { continuing, assigned, company, personal, remaining: rest.filter(course => !featured.has(course.id)), completed };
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

  async function enroll(course) {
    if (pendingCourse) return;
    setPendingCourse(course.id); setActionError('');
    try {
      await enrollInCourse(course.id, data.learner);
      toast.success('Listo, te inscribiste. Lo encuentras arriba, en Continúa aprendiendo.');
      await data.reload();
    } catch (error) { setActionError(error.message); }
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

  const renderAction = course => course.opportunity?.enrollment_id
    ? <span className={`learning-explore__enrolled${course.opportunity.relationship === 'completed' ? ' is-completed' : ''}`}>{course.opportunity.relationship === 'completed' ? 'Completado' : course.opportunity.progress_percent ? `Retomar · ${course.opportunity.progress_percent}%` : 'Inscrito'}</span>
    : <Button size="sm" variant="outline" onClick={() => enroll(course)} disabled={Boolean(pendingCourse)} loading={pendingCourse === course.id}>Inscribirme</Button>;
  const renderGrid = (items, label) => <CourseGrid layout="carousel" label={label} courses={items} onPreview={preview} renderAction={renderAction} />;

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
    <SectionHeader title="Cursos" subtitle="Retoma lo que empezaste y encuentra tu próximo curso." actions={data.hasLoaded && (inProgress > 0 || finished > 0) ? <div className="learning-explore__stats" aria-label="Tu avance"><span><b>{inProgress}</b> en curso</span><span><b>{finished}</b> {finished === 1 ? 'completado' : 'completados'}</span></div> : null} />
    {!data.hasLoaded ? data.error ? <EmptyState icon={<Info size={32} />} title="Estamos preparando tu aprendizaje" description={data.error.message} action={<Button variant="outline" onClick={() => data.reload()}>Reintentar</Button>} /> : <LoadingState label="Cargando tus cursos y objetivos…" /> : <>
      {data.error && <Alert variant="danger" icon={<Info size={18} />}>{data.error.message}<Button variant="ghost" onClick={() => data.reload()}>Reintentar</Button></Alert>}
      {actionError && <Alert variant="danger" icon={<Info size={18} />}>{actionError}</Alert>}
      {!search && sections.continuing.length > 0 && <LearningSection className="learning-section--continue" icon={<PlayCircle size={19} />} title="Continúa aprendiendo" description="Los cursos que empezaste, en el punto donde los dejaste." courses={sections.continuing}>{renderGrid(sections.continuing, 'Cursos que estás haciendo')}</LearningSection>}
      <Input id="learning-course-search" label="Buscar cursos" placeholder="Título, tema o competencia" value={search} onChange={event => setSearch(event.target.value)} />
      {search ? courses.length ? <section className="learning-section learning-section--results"><header className="learning-section__header"><span className="learning-section__icon" aria-hidden="true"><SearchX size={19} /></span><div><h2>Resultados</h2><p>Coincidencias para “{search.trim()}”.</p></div></header>{renderGrid(courses, 'Resultados de la búsqueda')}</section> : <EmptyState variant="soft" icon={<SearchX size={28} />} title="No encontramos cursos con esa búsqueda" description="Prueba otro término para seguir explorando." action={<Button variant="outline" onClick={() => setSearch('')}>Limpiar búsqueda</Button>} /> : <>
        <LearningSection icon={<ClipboardCheck size={19} />} title="Asignados para ti" description="Cursos que debes completar: los que refuerzan una competencia de tu diagnóstico y los que tu empresa te asignó." courses={sections.assigned} emptyTitle="No tienes cursos obligatorios ahora" emptyDescription={data.role_evidence_available ? 'Tu plan está al día con la evidencia diagnóstica disponible.' : 'Tu empresa aún no ha conectado perfiles y resultados diagnósticos; no asignamos cursos por suposición.'}>{renderGrid(sections.assigned, 'Cursos asignados por tu diagnóstico')}</LearningSection>
        <LearningSection icon={<Building2 size={19} />} title="Sugeridos por tu empresa" description="Ideas de desarrollo que tu organización propone para fortalecer el trabajo diario." courses={sections.company} emptyTitle="Aún no hay sugerencias de tu empresa" emptyDescription="Cuando tu empresa defina sus prioridades de desarrollo, aparecerán aquí sin convertirse en una obligación.">{renderGrid(sections.company, 'Cursos sugeridos por tu empresa')}</LearningSection>
        <LearningContextPanel key={`${data.learner?.user_id}:${data.learner?.company_id}:${data.context?.version || 0}`} learner={data.learner} context={data.context} taxonomy={data.taxonomy} onSaved={contextSaved} onReload={() => data.reload()} />
        <LearningSection icon={<Sparkles size={19} />} title="Tu espacio personal" description="Cursos relacionados con las metas que compartiste para tu propio crecimiento." courses={sections.personal} emptyTitle={data.context ? 'Aún no hay cursos para esa meta' : 'Tu espacio personal está listo para empezar'} emptyDescription={data.context ? 'Prueba elegir otras áreas en tu plan personal para afinar las sugerencias.' : 'Cuéntanos en tu plan personal qué te gustaría aprender, como Excel, liderazgo o manejo de equipos.'}>{renderGrid(sections.personal, 'Cursos de tu espacio personal')}</LearningSection>
        {sections.remaining.length > 0 && <LearningSection icon={<BookOpen size={19} />} title="Todos los cursos disponibles" description="Formación disponible para explorar a tu ritmo." courses={sections.remaining}>{renderGrid(sections.remaining, 'Todos los cursos disponibles')}</LearningSection>}
        {sections.completed.length > 0 && <LearningSection className="learning-section--completed" icon={<CheckCircle2 size={19} />} title="Completados" description="Puedes volver a repasarlos cuando quieras." courses={sections.completed}>{renderGrid(sections.completed, 'Cursos completados')}</LearningSection>}
        {!courses.length && <EmptyState variant="soft" icon={<BookOpen size={28} />} title="Tu catálogo está listo para empezar" description="Cuando haya cursos publicados para tu organización, los encontrarás aquí." />}
      </>}
    </>}
  </div>;
}
