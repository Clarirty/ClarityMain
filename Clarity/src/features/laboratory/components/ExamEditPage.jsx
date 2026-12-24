import React from "react";
import { Avatar, Button, Card } from "@/components/ui";
import { Alert, LoadingState } from "@/components/feedback";
import { Building2, FileCheck2, Info, Lock, Mail, Sparkles } from "lucide-react";
import { VersionCards } from "./VersionCards";
import { SkillsSummaryCard, TargetContextPanel } from "./TargetContextPanel";
import "./ExamPages.css";
import "./TargetDossier.css";

// Debe coincidir con MAX_VERSIONS del backend (services/diagnostic/diagnosticRetention.js).
const MAX_VERSIONS = 3;

/**
 * Ficha de solo lectura de una persona evaluada: cuatro bloques encuadrados al
 * mismo ancho (cabecera del trabajador, historial horizontal de versiones,
 * contexto por qué recibe el examen y grilla de competencias evaluadas).
 */
export const ExamEditPage = ({
  ficha,
  jobTitle,
  resolvedData,
  selectedSkillIds,
  targetContext,
  isLoadingTargetContext,
  isGenerating,
  generationError,
  isLoadingDetail,
  onGenerateNextVersion,
  onOpenVersion,
  onDownloadReport,
  onRequestDeleteVersion,
}) => {
  const skills = resolvedData?.skills || [];
  const person = ficha.user;
  const companyName = targetContext?.worker?.company_name || person.companies?.name;
  const currentVersion = ficha.versions?.[0];
  const latestScore = currentVersion?.completedAt
    ? `${currentVersion.percentage} % (${currentVersion.correct}/${currentVersion.total})`
    : "Pendiente";
  const cargoChanged = Boolean(targetContext?.worker?.cargo && ficha.jobTitle
    && targetContext.worker.cargo.trim().toLocaleLowerCase('es') !== ficha.jobTitle.trim().toLocaleLowerCase('es'));

  return (
    <div className="exam-pg fade-in">
      {cargoChanged && <Alert variant="info" icon={<Info size={18} />}>
        El cargo actual es {targetContext.worker.cargo}. Revisa las habilidades de este cargo y genera una versión nueva; el resultado anterior corresponde a {ficha.jobTitle}.
      </Alert>}
      {onGenerateNextVersion && ficha.versions?.length >= MAX_VERSIONS && <Alert variant="warning" title={`Se conservan ${MAX_VERSIONS} versiones`}>
        Al generar la siguiente se eliminará la versión más antigua (v{ficha.versions[ficha.versions.length - 1].version}).
      </Alert>}
      <Card className="exam-pg__card exam-dossier__hero">
        <div className="exam-dossier__hero-top">
          <div className="exam-dossier__identity">
            <Avatar name={person.full_name || "Usuario"} size="lg" />
            <div className="exam-dossier__identity-meta">
              <div className="exam-dossier__name-row">
                <h3 className="exam-dossier__name">{person.full_name}</h3>
                <span className="exam-dossier__readonly">
                  <Lock size={12} aria-hidden="true" />
                  Solo lectura
                </span>
              </div>
              <div className="exam-dossier__contacts">
                {person.email && (
                  <span><Mail size={14} aria-hidden="true" /> {person.email}</span>
                )}
                {companyName && (
                  <span><Building2 size={14} aria-hidden="true" /> {companyName}</span>
                )}
              </div>
            </div>
          </div>

        </div>

        <dl className="exam-dossier__kpis">
          <div>
            <dt>Cargo evaluado</dt>
            <dd>{jobTitle || "Sin definir"}</dd>
          </div>
          <div>
            <dt>Competencias</dt>
            <dd>{skills.length}</dd>
          </div>
          <div>
            <dt>Preguntas vigentes</dt>
            <dd>{ficha.totalQuestions ?? 0}</dd>
          </div>
          <div>
            <dt>Último resultado</dt>
            <dd>{latestScore}</dd>
          </div>
        </dl>
      </Card>

      <Card className="exam-pg__card exam-dossier__card">
        <div className="exam-dossier__card-top">
          <div className="exam-dossier__section-head">
            <span className="exam-dossier__section-icon" aria-hidden="true">
              <FileCheck2 size={16} />
            </span>
            <div>
              <p className="exam-pg__label">Exámenes · se conservan la versión vigente y las 2 anteriores</p>
              <h4 className="exam-dossier__section-title">Historial de versiones</h4>
            </div>
          </div>
          {onGenerateNextVersion && <Button
            size="sm"
            iconLeft={<Sparkles size={15} />}
            onClick={onGenerateNextVersion}
            loading={isGenerating}
            disabled={!jobTitle.trim() || selectedSkillIds.length === 0}
          >
            {isGenerating ? "Generando..." : "Nueva versión con IA"}
          </Button>}
        </div>

        {isGenerating && (
          <p className="exam-pg__muted" role="status">
            Gemini diseña cada pregunta a la medida del cargo y del historial. Suele tardar menos de un minuto.
          </p>
        )}
        {generationError && (
          <Alert variant="danger" icon={<Info size={18} />}>
            {generationError.message}
          </Alert>
        )}

        <VersionCards
          versions={ficha.versions}
          readOnly
          onOpen={onOpenVersion}
          onDownloadReport={onDownloadReport}
          onRequestDeleteVersion={onRequestDeleteVersion}
        />

        {isLoadingDetail && <LoadingState label="Cargando la versión…" inline />}
      </Card>

      <TargetContextPanel
        targetContext={targetContext}
        isLoading={isLoadingTargetContext}
      />

      <SkillsSummaryCard skills={skills} />
    </div>
  );
};
