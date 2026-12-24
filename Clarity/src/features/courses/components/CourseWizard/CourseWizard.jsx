import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui';
import { Alert, ConfirmActionModal, Modal } from '@/components/feedback';
import { ArrowLeft, ImagePlus, Info, Archive, CheckCircle2, Eye, Send, WifiOff } from 'lucide-react';
import CourseViewer from '../CourseViewer/CourseViewer';
import useOnline from './useOnline';
import { useAuth } from '@/auth/useAuth';
import WizardStepper from '@/components/ui/WizardStepper/WizardStepper';
import StepBasicInfo from './steps/StepBasicInfo/StepBasicInfo';
import StepContent from './steps/StepContent/StepContent';
import StepPublication from './steps/StepPublication/StepPublication';
import StepReview from './steps/StepPublication/StepReview';
import { reviewChecks } from './steps/StepPublication/reviewChecks';
import RejectionNotice from './RejectionNotice';
import { WIZARD_STEPS, WIZARD_DRAFT_KEY } from '../../constants/courseConfig';
import { sanitizeCourse } from '../../services/courseService';
import { estimateCourseHours } from '../../utils/estimateCourseDuration';
import { coverDataUrl } from '../../utils/coverImage';
import { hasRecipients, isValidDueDays } from '../coursePublication';
import './CourseWizard.css';

const INITIAL_FORM_DATA = {
  title: '', description: '', competencies: [], status: 'draft', visibility: 'public',
  audience_company_ids: [], thumbnail_url: '', duration_hours: 0, content_blocks: [],
  due_days: null, mandatory: false, unlisted: false, recipient_user_ids: [], recipient_group_ids: [],
};

function initialForm(initialData, storageKey, context) {
  if (initialData) return { data: { ...INITIAL_FORM_DATA, ...sanitizeCourse(initialData) }, warning: '' };
  try {
    const raw = sessionStorage.getItem(storageKey);
    const draft = raw ? JSON.parse(raw) : null;
    if (draft && (typeof draft.title !== 'string' || !Array.isArray(draft.content_blocks))) throw new Error('INVALID_DRAFT');
    return { data: { ...INITIAL_FORM_DATA, creation_key: crypto.randomUUID(), audience_company_ids: context?.role === 'Admin' ? context.companies.map(company => company.id) : [], ...(draft ? sanitizeCourse(draft) : {}) }, warning: '' };
  } catch {
    return { data: { ...INITIAL_FORM_DATA, creation_key: crypto.randomUUID() }, warning: 'No pudimos recuperar el borrador de esta pestaña. Puedes empezar un curso nuevo.' };
  }
}

// `hideStatus` (panel de proveedor): oculta la publicación; el curso se guarda como borrador y Clarity lo aprueba.
// `onSubmitReview` lo guarda y lo envía a revisión desde el último paso.
export default function CourseWizard({ onCancel, onSave, initialData, context, taxonomy, hideStatus = false, onSubmitReview, loadReviewEvents }) {
  const { user } = useAuth();
  const storageKey = `${WIZARD_DRAFT_KEY}:${user?.id ?? user?.workosUserId ?? 'anon'}:${user?.company_id || 'clarity'}`;
  const [restored] = useState(() => initialForm(initialData, storageKey, context));
  const [formData, setFormData] = useState(restored.data);
  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const online = useOnline();
  const [storageWarning, setStorageWarning] = useState(restored.warning);
  const latestForm = useRef(formData);
  const didSave = useRef(false);
  const saving = useRef(false);
  const errorRef = useRef(null);
  const isEditing = Boolean(initialData?.id);
  useEffect(() => {
    if (error) { errorRef.current?.focus(); errorRef.current?.scrollIntoView({ block: 'center' }); }
  }, [error]);

  const persistDraft = useCallback(data => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }, [storageKey]);

  useEffect(() => {
    latestForm.current = formData;
    if (isEditing || !isDirty) return;
    const timeout = setTimeout(() => {
      const saved = persistDraft(formData);
      setStorageWarning(saved ? '' : 'No hay espacio para el borrador temporal. Guarda el curso antes de salir.');
    }, 800);
    return () => clearTimeout(timeout);
  }, [formData, isEditing, isDirty, persistDraft]);

  useEffect(() => () => {
    if (!isEditing && !didSave.current) persistDraft(latestForm.current);
  }, [isEditing, persistDraft]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const handleFieldChange = useCallback((field, value) => {
    if (saving.current) return;
    setFormData(previous => ({ ...previous, ...(field === 'competencies' ? { skill_ids: undefined } : {}), [field]: value }));
    setIsDirty(true);
  }, []);
  const handleBlocksChange = useCallback(blocks => handleFieldChange('content_blocks', blocks), [handleFieldChange]);
  const stepValid = Boolean(formData.title.trim() && formData.description.trim() && formData.competencies.length >= 1 && formData.competencies.length <= 3);
  const audienceValid = (formData.status !== 'published' || formData.visibility === 'global' || formData.audience_company_ids.length > 0) && isValidDueDays(formData.due_days, { required: formData.status === 'published' }) && (context?.role === 'Developer' || hasRecipients(formData));

  async function handleSubmit(save = onSave) {
    if (!stepValid || !audienceValid || saving.current) return;
    saving.current = true;
    setIsSubmitting(true);
    setError('');
    try {
      await save({ ...formData, duration_hours: estimateCourseHours(formData.content_blocks) }, initialData?.id);
      didSave.current = true;
      try { sessionStorage.removeItem(storageKey); } catch { /* El guardado confirmado en servidor no depende del almacenamiento local. */ }
      onCancel();
    } catch (cause) {
      setError(cause.message || 'No pudimos guardar el curso. Tu contenido sigue aquí para intentarlo de nuevo.');
    } finally {
      saving.current = false;
      setIsSubmitting(false);
    }
  }

  function selectCover(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Elige una imagen PNG, JPG o WebP de hasta 5 MB.');
      event.target.value = '';
      return;
    }
    // Se reduce antes de guardarla: la portada viaja dentro de cada fila del catálogo.
    coverDataUrl(file)
      .then((dataUrl) => { handleFieldChange('thumbnail_url', dataUrl); setError(''); })
      .catch(() => setError('No pudimos leer la imagen. Selecciónala nuevamente.'));
  }

  const steps = WIZARD_STEPS;
  const canSendToReview = Boolean(hideStatus && onSubmitReview) && reviewChecks(formData).every(([, done]) => done);
  const isLastStep = currentStep === steps.length - 1;
  const firstStepReady = stepValid && (!hideStatus || audienceValid);
  const saveLabel = formData.status === 'draft' ? 'Guardar borrador' : formData.status === 'archived' ? 'Guardar archivado' : 'Guardar y publicar';
  const leave = () => (isDirty ? setCancelOpen(true) : onCancel());

  return (
    <div className="course-wizard-view fade-in">
      <header className="course-wizard-view__header">
        <Button variant="ghost" size="sm" aria-label="Volver al catálogo" disabled={isSubmitting} onClick={leave}><ArrowLeft size={16} aria-hidden="true" /></Button>
        <div className="course-wizard-view__heading">
          <h1>{isEditing ? 'Editar curso' : 'Crear curso'}</h1>
          <p>{formData.title.trim() || (hideStatus ? 'Prepara el contenido para enviarlo a revisión.' : 'Prepara el contenido y elige con quién compartirlo.')}</p>
        </div>
        <div className="course-wizard-view__tools">
          {!online
            ? <p className="course-wizard-view__saved is-offline" role="status"><WifiOff size={14} aria-hidden="true" />Sin conexión</p>
            : !isEditing && isDirty && !storageWarning && <p className="course-wizard-view__saved" title="Guarda el curso para conservarlo en tu cuenta."><CheckCircle2 size={14} aria-hidden="true" />Recuperación temporal en esta pestaña</p>}
          <Button variant="secondary" size="sm" iconLeft={<Eye size={16} />} disabled={!formData.content_blocks.length} title={formData.content_blocks.length ? undefined : 'Agrega una pieza para ver el curso.'} onClick={() => setPreviewOpen(true)}>Vista previa</Button>
        </div>
      </header>
      <WizardStepper steps={steps} currentStep={currentStep} />
      {hideStatus && initialData?.review_status === 'rejected' && <RejectionNotice course={initialData} loadEvents={loadReviewEvents} />}
      {!online && <Alert variant="warning" icon={<WifiOff size={18} />}>Se perdió la conexión. {isEditing ? 'No cierres esta pestaña: guarda cuando vuelva.' : 'Lo que escribes se conserva en esta pestaña; guarda el curso cuando vuelva.'}</Alert>}
      {storageWarning && <Alert variant="warning" icon={<Info size={18} />}>{storageWarning}</Alert>}
      {error && <div ref={errorRef} tabIndex={-1}><Alert variant="danger" icon={<Info size={18} />}>{error}</Alert></div>}
      <div className="course-wizard-view__body-wrapper" aria-busy={isSubmitting}>
        <fieldset className={`course-wizard-view__body course-editor-fieldset course-wizard-view__body--${currentStep}`} disabled={isSubmitting}>
          <legend className="course-sr-only">Contenido del curso</legend>
          {currentStep === 0 && <>
            <StepBasicInfo data={formData} onChange={handleFieldChange} taxonomy={taxonomy} hidePublication={hideStatus} />
            <div className="wizard-cover">
              <p className="form-label">Portada del curso</p>
              {formData.thumbnail_url ? <div className="thumbnail-preview-container">
                <img src={formData.thumbnail_url} alt="Portada del curso" className="thumbnail-preview-img" />
                <Button variant="ghost" size="sm" onClick={() => handleFieldChange('thumbnail_url', '')}>Quitar portada</Button>
              </div> : <label className="thumbnail-dropzone">
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectCover} className="course-cover-input" />
                <span className="thumbnail-dropzone__icon"><ImagePlus size={23} aria-hidden="true" /></span>
                <span className="thumbnail-dropzone__title">Elegir imagen</span><small>PNG, JPG o WebP · Hasta 5 MB</small>
              </label>}
            </div>
          </>}
          {currentStep === 1 && <StepContent blocks={formData.content_blocks} onChange={handleBlocksChange} />}
          {currentStep === 2 && (hideStatus ? <StepReview data={formData} /> : <StepPublication data={formData} onChange={handleFieldChange} context={context} />)}
        </fieldset>
        <div className="course-wizard-view__footer">
          <Button variant="ghost" onClick={leave} disabled={isSubmitting}>Salir</Button>
          <div className="wizard-footer__nav">
            {isEditing && !hideStatus && formData.status !== 'archived' && <Button variant="ghost" iconLeft={<Archive size={16} />} disabled={isSubmitting} onClick={() => handleFieldChange('status', 'archived')}>Archivar al guardar</Button>}
            {currentStep > 0 && <Button variant="outline" onClick={() => setCurrentStep(currentStep - 1)} disabled={isSubmitting}>Atrás</Button>}
            {isLastStep
              ? <>
                <Button variant={hideStatus && onSubmitReview ? 'outline' : 'primary'} onClick={() => handleSubmit()} loading={isSubmitting} disabled={!stepValid || !audienceValid}>{saveLabel}</Button>
                {hideStatus && onSubmitReview && <Button iconLeft={<Send size={16} />} onClick={() => setSubmitOpen(true)} disabled={isSubmitting || !canSendToReview}>Enviar a revisión</Button>}
              </>
              : <Button onClick={() => setCurrentStep(currentStep + 1)} disabled={!firstStepReady}>Continuar</Button>}
          </div>
        </div>
      </div>
      <Modal isOpen={cancelOpen} onClose={() => setCancelOpen(false)} title="¿Volver al catálogo?" size="sm" footer={<>
        <Button variant="ghost" onClick={onCancel}>Salir sin guardar</Button>
        <Button variant="secondary" onClick={() => setCancelOpen(false)}>Seguir editando</Button>
        {stepValid && audienceValid && online && <Button loading={isSubmitting} onClick={() => { setCancelOpen(false); handleSubmit(); }}>Guardar y salir</Button>}
      </>}>
        <p className="course-wizard-view__leave">{isEditing ? 'Hay cambios que aún no se han guardado. Si sales sin guardar, perderás lo escrito desde el último guardado.' : 'El borrador temporal quedará en esta pestaña. Para conservarlo en tu cuenta, guarda el curso antes de salir.'}</p>
      </Modal>
      {submitOpen && <ConfirmActionModal
        isOpen
        onClose={() => setSubmitOpen(false)}
        onConfirm={() => { setSubmitOpen(false); handleSubmit(onSubmitReview); }}
        title="Enviar a revisión"
        level={1}
        consequences={['Guardamos el curso con tus últimos cambios.', 'No podrás editarlo ni eliminarlo mientras Clarity lo revisa.', 'Si algo falta, verás el motivo y podrás corregirlo.']}
        confirmLabel="Enviar a revisión"
      />}
      {previewOpen && <CourseViewer preview course={formData} onBack={() => setPreviewOpen(false)} />}
    </div>
  );
}
