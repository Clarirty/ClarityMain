import React, { useState } from "react";
import { Award, RotateCcw, ArrowRight, HelpCircle, Gamepad2, Sparkles, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui";
import { Alert } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import "./QuizPlayer.css";

/**
 * QuizPlayer — Experiencia de evaluación interactiva tipo juego.
 * 1. Pantalla de Bienvenida tipo Game Intro ("¡Vamos a ver cuánto aprendiste!").
 * 2. Resolución completa del examen sin revelar la respuesta correcta durante la prueba.
 * 3. Pantalla de resultados finales con el puntaje y resumen de respuestas del usuario.
 *
 * Dos modos: con `onGrade` (quien estudia un curso) las respuestas se mandan al servidor, que las califica y
 * responde qué preguntas acertó: el curso ni siquiera trae las respuestas correctas. Sin `onGrade` (vista previa
 * de quien crea o revisa el curso) se califica aquí con `correctIndex`.
 *
 * @param {Object} quizData - { questions: [{ question, options: [], correctIndex? }] }
 * @param {Function} onGrade - Opcional: async (respuestas) => { correct, total, percentage, passed, results }
 * @param {Function} onComplete - Opcional: ({ passed }) al finalizar el quiz
 */
// Porcentaje mínimo para aprobar (el servidor usa el mismo: QUIZ_PASS_PERCENT).
const PASS_PERCENT = 70;

const QuizPlayer = ({ quizData = {}, onComplete, onGrade }) => {
  // Sin preguntas no hay nada que evaluar: antes se mostraba una pregunta de ejemplo escrita en el código (que se
  // calificaba como si fuera del curso) o, con una lista vacía, la pantalla se rompía.
  const questions = Array.isArray(quizData.questions) ? quizData.questions : [];

  const [gameStarted, setGameStarted] = useState(false);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [userAnswers, setUserAnswers] = useState({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [serverResult, setServerResult] = useState(null);
  const [gradeError, setGradeError] = useState("");
  const { run, busy: isGrading } = useInFlight();

  const currentQ = questions[currentQIndex] || questions[0];
  const totalQuestions = questions.length;

  if (totalQuestions === 0) {
    return (
      <Alert variant="info" title="Este cuestionario aún no tiene preguntas">
        Quien creó el curso todavía no las agregó. Puedes continuar con el resto del contenido.
      </Alert>
    );
  }

  const handleStartGame = () => {
    setGameStarted(true);
  };

  const handleSelectOption = (idx) => {
    setSelectedOption(idx);
  };

  const handleNextQuestion = () => {
    if (selectedOption === null) return;

    // Guardar la elección sin mostrar si es correcta o no
    const updatedAnswers = {
      ...userAnswers,
      [currentQIndex]: selectedOption
    };
    setUserAnswers(updatedAnswers);

    if (currentQIndex < totalQuestions - 1) {
      setCurrentQIndex((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      finish(updatedAnswers);
    }
  };

  // Al terminar: el servidor califica (modo curso) o se califica aquí (vista previa).
  const finish = (answers) => run(async () => {
    if (!onGrade) {
      setIsSubmitted(true);
      onComplete?.({ passed: percentOf(localCorrect(answers)) >= PASS_PERCENT });
      return;
    }
    setGradeError("");
    try {
      const result = await onGrade(questions.map((_, index) => answers[index]));
      setServerResult(result);
      setIsSubmitted(true);
      onComplete?.({ passed: result.passed });
    } catch (cause) {
      setGradeError(cause.message || "No pudimos calificar tu evaluación. Inténtalo de nuevo.");
    }
  }, "grade");

  const handleRestartQuiz = () => {
    setGameStarted(false);
    setCurrentQIndex(0);
    setSelectedOption(null);
    setUserAnswers({});
    setIsSubmitted(false);
    setServerResult(null);
    setGradeError("");
  };

  const localCorrect = (answers) => Object.keys(answers).reduce((acc, qIdx) => {
    const targetQ = questions[qIdx];
    return targetQ && answers[qIdx] === targetQ.correctIndex ? acc + 1 : acc;
  }, 0);
  const percentOf = (correct) => Math.round((correct / totalQuestions) * 100);

  // Resultados finales: los del servidor en modo curso, los locales en la vista previa.
  const correctCount = serverResult ? serverResult.correct : localCorrect(userAnswers);
  const scorePercentage = serverResult ? serverResult.percentage : percentOf(correctCount);
  const isPassed = serverResult ? serverResult.passed : scorePercentage >= PASS_PERCENT;
  // Al no aprobar, el servidor no dice cuántas acertaste (con eso se podría deducir la clave a base de intentos).
  const hidesScore = Boolean(serverResult) && !serverResult.passed;

  // 1. PANTALLA INICIAL TIPO JUEGO / INTRO DERTICIDA
  if (!gameStarted) {
    return (
      <div className="quiz-intro-card fade-in">
        <div className="quiz-intro__icon-badge">
          <Gamepad2 size={44} />
          <Sparkles size={20} className="sparkle-icon" />
        </div>

        <h3 className="quiz-intro__title">
          ¡Vamos a ver cuánto aprendiste!
        </h3>
        <p className="quiz-intro__subtitle">
          Pon a prueba tus conocimientos en esta mini evaluación interactiva. Responde las {totalQuestions} preguntas para completar el módulo.
        </p>

        <div className="quiz-intro__rules-box">
          <div className="rule-item">
            <span className="rule-bullet">•</span>
            <span>Responde todas las preguntas a tu propio ritmo.</span>
          </div>
          <div className="rule-item">
            <span className="rule-bullet">•</span>
            <span>Descubre tu calificación final al completar el examen.</span>
          </div>
        </div>

        <div className="quiz-intro__actions">
          <Button 
            variant="primary" 
            size="lg"
            iconRight={<ArrowRight size={18} />} 
            onClick={handleStartGame}
          >
            ¡Comenzar Evaluación!
          </Button>
        </div>
      </div>
    );
  }

  // 2. VISTA DE RESULTADOS FINALES (PUNTAJE & DETALLE DE SELECCIÓN)
  if (isSubmitted) {
    return (
      <div className="quiz-results-card fade-in">
        <div className={`quiz-results__badge-wrapper ${isPassed ? "is-passed" : "is-failed"}`}>
          {isPassed ? <Award size={48} /> : <HelpCircle size={48} />}
        </div>

        <h3 className="quiz-results__title">
          {isPassed ? "¡Felicidades! Evaluación Superada" : "Prueba No Superada"}
        </h3>
        <p className="quiz-results__subtitle">
          {isPassed 
            ? "Has demostrado un excelente dominio del contenido del módulo." 
            : "Te recomendamos repasar los temas leídos y volver a intentarlo."}
        </p>

        <div className="quiz-results__score-box">
          {hidesScore ? (
            <div className="score-details">Necesitas al menos {PASS_PERCENT}% de respuestas correctas para aprobar.</div>
          ) : (
            <>
              <div className="score-number">{scorePercentage}%</div>
              <div className="score-details">
                {correctCount} de {totalQuestions} respuestas correctas
              </div>
            </>
          )}
        </div>

        {/* Resumen de preguntas al final */}
        <div className="quiz-results__breakdown">
          <h4 className="breakdown-title">Resumen de tus respuestas:</h4>
          {/* Al no aprobar, el servidor no dice qué preguntas fallaste (se revela al aprobar). */}
          {serverResult && !serverResult.results && <p className="breakdown-hint">Cuando apruebes verás cuáles respondiste bien.</p>}
          {questions.map((q, qIdx) => {
            const chosenOpt = userAnswers[qIdx];
            const verdict = serverResult ? serverResult.results?.[qIdx] : chosenOpt === q.correctIndex;
            const tone = verdict === undefined ? "" : verdict ? " correct" : " incorrect";
            return (
              <div key={qIdx} className={`breakdown-item${tone}`}>
                <div className="breakdown-q-title">
                  <strong>P{qIdx + 1}:</strong> {q.question}
                </div>
                <div className="breakdown-ans">
                  Tu respuesta: <span>{chosenOpt !== undefined ? q.options[chosenOpt] : "Sin responder"}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="quiz-results__actions">
          <Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={handleRestartQuiz}>
            Reintentar prueba
          </Button>
        </div>
      </div>
    );
  }

  // 3. RESOLUCIÓN PASO A PASO DEL EXAMEN (Sin revelar la respuesta correcta)
  return (
    <div className="quiz-player-container fade-in">
      {/* Header de progreso */}
      <div className="quiz-player__progress-header">
        <div className="quiz-player__step-tag">
          Pregunta {currentQIndex + 1} de {totalQuestions}
        </div>
        <div className="quiz-player__progress-bar">
          <div 
            className="quiz-player__progress-fill" 
            style={{ width: `${((currentQIndex + 1) / totalQuestions) * 100}%` }}
          />
        </div>
      </div>

      {/* Título de la Pregunta */}
      <h3 className="quiz-player__question-text">
        {currentQ.question}
      </h3>

      {/* Lista de Opciones Interactivas */}
      <div className="quiz-player__options-list">
        {(currentQ.options || []).map((opt, optIdx) => {
          const isSelected = selectedOption === optIdx;

          return (
            <button
              key={optIdx}
              type="button"
              className={`quiz-option-card ${isSelected ? "option-state--selected" : ""}`}
              onClick={() => handleSelectOption(optIdx)}
            >
              <span className="quiz-option-letter">
                {String.fromCharCode(65 + optIdx)}
              </span>
              <span className="quiz-option-label">{opt}</span>
              {isSelected && <CheckCircle2 size={18} className="option-check-icon" />}
            </button>
          );
        })}
      </div>

      {gradeError && <Alert variant="danger">{gradeError}</Alert>}

      {/* Footer de Acciones del Quiz */}
      <div className="quiz-player__footer">
        <Button 
          variant="primary" 
          loading={isGrading}
          disabled={selectedOption === null}
          iconRight={<ArrowRight size={16} />}
          onClick={handleNextQuestion}
        >
          {currentQIndex < totalQuestions - 1 ? "Siguiente pregunta" : "Finalizar y ver resultados"}
        </Button>
      </div>
    </div>
  );
};

export default QuizPlayer;
