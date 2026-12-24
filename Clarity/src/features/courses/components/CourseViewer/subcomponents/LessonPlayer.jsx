import React from "react";
import { Video, FileText, ListOrdered, ArrowLeft } from "lucide-react";
import { Card, Button } from "@/components/ui";
import VideoPlayer from "./VideoPlayer";
import QuizPlayer from "./QuizPlayer";
import LessonImageGallery from './LessonImageGallery';
import { renderBasicMarkdown } from "../utils/markdownHelper";

/**
 * LessonPlayer — Área principal de visualización de la lección activa.
 * Renderiza video, texto enriquecido o mini pruebas (quizzes) dinámicamente.
 *
 * @param {Object} activeBlock - Objeto de datos del bloque actual
 * @param {number} activeIndex - Índice del bloque actual
 * @param {number} totalBlocks - Cantidad total de bloques en el curso
 * @param {Function} onNext    - Callback para avanzar al siguiente bloque
 * @param {Function} onPrev    - Callback para retroceder al bloque anterior
 * @param {Function} onSubmitQuiz - Opcional (curso en estudio): califica un intento de quiz en el servidor.
 *                                  Con él, "Siguiente" espera a que el quiz esté aprobado.
 * @param {boolean} isActiveBlockCompleted - El servidor ya registró este bloque como completado
 */
const LessonPlayer = ({ 
  activeBlock, 
  activeIndex, 
  totalBlocks, 
  onNext, 
  onPrev,
  isSavingProgress = false,
  onSubmitQuiz,
  isActiveBlockCompleted = false,
  marksProgress = false,
}) => {
  // El botón principal del quiz vive en el pie de la lección.
  const [quizActions, setQuizActions] = React.useState(null);
  const [completedVideos, setCompletedVideos] = React.useState(() => new Set());
  const videoKey = `${activeIndex}:${activeBlock?.id || ''}:${activeBlock?.data?.url || ''}`;
  const isVideoCompleted = activeBlock?.type !== 'video' || completedVideos.has(videoKey);
  const [passedQuizzes, setPassedQuizzes] = React.useState(() => new Set());
  const quizKey = `${activeIndex}:${activeBlock?.id || ''}`;
  const waitingForQuiz = activeBlock?.type === 'quiz' && Boolean(onSubmitQuiz) && !isActiveBlockCompleted && !passedQuizzes.has(quizKey);

  if (!activeBlock) {
    return (
      <div className="course-viewer-view__empty">
        No hay contenido disponible para este curso.
      </div>
    );
  }

  const isNextDisabled = isSavingProgress || (activeBlock.type === "video" && !isActiveBlockCompleted && !isVideoCompleted) || waitingForQuiz;

  const getHeaderTitle = () => {
    switch (activeBlock.type) {
      case 'video': return 'Video: Clase Magistral';
      case 'quiz': return 'Mini Prueba: Evaluación de Conocimientos';
      default: return 'Lectura: Material de Apoyo';
    }
  };

  const getHeaderIcon = () => {
    switch (activeBlock.type) {
      case 'video': return <Video size={20} />;
      case 'quiz': return <ListOrdered size={20} />;
      default: return <FileText size={20} />;
    }
  };

  return (
    <Card className="lesson-player">
      <header className="lesson-player__header">
        <div className="lesson-player__info">
          <span className="lesson-player__index">Módulo {activeIndex + 1}</span>
          <h2 className="lesson-player__title">{activeBlock.title || getHeaderTitle()}</h2>
        </div>
        <div className="lesson-player__type-icon">
          {getHeaderIcon()}
        </div>
      </header>

      <div className="lesson-player__body">
        {activeBlock.type === "video" && (
          <VideoPlayer
            key={videoKey}
            videoData={activeBlock.data}
            onProgressUpdate={(pct, is90Completed) => {
              if (is90Completed) setCompletedVideos(previous => previous.has(videoKey) ? previous : new Set([...previous, videoKey]));
            }}
          />
        )}

        {activeBlock.type === "quiz" && (
          <QuizPlayer
            key={quizKey}
            quizData={activeBlock.data}
            onGrade={onSubmitQuiz}
            actionsNode={quizActions}
            onComplete={({ passed }) => { if (passed) setPassedQuizzes(previous => new Set([...previous, quizKey])); }}
          />
        )}
        
        {activeBlock.type === "rich_text" && (
          <div className="lesson-player__text-content">
            {renderBasicMarkdown(activeBlock.data?.text)}
            <LessonImageGallery key={activeBlock.id ?? activeIndex} html={activeBlock.data?.text} />
          </div>
        )}
      </div>

      <footer className="lesson-player__footer">
        <Button variant="secondary" onClick={onPrev} disabled={activeIndex === 0} iconLeft={<ArrowLeft size={16} />}>
          Anterior
        </Button>
        <div className="lesson-player__progress-text">
          Lección {activeIndex + 1} de {totalBlocks}
        </div>
        <div className="lesson-player__actions">
          {activeBlock.type === "quiz" && <span key={quizKey} ref={setQuizActions} className="lesson-player__quiz-actions" />}
          {!waitingForQuiz && (
            <Button
              variant="primary"
              onClick={onNext}
              disabled={isNextDisabled}
              title={isNextDisabled && activeBlock.type === "video" ? "Debes ver al menos el 90% del video para avanzar" : ""}
            >
              {activeIndex === totalBlocks - 1 ? "Completar curso" : marksProgress && !isActiveBlockCompleted && activeBlock.type === "rich_text" ? "Marcar y seguir" : "Siguiente"}
            </Button>
          )}
        </div>
      </footer>
    </Card>
  );
};

export default LessonPlayer;
