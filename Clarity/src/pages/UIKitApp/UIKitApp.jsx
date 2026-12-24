import React, { useState } from "react";
import { Search, Plus, Download, Trash2, Mail, BookOpen, CheckCircle2, Clock, Users, Info } from "lucide-react";
import {
  Button, Badge, Card, StatCard, SummaryCard, Avatar, Tag, ToggleChip, Tabs, Pagination, ProgressBar, WizardStepper,
  Disclosure, Timeline, TimelineItem, DescriptionList, CheckList, EmptyState, InlineEmpty, ActionMenu, TagInput, Divider,
  Alert, Modal, SlideOver, Spinner, Skeleton, LoadingState, ConfirmActionModal,
  Input, Select, Textarea, Checkbox, Switch, SearchSelect, MultiSearchSelect, FilterBar,
} from "../../components";
import { useToast } from "../../components/feedback";
import "./UIKitApp.css";

/**
 * Banco visual del rediseño (solo desarrollo, /ui-kit/app). Muestra los componentes base dentro de la app
 * (`data-ui="app"`), con sus variantes y estados, para compararlos con design/rediseno/capturas/0-fundamentos.
 */
const Section = ({ id, title, children }) => (
  <section className="kit__section" id={id} aria-labelledby={`${id}-t`}>
    <h2 id={`${id}-t`} className="kit__title">{title}</h2>
    {children}
  </section>
);
const Row = ({ label, children }) => (
  <div className="kit__row">
    {label && <span className="kit__label">{label}</span>}
    <div className="kit__items">{children}</div>
  </div>
);

const UIKitApp = () => {
  const [tab, setTab] = useState("panorama");
  const [page, setPage] = useState(2);
  const [chip, setChip] = useState(true);
  const [sw, setSw] = useState(true);
  const [check, setCheck] = useState(true);
  const [tags, setTags] = useState(["Negociación", "Excel"]);
  const [cargo, setCargo] = useState("");
  const [people, setPeople] = useState(["1"]);
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [slide, setSlide] = useState(false);
  const [query, setQuery] = useState("");
  const toast = useToast();

  return (
    <main className="kit">
      <header className="kit__head">
        <h1>Componentes base · app</h1>
        <p>Banco visual del rediseño. Solo en desarrollo.</p>
      </header>

      <Section id="botones" title="Botones">
        {["primary", "secondary", "outline", "ghost", "danger", "success"].map((variant) => (
          <Row key={variant} label={variant}>
            <Button variant={variant} size="sm">Pequeño</Button>
            <Button variant={variant}>Guardar cambios</Button>
            <Button variant={variant} size="lg">Grande</Button>
            <Button variant={variant} iconLeft={<Plus size={16} />}>Con icono</Button>
            <Button variant={variant} loading>Guardando</Button>
            <Button variant={variant} disabled>Deshabilitado</Button>
          </Row>
        ))}
        <Row label="icono">
          <Button variant="secondary" iconLeft={<Download size={16} />}>Exportar</Button>
          <Button variant="ghost" size="sm" aria-label="Eliminar" iconLeft={<Trash2 size={14} />} />
        </Row>
      </Section>

      <Section id="campos" title="Campos">
        <div className="kit__grid">
          <Input id="k-name" label="Nombre" placeholder="Ej.: Laura Ríos" helperText="Como aparecerá en los informes." />
          <Input id="k-mail" label="Correo" iconLeft={<Mail size={16} />} defaultValue="laura@empresa" error="Escribe un correo válido." />
          <Input id="k-dis" label="Deshabilitado" defaultValue="No editable" disabled />
          <Input id="k-search" label="Buscar" iconLeft={<Search size={16} />} placeholder="Título, tema o competencia" size="sm" />
          <Select label="Cargo" value={cargo} onChange={setCargo} placeholder="Selecciona un cargo"
            options={[{ value: "a", label: "Analista de cartera" }, { value: "c", label: "Coordinador comercial" }]} />
          <Select label="Deshabilitado" value="" onChange={() => {}} options={[]} disabled />
          <Textarea id="k-ta" label="Motivo" placeholder="Explica por qué" helperText="Mínimo 10 caracteres." />
          <Textarea id="k-ta2" label="Con error" error="El motivo es obligatorio." />
          <SearchSelect id="k-ss" label="Competencia" options={["Negociación", "Excel", "Servicio al cliente", "Comunicación"]} value="" onChange={() => {}} placeholder="Busca en la taxonomía…" />
          <MultiSearchSelect label="Personas" selected={people} onChange={setPeople}
            options={[{ value: "1", label: "Laura Ríos", meta: "Analista" }, { value: "2", label: "Mateo Gil", meta: "Asesor" }]} />
          <TagInput label="Competencias que desarrolla" value={tags} onChange={setTags} suggestions={["Liderazgo", "Cartera"]} hint="Hasta 10." />
        </div>
        <Row label="selección">
          <Checkbox label="Recordar filtros" checked={check} onChange={(e) => setCheck(e.target.checked)} />
          <Checkbox label="Con descripción" description="Se aplica a todo el equipo." />
          <Checkbox label="Con error" error="Debes aceptar." />
          <Checkbox label="Deshabilitado" disabled />
          <Switch label="Publicación automática" checked={sw} onChange={setSw} />
          <Switch label="Deshabilitado" checked={false} onChange={() => {}} disabled />
        </Row>
        <FilterBar
          search={{ value: query, onChange: setQuery, placeholder: "Buscar persona o cargo" }}
          pills={{ options: [{ value: "all", label: "Todos" }, { value: "att", label: "Requieren atención" }], value: "all", onChange: () => {} }}
        />
      </Section>

      <Section id="estado" title="Badges, etiquetas y chips">
        <Row label="badge">
          {["primary", "success", "warning", "danger", "info", "neutral", "purple"].map((v) => <Badge key={v} variant={v}>{v}</Badge>)}
        </Row>
        <Row label="tag">
          <Tag>Excel</Tag><Tag tone="accent">Negociación</Tag><Tag icon={<Clock size={12} />}>5 min</Tag>
        </Row>
        <Row label="chip">
          <ToggleChip selected={chip} onToggle={() => setChip(!chip)}>Requieren atención</ToggleChip>
          <ToggleChip selected={false}>Cursos vencidos</ToggleChip>
        </Row>
        <Row label="avatar">
          <Avatar name="Laura Ríos" size="sm" /><Avatar name="Mateo Gil" /><Avatar name="Andrea Vélez" size="lg" />
        </Row>
      </Section>

      <Section id="datos" title="Contenido y datos">
        <div className="kit__grid">
          <StatCard icon={<BookOpen size={20} />} label="Cursos en curso" value="3" variant="primary" trend="1 vence en 5 días" />
          <StatCard icon={<CheckCircle2 size={20} />} label="Completados" value="8" variant="success" trend="+2 este mes" />
          <SummaryCard icon={<Users size={20} />} label="Personas" value="120" description="108 ya respondieron" />
          <Card><h3 className="kit__h3">Tarjeta</h3><p>Contenido de una tarjeta plana, sin sombra.</p></Card>
        </div>
        <Row label="progreso">
          <div className="kit__w"><ProgressBar value={72} showLabel /></div>
          <div className="kit__w"><ProgressBar value={40} variant="warning" size="sm" /></div>
          <div className="kit__w"><ProgressBar value={15} variant="danger" /></div>
        </Row>
        <div className="kit__grid">
          <DescriptionList items={[{ label: "Cargo", value: "Analista de cartera" }, { label: "Área", value: "Comercial" }, { label: "Ingreso", value: "3 mar 2025" }]} />
          <CheckList items={["Título y descripción", "Al menos una lección", "Quiz con respuesta correcta"]} />
          <Timeline>
            <TimelineItem icon={<Avatar name="Ana P" size="sm" />} title="Enviado a revisión" time="hace 2 h" content="Versión 1.2" />
            <TimelineItem icon={<Avatar name="Clarity" size="sm" />} title="Rechazado" time="ayer" content="El quiz del módulo 2 no tiene respuesta correcta." rightContent={<Badge variant="danger">Rechazado</Badge>} />
          </Timeline>
          <div>
            <Disclosure title="Comercial" meta={<Badge variant="warning">Por mejorar</Badge>} defaultOpen>
              Punto más débil: Negociación (2,1 de meta 3).
            </Disclosure>
            <Disclosure title="Operaciones" meta={<Badge variant="success">En meta</Badge>}>Sin brechas.</Disclosure>
          </div>
        </div>
      </Section>

      <Section id="navegacion" title="Navegación">
        <Tabs ariaLabel="Vistas" activeTab={tab} onChange={setTab}
          tabs={[{ id: "panorama", label: "Panorama" }, { id: "personas", label: "Personas" }, { id: "areas", label: "Áreas y cambios" }]} />
        <Tabs ariaLabel="Vistas (línea)" variant="line" activeTab={tab} onChange={setTab}
          tabs={[{ id: "panorama", label: "Panorama" }, { id: "personas", label: "Personas" }, { id: "areas", label: "Áreas y cambios" }]} />
        <WizardStepper currentStep={1} steps={[{ label: "Información básica" }, { label: "Contenido" }, { label: "Publicación" }]} />
        <Pagination page={page} pageCount={8} totalItems={190} pageSize={25} onPageChange={setPage} />
        <Divider label="o" />
      </Section>

      <Section id="capas" title="Capas y feedback">
        <div className="kit__grid">
          <Alert variant="info" title="Información">La evaluación se abre el lunes.</Alert>
          <Alert variant="success" title="Guardado">Los cambios ya se aplicaron.</Alert>
          <Alert variant="warning" title="Cupo casi lleno">Usaste 9 de 10 cursos propios.</Alert>
          <Alert variant="danger" title="No pudimos guardar" dismissible>Revisa tu conexión e intenta de nuevo.</Alert>
        </div>
        <Row label="acciones">
          <Button variant="secondary" onClick={() => setModal(true)}>Abrir modal</Button>
          <Button variant="secondary" onClick={() => setConfirm(true)}>Confirmación</Button>
          <Button variant="secondary" onClick={() => setSlide(true)}>Abrir SlideOver</Button>
          <Button variant="secondary" onClick={() => toast?.success?.("Curso asignado a 12 personas")}>Toast</Button>
          <ActionMenu ariaLabel="Acciones del curso" items={[{ label: "Editar", onClick: () => {} }, { label: "Duplicar", onClick: () => {} }, { label: "Eliminar", danger: true, onClick: () => {} }]} />
        </Row>
        <Row label="carga">
          <Spinner size="sm" /><Spinner /><Spinner size="lg" />
          <div className="kit__w"><Skeleton height="12px" /><Skeleton height="12px" width="60%" /></div>
          <LoadingState label="Cargando el equipo…" inline />
        </Row>
        <div className="kit__grid">
          <EmptyState icon={<Users size={24} />} title="Aún no tienes grupos" description="Crea uno y elígelo al compartir un curso." action={<Button variant="secondary">Crear grupo</Button>} />
          <EmptyState icon={<Info size={24} />} variant="soft" title="No pudimos cargar los tickets" description="No se pudo conectar con el servidor." action={<Button variant="secondary">Reintentar</Button>} />
          <InlineEmpty icon={<Clock size={16} />}>Sin tareas próximas.</InlineEmpty>
        </div>
      </Section>

      <Modal isOpen={modal} onClose={() => setModal(false)} title="Invitar persona"
        footer={<><Button variant="ghost" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={() => setModal(false)}>Enviar invitación</Button></>}>
        <Input id="k-m-mail" label="Correo" placeholder="nombre@empresa.com" />
      </Modal>
      <ConfirmActionModal isOpen={confirm} onClose={() => setConfirm(false)} onConfirm={() => setConfirm(false)}
        title="¿Eliminar el curso?" description="Se quitará a 3 personas que lo tienen asignado." confirmLabel="Eliminar curso" tone="danger" />
      <SlideOver isOpen={slide} onClose={() => setSlide(false)} title="Laura Ríos" description="Analista de cartera · Comercial">
        <DescriptionList items={[{ label: "Cursos", value: "3 en curso" }, { label: "Racha", value: "12 días" }]} />
      </SlideOver>
    </main>
  );
};

export default UIKitApp;
