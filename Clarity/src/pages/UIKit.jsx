import React, { useState } from "react";
import {
  Button,
  Badge,
  Card,
  Input,
  Avatar,
  Spinner,
  Divider,
  Alert,
  Modal,
  Switch,
  Select,
  Tabs,
  Tag,
  DescriptionList,
  Disclosure,
  SummaryCard,
} from "../components";
import "../styles/ui-showcase.css";

/* ─── Íconos SVG inline ligeros ─────────────────────────────── */
const IconSearch = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);
const IconArrow = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
  </svg>
);
const IconMail = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);
const IconLock = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

/* ─── Sección helper ─────────────────────────────────────────── */
function Section({ title, children }) {
  return (
    <section className="showcase__section" id={title.toLowerCase().replace(/\s+/g, "-")}>
      <h2 className="showcase__section-title">{title}</h2>
      <div className="showcase__section-body">{children}</div>
    </section>
  );
}

const UIKit = () => {
  const [loadingBtn, setLoadingBtn] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSwitched, setIsSwitched] = useState(true);
  const [selectedRole, setSelectedRole] = useState("admin");

  const roles = [
    { value: "admin", label: "Administrador" },
    { value: "editor", label: "Editor de Cursos" },
    { value: "student", label: "Estudiante" },
    { value: "viewer", label: "Solo Lectura" },
  ];

  const handleLoadingDemo = () => {
    setLoadingBtn(true);
    setTimeout(() => setLoadingBtn(false), 2200);
  };

  const handleInputValidate = (e) => {
    setInputValue(e.target.value);
    setInputError(e.target.value.length > 0 && e.target.value.length < 4
      ? "Mínimo 4 caracteres"
      : "");
  };

  return (
    <main className="showcase container">
      <header className="showcase__hero">
        <Badge variant="primary" dot>Sistema de Diseño</Badge>
        <h1 className="showcase__hero-title">Clarity UI</h1>
        <p className="showcase__hero-sub">
          Librería de componentes reutilizables para la plataforma Clarity Learning.
        </p>
      </header>

      {/* ── Buttons ──────────────────────────────────────────── */}
      <Section title="Botones">
        <div className="showcase__row">
          <Button variant="primary">Principal</Button>
          <Button variant="secondary">Secundario</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="danger">Eliminar</Button>
          <Button variant="success">Confirmar</Button>
        </div>

        <Divider label="Tamaños" />

        <div className="showcase__row showcase__row--center">
          <Button variant="primary" size="sm">Pequeño</Button>
          <Button variant="primary" size="md">Mediano</Button>
          <Button variant="primary" size="lg">Grande</Button>
        </div>

        <Divider label="Con íconos y estados" />

        <div className="showcase__row showcase__row--center">
          <Button variant="primary" iconRight={<IconArrow />}>
            Explorar
          </Button>
          <Button variant="secondary" iconLeft={<IconSearch />}>
            Buscar
          </Button>
          <Button
            variant="primary"
            loading={loadingBtn}
            onClick={handleLoadingDemo}
          >
            {loadingBtn ? "Guardando..." : "Guardar cambios"}
          </Button>
          <Button variant="ghost" disabled>Deshabilitado</Button>
        </div>
      </Section>

      {/* ── Badges ───────────────────────────────────────────── */}
      <Section title="Badges">
        <div className="showcase__row showcase__row--center">
          <Badge variant="primary" dot>Activo</Badge>
          <Badge variant="success" dot>Completado</Badge>
          <Badge variant="warning" dot>Pendiente</Badge>
          <Badge variant="danger"  dot>Error</Badge>
          <Badge variant="neutral">Borrador</Badge>
        </div>
      </Section>

      {/* ── Datos y navegación ───────────────────────────────── */}
      <Section title="Datos y navegación">
        <div className="showcase__surface">
        <div className="showcase__row showcase__row--center">
          <Tag>Neutral</Tag>
          <Tag tone="accent">Acento</Tag>
          <Tag tone="success">Correcta</Tag>
          <Tag tone="warning">Marcada</Tag>
          <Tag tone="danger">Falló</Tag>
          <Tag tone="info">Revisión</Tag>
        </div>
        <div className="showcase__row">
          <SummaryCard icon={<IconSearch />} label="Generación" value="2 trabajos en marcha" description="Se actualiza sola mientras se genera." />
          <SummaryCard icon={<IconMail />} tone="success" label="Publicación" value="Activa" description="Cada persona recibe su examen al confirmar su cargo." />
        </div>
        <DescriptionList columns={2} items={[{ label: "Estado", value: "Listo" }, { label: "Tipo", value: "De la empresa" }, { label: "Pedido por", value: "Laura" }, { label: "Creado", value: "26 nov, 21:46" }]} />
        <Disclosure title="Excel Básico" meta="3 preguntas" defaultOpen>Contenido de la sección desplegable.</Disclosure>
        <Tabs variant="line" tabs={[{ id: "a", label: "Resumen" }, { id: "b", label: "Preguntas", count: 18 }, { id: "c", label: "Historial", count: 8 }]} activeTab="b" onChange={() => {}} />
        <Tabs size="sm" tabs={[{ id: "a", label: "Variante 1", count: 27 }, { id: "b", label: "Variante 2", count: 27 }]} activeTab="a" onChange={() => {}} />
        </div>
      </Section>

      {/* ── Alerts ───────────────────────────────────────────── */}
      <Section title="Alertas">
        <div className="showcase__col">
          <Alert variant="info" title="Información" dismissible>
            Tu cuenta tiene acceso a todos los módulos del plan Enterprise.
          </Alert>
          <Alert variant="success" title="¡Completado!" dismissible>
            El curso fue asignado correctamente a 24 colaboradores.
          </Alert>
        </div>
      </Section>

      {/* ── Inputs ───────────────────────────────────────────── */}
      <Section title="Formularios y Selección">
        <div className="showcase__grid-2">
          <Input
            label="Correo electrónico"
            placeholder="nombre@empresa.com"
            type="email"
            iconLeft={<IconMail />}
            helperText="Usaremos este correo para notificaciones."
          />
          <Select 
            label="Rol de Usuario" 
            options={roles} 
            value={selectedRole} 
            onChange={setSelectedRole} 
          />
          <Input
            label="Contraseña"
            placeholder="••••••••"
            type="password"
            iconLeft={<IconLock />}
          />
          <Input
            label="Validación en tiempo real"
            placeholder="Escribe algo..."
            value={inputValue}
            onChange={handleInputValidate}
            error={inputError}
          />
        </div>
      </Section>

      {/* ── Switch & Interaction ─────────────────────────────── */}
      <Section title="Controles e Interacción">
        <div className="showcase__row showcase__row--center">
          <Switch 
            label="Notificaciones" 
            checked={isSwitched} 
            onChange={() => setIsSwitched(!isSwitched)} 
          />
          <Button variant="secondary" onClick={() => setIsModalOpen(true)}>
            Abrir Modal de Ejemplo
          </Button>
        </div>
      </Section>

      {/* ── Modal Demo ────────────────────────────────────────── */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        title="Configuración de Perfil"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
            <Button variant="primary" onClick={() => setIsModalOpen(false)}>Guardar Cambios</Button>
          </>
        }
      >
        <div className="showcase__col">
          <p>Ajusta las preferencias de tu cuenta para personalizar tu experiencia en la plataforma.</p>
          <Input label="Nombre Completo" defaultValue="Carlos Martínez" />
          <Select 
            label="Idioma de Interfaz" 
            options={[{value: "es", label: "Español"}, {value: "en", label: "English"}]} 
            value="es" 
          />
          <Switch 
            label="Perfil Público" 
            checked={isSwitched} 
            onChange={() => setIsSwitched(!isSwitched)} 
          />
        </div>
      </Modal>

      {/* ── Cards ────────────────────────────────────────────── */}
      <Section title="Tarjetas">
        <div className="showcase__grid-3">
          <Card variant="glass" hoverable>
            <Card.Header>
              <span className="card-label">Glass Card</span>
              <Badge variant="success" dot>Online</Badge>
            </Card.Header>
            <Card.Body>
              <p className="card-text">Efecto glassmorphism con blur y borde translúcido.</p>
            </Card.Body>
            <Card.Footer>
              <Button variant="primary" size="sm" fullWidth>Acceder</Button>
            </Card.Footer>
          </Card>

          <Card variant="elevated" hoverable>
            <Card.Header>
              <span className="card-label">Elevated Card</span>
              <Badge variant="warning">Pro</Badge>
            </Card.Header>
            <Card.Body>
              <p className="card-text">Sombra pronunciada que resalta el contenido sobre el fondo.</p>
            </Card.Body>
            <Card.Footer>
              <Button variant="secondary" size="sm" fullWidth>Explorar</Button>
            </Card.Footer>
          </Card>

          <Card variant="outlined" hoverable>
            <Card.Header>
              <span className="card-label">Outlined Card</span>
            </Card.Header>
            <Card.Body>
              <p className="card-text">Diseño minimalista basado en bordes sutiles.</p>
            </Card.Body>
            <Card.Footer>
              <Button variant="ghost" size="sm" fullWidth>Detalles</Button>
            </Card.Footer>
          </Card>
        </div>
      </Section>

      {/* ── Avatars & Status ─────────────────────────────────── */}
      <Section title="Avatares">
        <div className="showcase__row showcase__row--center">
          <Avatar name="Carlos Martínez" size="xl" status="online" />
          <Avatar name="Ana López" size="lg" status="busy" />
          <Avatar src="/assets/logo/avatar-dark.svg" name="Clarity" size="md" status="online" variant="rounded" />
          <Avatar name="David R" size="sm" status="offline" />
          <Avatar name="X" size="xs" />
        </div>
      </Section>

      {/* ── Spinners & Loaders ───────────────────────────────── */}
      <Section title="Indicadores de Carga">
        <div className="showcase__row showcase__row--center">
          <Spinner size="sm" color="primary" />
          <Spinner size="md" color="white" />
          <Spinner size="lg" color="primary" />
          <Spinner size="md" color="muted" />
        </div>
      </Section>
    </main>
  );
};

export default UIKit;
