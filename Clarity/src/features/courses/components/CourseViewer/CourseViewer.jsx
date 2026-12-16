import React, { useState, useMemo, useEffect, useRef } from "react";
import { Clock, BookOpen, ArrowLeft, CheckCircle2, PartyPopper, House } from "lucide-react";
import { Button } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";

// Sub-componentes modularizados
import LessonPlayer from "./subcomponents/LessonPlayer";
import CourseIndex  from "./subcomponents/CourseIndex";

import "./CourseViewer.css";

/**
 * CourseViewer — Orquestador de la vista profesional de reproducción de cursos.
 * Muestra el reproductor de lecciones y el índice lateral interactivo.
 *
 * Dos modos. Vista previa (quien crea o revisa el curso): sin avance guardado, todo se marca aquí. Estudio
 * (con `onCompleteBlock`): el servidor registra cada bloque, califica los quizzes y decide si el curso está completo.
 *
 * @param {Object} course    - Objeto con la información del curso y sus bloques de contenido
 * @param {Function} onBack  - Callback para salir del reproductor y volver al catálogo
 * @param {Object} learningProgress  - Avance ya registrado: { completed_block_ids, last_block_id }
 * @param {Function} onCompleteBlock - async (blockKey, nextBlockKey): el servidor registra el bloque y recuerda
 *                                     el módulo siguiente (lanza si no se puede completar)
 * @param {Function} onSubmitQuiz    - async (blockKey, respuestas): el servidor califica el quiz
 * @param {Function} onPosition      - async (blockKey): recuerda en qué módulo va (para retomar)
 */
const confettiColors = ["#1d4ed8", "#21bd68", "#f4b740", "#e65b85", "#7959d9"];
const blockKey = (block, index) => String(block?.id ?? index);
const nextUnlockedIndex = (blocks, completedIds) => {
  const firstIncomplete = blocks.findIndex((block, index) => !completedIds.has(blockKey(block, index)));
  return firstIncomplete < 0 ? blocks.length - 1 : firstIncomplete;
};

const CourseViewer = ({ course, onBack, onGoHome, onStartCourse, isStartingCourse = false, learningProgress, onCompleteBlock, onSubmitQuiz, onPosition }) => {
  const toast = useToast();
  // 1. Preparar bloques ordenados
  const blocks = useMemo(() => 
    [...(course?.content_blocks || [])].sort((a, b) => a.order - b.order),
    [course]
  );

  // 2. Estado de navegación
  const savedLastId = learningProgress?.last_block_id;
  const savedCompletedIds = new Set((learningProgress?.completed_block_ids || []).map(String));
  const savedIndex = Math.max(0, blocks.findIndex((block, index) => blockKey(block, index) === String(savedLastId)));
  const initialIndex = onCompleteBlock ? Math.min(savedIndex, nextUnlockedIndex(blocks, savedCompletedIds)) : savedIndex;
  const [activeBlockId, setActiveBlockId] = useState(() => blocks[initialIndex]?.id ?? initialIndex);
  const [completedBlockIds, setCompletedBlockIds] = useState(() => savedCompletedIds);
  const [showCompletion, setShowCompletion] = useState(false);
  const completionRef = useRef(null);
  // Un solo cambio de módulo a la vez: un doble clic en «Siguiente» no registra el mismo módulo dos veces.
  const { run, busy: isSavingProgress } = useInFlight();

  useEffect(() => {
    if (showCompletion) completionRef.current?.focus();
  }, [showCompletion]);

  if (!course) return null;

  // 3. Datos derivados para los sub-componentes
  const activeIndex = blocks.findIndex((b, idx) => (b.id !== undefined ? b.id === activeBlockId : idx === activeBlockId));
  const currentIdx = activeIndex !== -1 ? activeIndex : 0;
  const activeBlock = blocks[currentIdx] || blocks[0];
  const learnerPreview = Boolean(onStartCourse && !onCompleteBlock);
  const unlockedIndex = learnerPreview ? 0 : onCompleteBlock ? nextUnlockedIndex(blocks, completedBlockIds) : blocks.length - 1;

  // Guarda el punto de lectura antes de mostrar otro módulo.
  const rememberPosition = async (index) => {
    if (!onPosition) return true;
    try {
      await onPosition(blockKey(blocks[index], index));
      return true;
    } catch (cause) {
      toast.error(cause.message || "No pudimos guardar dónde vas. Inténtalo de nuevo.");
      return false;
    }
  };

  // 4. Handlers de navegación
  const handleNext = () => run(async () => {
    const key = blockKey(activeBlock, currentIdx);
    const nextIndex = Math.min(currentIdx + 1, blocks.length - 1);
    const registersNow = Boolean(onCompleteBlock) && !completedBlockIds.has(key);
    let saved;
    if (registersNow) {
      try {
        saved = await onCompleteBlock(key, blockKey(blocks[nextIndex], nextIndex));
      } catch (cause) {
        // El servidor decide si el módulo se puede dar por completado (tiempo mínimo, evaluación aprobada).
        toast.error(cause.message || "No pudimos guardar tu avance. Inténtalo de nuevo.");
        return;
      }
    }
    if (!registersNow && !(await rememberPosition(nextIndex))) return;
    setCompletedBlockIds(new Set(saved?.progress?.completed_block_ids?.map(String) || [...completedBlockIds, key]));
    if (currentIdx === blocks.length - 1 && saved?.status === "completed") {
      setShowCompletion(true);
      return;
    }
    if (currentIdx < blocks.length - 1) {
      const nextBlock = blocks[nextIndex];
      setActiveBlockId(nextBlock?.id !== undefined ? nextBlock.id : nextIndex);
    }
  }, "move");

  const handlePrev = () => run(async () => {
    if (currentIdx > 0) {
      if (!(await rememberPosition(currentIdx - 1))) return;
      const prevBlock = blocks[currentIdx - 1];
      setActiveBlockId(prevBlock?.id !== undefined ? prevBlock.id : currentIdx - 1);
    }
  }, "move");

  const handleSelectBlock = index => run(async () => {
    if (index > unlockedIndex || index === currentIdx) return;
    if (!(await rememberPosition(index))) return;
    setActiveBlockId(blocks[index]?.id ?? index);
  }, "move");

  return (
    <div className="course-viewer-view fade-in">
      
      {/* Encabezado limpio y compacto del curso */}
      <div className="course-viewer-header-card">
        <div className="course-viewer-header-top">
          <Button
            variant="ghost"
            size="sm"
            iconLeft={<ArrowLeft size={16} />}
            onClick={onBack}
            disabled={isSavingProgress || isStartingCourse}
            className="btn-back-catalog"
          >
            Volver al catálogo
          </Button>

          <div className="course-viewer-header-stats">
            <span className="meta-stat-pill">
              <Clock size={14} /> {course.duration_hours || 0}h total
            </span>
            <span className="meta-stat-pill">
              <BookOpen size={14} /> {blocks.length} módulos
            </span>
          </div>
        </div>

        <div className="course-viewer-header-main">
          <h1 className="course-viewer-title" title={course.title}>
            {course.title}
          </h1>
          {course.description && (
            <p className="course-viewer-subtitle">
              {course.description}
            </p>
          )}
        </div>
          {course.opportunity?.enrollment_status === 'completed' && <span className="course-viewer-completed"><CheckCircle2 size={16} /> Curso completado</span>}
      </div>

      <div className="course-viewer-view__layout">
        
        {/* ZONA PRINCIPAL: REPRODUCTOR / CONTENIDO */}
        <main className="course-viewer-view__main">
          {learnerPreview ? <section className="course-completion course-completion--start">
            <span className="course-completion__icon" aria-hidden="true"><BookOpen size={36} /></span>
            <h2>Comienza este curso</h2>
            <p>Inscríbete para guardar tu avance y desbloquear los módulos uno a uno.</p>
            <Button variant="primary" size="lg" onClick={onStartCourse} loading={isStartingCourse}>Inscribirme y comenzar</Button>
          </section> : showCompletion ? <section className="course-completion" ref={completionRef} tabIndex={-1} aria-labelledby="course-completion-title">
            <div className="course-completion__confetti" aria-hidden="true">
              {Array.from({ length: 28 }, (_, index) => <span key={index} style={{ left: `${5 + (index * 37) % 90}%`, backgroundColor: confettiColors[index % confettiColors.length], animationDelay: `${(index * 73) % 700}ms` }} />)}
            </div>
            <span className="course-completion__icon" aria-hidden="true"><PartyPopper size={36} /></span>
            <p className="course-completion__eyebrow">Progreso completado · 100 %</p>
            <h2 id="course-completion-title">¡Curso completado!</h2>
            <p>Terminaste todos los módulos de {course.title}. Tu avance quedó guardado.</p>
            {onGoHome && <Button variant="primary" size="lg" iconLeft={<House size={18} />} onClick={onGoHome}>Volver a Inicio</Button>}
          </section> : <LessonPlayer
            activeBlock={activeBlock}
            activeIndex={currentIdx}
            totalBlocks={blocks.length}
            onNext={handleNext}
            onPrev={handlePrev}
            isSavingProgress={isSavingProgress}
            onSubmitQuiz={onSubmitQuiz ? answers => onSubmitQuiz(blockKey(activeBlock, currentIdx), answers) : undefined}
            isActiveBlockCompleted={completedBlockIds.has(blockKey(activeBlock, currentIdx))}
          />}
        </main>

        {/* SIDEBAR: ÍNDICE DE CONTENIDOS */}
        <CourseIndex 
          blocks={blocks}
          activeBlockId={activeBlockId}
          onSelectBlock={handleSelectBlock}
          activeIndex={activeIndex}
          competencies={course.competencies}
          completedBlockIds={completedBlockIds}
          unlockedIndex={unlockedIndex}
          isSavingProgress={isSavingProgress}
        />

      </div>
    </div>
  );
};

export default CourseViewer;
