import React, { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { BookOpen, ArrowLeft, CheckCircle2, House, PanelLeft, ListTree, X, Monitor, Smartphone } from "lucide-react";
import { Badge, Button } from "@/components/ui";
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
 * @param {boolean} preview          - Vista previa desde el asistente: etiqueta, ancho móvil/escritorio y cierre con Esc
 */
const blockKey = (block, index) => String(block?.id ?? index);
const nextUnlockedIndex = (blocks, completedIds) => {
  const firstIncomplete = blocks.findIndex((block, index) => !completedIds.has(blockKey(block, index)));
  return firstIncomplete < 0 ? blocks.length - 1 : firstIncomplete;
};

const CourseViewer = ({ course, onBack, onGoHome, onStartCourse, isStartingCourse = false, learningProgress, onCompleteBlock, onSubmitQuiz, onPosition, preview = false }) => {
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

  // Pantalla completa: el índice abierto de entrada en escritorio y cerrado en el teléfono (allí es un cajón).
  const [indexOpen, setIndexOpen] = useState(() => typeof window === "undefined" || !window.matchMedia?.("(max-width: 1023px)").matches);
  // Bloqueo de scroll compartido con los diálogos y foco atrapado dentro del visor.
  const playerRef = useDialog(Boolean(course), onBack, { closeOnEscape: false });
  // Cada módulo empieza desde arriba.
  const mainRef = useRef(null);
  useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [activeBlockId]);

  const [device, setDevice] = useState("desktop");
  useEffect(() => {
    if (!preview) return undefined;
    const close = event => { if (event.key === "Escape") onBack(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [preview, onBack]);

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
    // Al repasar un curso ya completado, «Completar curso» vuelve al catálogo.
    if (!registersNow && currentIdx === blocks.length - 1 && course.opportunity?.enrollment_status === "completed") {
      onBack();
      return;
    }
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

  const completedCount = blocks.filter((block, index) => completedBlockIds.has(blockKey(block, index))).length;
  const percent = blocks.length ? Math.round((completedCount / blocks.length) * 100) : 0;
  const quizCount = blocks.filter(block => block.type === "quiz").length;
  const closeIndexOnPhone = () => { if (window.matchMedia?.("(max-width: 1023px)").matches) setIndexOpen(false); };

  return createPortal(
    <div ref={playerRef} tabIndex={-1} className={`course-player${indexOpen ? " course-player--index-open" : ""}${preview && device === "mobile" ? " course-player--phone" : ""}`} data-ui="app" role="region" aria-label={`Curso: ${course.title}`}>
      <header className="course-player__bar">
        <button type="button" className="course-player__icon-btn" onClick={onBack} disabled={isSavingProgress || isStartingCourse} aria-label={preview ? "Cerrar vista previa" : "Volver al catálogo"} title={preview ? "Cerrar vista previa" : "Volver al catálogo"}>
          {preview ? <X size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}
        </button>
        <button type="button" className="course-player__icon-btn" onClick={() => setIndexOpen(open => !open)} aria-expanded={indexOpen} aria-controls="course-player-index" aria-label={indexOpen ? "Ocultar índice" : "Mostrar índice"} title={indexOpen ? "Ocultar índice" : "Mostrar índice"}>
          <PanelLeft size={18} aria-hidden="true" className="course-player__icon--wide" />
          <ListTree size={18} aria-hidden="true" className="course-player__icon--narrow" />
        </button>
        {preview && <span className="course-player__preview-chip">Vista previa</span>}
        <h1 className="course-player__title" title={course.title}>{course.title || "Curso sin título"}</h1>
        {course.opportunity?.enrollment_status === 'completed' && <span className="course-viewer-completed"><CheckCircle2 size={14} aria-hidden="true" /> Completado</span>}
        <div className="course-player__progress" role="progressbar" aria-label="Avance del curso" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div className="course-player__progress-track"><div className="course-index__progress-fill" style={{ width: `${blocks.length ? (completedCount / blocks.length) * 100 : 0}%` }} /></div>
          <span>{preview ? `${currentIdx + 1} de ${blocks.length}` : `${percent} %`}</span>
        </div>
        {preview && <div className="course-player__devices" role="group" aria-label="Tamaño de la vista previa">
          <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}><Monitor size={14} aria-hidden="true" />Escritorio</button>
          <button type="button" aria-pressed={device === "mobile"} onClick={() => { setDevice("mobile"); setIndexOpen(false); }}><Smartphone size={14} aria-hidden="true" />Móvil</button>
        </div>}
      </header>

      <div className="course-player__body">
        <div className="course-player__index" id="course-player-index" hidden={!indexOpen} onClick={event => { if (event.target.closest(".course-index__item")) closeIndexOnPhone(); }}>
          <div className="course-player__index-head">
            <h2>Índice</h2>
            <button type="button" className="course-player__icon-btn" onClick={() => setIndexOpen(false)} aria-label="Cerrar el índice"><X size={18} aria-hidden="true" /></button>
          </div>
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
        {indexOpen && <button type="button" className="course-player__scrim" aria-label="Cerrar índice" tabIndex={-1} onClick={() => setIndexOpen(false)} />}

        <main className="course-player__main" ref={mainRef}>
          <div className="course-player__column">
            {preview && <p className="course-player__preview-note">Así lo ve el estudiante. En vista previa no se guarda avance.</p>}
            {learnerPreview ? <section className="course-completion course-completion--start">
              <span className="course-completion__icon" aria-hidden="true"><BookOpen size={28} /></span>
              <h2>Comienza este curso</h2>
              {course.description && <p className="course-player__description">{course.description}</p>}
              <p>Inscríbete para guardar tu avance y desbloquear los módulos uno a uno.</p>
              <Button variant="primary" onClick={onStartCourse} loading={isStartingCourse}>Inscribirme y comenzar</Button>
            </section> : showCompletion ? <section className="course-finished" ref={completionRef} tabIndex={-1} aria-labelledby="course-completion-title">
              <Badge variant="success" dot={false}><CheckCircle2 size={12} aria-hidden="true" />Curso completado</Badge>
              <h2 id="course-completion-title">Terminaste {course.title}</h2>
              <dl>
                <div><dt>Lecciones</dt><dd>{completedCount} de {blocks.length}</dd></div>
                {quizCount > 0 && <div><dt>{quizCount === 1 ? "Quiz" : "Quizzes"}</dt><dd>{quizCount === 1 ? "Aprobado" : `${quizCount} aprobados`}</dd></div>}
              </dl>
              <p>Tu avance quedó guardado.</p>
              <div className="course-finished__actions">
                <Button variant="primary" onClick={onBack}>Volver a Cursos</Button>
                {onGoHome && <Button variant="ghost" iconLeft={<House size={16} />} onClick={onGoHome}>Volver a Inicio</Button>}
              </div>
            </section> : <LessonPlayer
              activeBlock={activeBlock}
              activeIndex={currentIdx}
              totalBlocks={blocks.length}
              onNext={handleNext}
              onPrev={handlePrev}
              isSavingProgress={isSavingProgress}
              onSubmitQuiz={onSubmitQuiz ? answers => onSubmitQuiz(blockKey(activeBlock, currentIdx), answers) : undefined}
              isActiveBlockCompleted={completedBlockIds.has(blockKey(activeBlock, currentIdx))}
              marksProgress={Boolean(onCompleteBlock)}
            />}
          </div>
        </main>
      </div>
    </div>,
    document.body
  );
};

export default CourseViewer;
