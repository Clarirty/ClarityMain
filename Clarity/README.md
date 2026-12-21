# ClarityLearning

Plataforma de gestión de aprendizaje (LMS) empresarial. Permite a un equipo **Developer** administrar cursos, usuarios/empresas, un laboratorio de diagnóstico de habilidades por cargo (asistido con IA) y tickets de soporte; los roles **Admin** y **Employee** consumen esa información desde sus propios dashboards.

La identidad (login, empresas, usuarios, invitaciones) se migró desde un prototipo
aparte (ClarityAuth, Next.js) a este mismo backend Express — ver
[`MIGRATION_PLAN.md`](../../MIGRATION_PLAN.md) (fuera de este repo, junto a las
carpetas `ClarityLearning/` y `ClarityAuth/`) para el detalle fase por fase,
decisiones tomadas y qué falta.

## Inicio rápido

```bash
cd Clarity
npm install
npm install --prefix backend
# crear y completar Clarity/.env (ver "Puesta en marcha" más abajo)
npm run dev:all
```

Esto levanta el frontend en `http://localhost:5173` y el backend en `http://localhost:3001`. Para el detalle de las variables de entorno necesarias, ver la sección [Puesta en marcha](#puesta-en-marcha).

## Stack

- **Frontend**: React 19 + Vite, React Router, Recharts.
- **Backend**: Node.js + Express (API REST en `Clarity/backend`).
- **Identidad**: [WorkOS](https://workos.com) (Organizations/Users/Memberships) +
  sesión propia con `iron-session` (cookie httpOnly sellada) — fuente de verdad
  para quién es Developer/Admin/Usuario. Convive con un login heredado por
  contraseña (`public.users.password`) mientras se termina de migrar a los dos
  únicos usuarios reales que quedan con ese camino (Fase 6 del plan).
- **Base de datos**: Supabase (Postgres) — schema `public` (datos del LMS:
  usuarios, empresas, cursos, tickets, taxonomía...) y schema `clarity_auth`
  (empresas/invitaciones/registros de empleados propios de la capa de identidad).
- **IA**: Google Gemini (matching de habilidades por cargo y generación de preguntas situacionales en el Laboratorio, y reescritura formal y objetiva de las respuestas del cuestionario de empresa). Sin streaming; la clave va en un header.
- **Email**: Resend (invitaciones propias —token en `clarity_auth.invitations`, incluida la del responsable de una empresa nueva, con rol `admin`—, aviso de conflicto de cargo y enlaces de creación de contraseña del login heredado). La clave sale solo de `RESEND_API_KEY`.

## Estructura de carpetas

```
Clarity/
├── backend/
│   ├── config/                # Supabase (public + clarity_auth), WorkOS, validación de env
│   ├── middleware/             # session.js, requireAuth.js, requireAdmin.js
│   ├── routes/                 # Endpoints por dominio (auth, admin/*, cursos, usuarios, tickets, taxonomía, laboratorio...)
│   ├── services/                # Lógica de negocio y acceso a Supabase/WorkOS
│   └── sql/                     # Migraciones versionadas (ver "Base de datos" más abajo)
└── src/
    ├── auth/                   # AuthContext/useAuth/ProtectedRoute — sesión del lado del cliente
    ├── components/              # Componentes de UI reutilizables (ui, form, feedback, layout)
    └── pages/
        ├── DashboardDeveloper/    # Panel del rol Developer (Cursos, Usuarios, Laboratorio, Tickets, Settings)
        │   └── Usuarios/           # Empresas / Usuarios / Administradores — consume /api/admin/*
        ├── DashboardAdmin/         # Panel del rol Admin (incluye InfoEmpresa/)
        ├── CompanyOnboarding/      # Cuestionario obligatorio del responsable de la empresa (primer ingreso)
        ├── CompanyContext/         # Formulario, vista y servicio de la información de la empresa (reutilizados)
        ├── DashboardEmployee/      # Panel del rol Employee
        ├── AcceptInvite/, AcceptInviteSuccess/   # Aceptar una invitación y quedar con acceso
        ├── Login/, ForgotPassword/, CreatePassword/   # Login heredado por contraseña (en retiro)
        └── UIKit.jsx                # Catálogo visual de componentes (solo en desarrollo: /ui-kit)
```

## Requisitos previos

- Node.js 18+
- Un proyecto de Supabase con las tablas usadas por `backend/services/*.js` (usuarios, empresas, cursos, tickets, taxonomía de habilidades, exámenes diagnósticos, etc.) más el schema `clarity_auth` (empresas/invitaciones/registros de empleados).
- Un proyecto de [WorkOS](https://workos.com) con **User Management** habilitado, una Organization creada para el equipo interno de Clarity y el redirect de callback registrado (ver más abajo). Sin esto el backend no arranca.
- (Opcional pero recomendado) una API key de Google Gemini y de Resend

## Puesta en marcha

Hay un único `.env`, ubicado en `Clarity/.env` (no en `Clarity/backend/`) — tanto Vite como el backend leen de ahí (el backend resuelve la ruta explícitamente en `backend/config/supabase.js` e `backend/index.js`, sin importar desde qué carpeta se arranque).

### 1. Instalar dependencias

```bash
cd Clarity
npm install
npm install --prefix backend
```

### 2. Crear `Clarity/.env`

Copiar [`Clarity/.env.example`](.env.example) a `Clarity/.env` y completar cada
variable — el archivo ya trae un comentario por bloque explicando de dónde
sale cada una (Supabase, WorkOS, Gemini, Resend). Las dos que rompen el arranque
si faltan son las de Supabase y **todas** las `WORKOS_*` (`backend/config/env.js`
las valida con `zod` al levantar el proceso, antes de aceptar el primer request).

> Solo `VITE_API_URL` queda expuesta al bundle del navegador (Vite solo publica variables con prefijo `VITE_`). El resto de las claves solo las lee el proceso de Node del backend.

> El backend usa la **service role key** de Supabase para todas sus consultas (ver `backend/config/supabase.js`), es decir que Row Level Security no aplica sobre estas llamadas: el control de acceso depende de la lógica de las rutas Express (`requireAuth`/`requireAdmin`), no de la base de datos. El propio `supabase.js` valida al arrancar que la clave puesta ahí sea realmente una `service_role` key (y no una `anon` key mal etiquetada) y avisa por consola si no lo es.

En WorkOS, además: crear una Organization para el equipo interno de Clarity
(su id va en `WORKOS_CLARITY_ORGANIZATION_ID`) y registrar
`http://localhost:3001/api/auth/callback` en **Configuration → Redirects**
antes de probar el login con Google.

### 3. Levantar todo

```bash
npm run dev:all
```

Levanta frontend (`http://localhost:5173`) y backend (`http://localhost:3001`) juntos con un solo comando. También se pueden levantar por separado:

```bash
npm run dev           # solo frontend
npm run dev:backend   # solo backend
```

Otros scripts disponibles: `npm run build` (build de producción), `npm run preview` (sirve el build), `npm run lint` (ESLint).

## Roles de la plataforma

La identidad vive en WorkOS; el rol lo determina la membresía, no un campo
suelto (ver `backend/services/identityService.js`):

| Rol | Cómo se obtiene | Qué hace |
|---|---|---|
| **Developer** | Membresía activa en la Organization interna de Clarity (`WORKOS_CLARITY_ORGANIZATION_ID`) | Administra el catálogo de cursos (con editor WYSIWYG y quizzes), usuarios/empresas (pestañas Empresas/Usuarios/Administradores), taxonomía de habilidades, el Laboratorio de diagnóstico por cargo y los tickets de soporte. |
| **Admin** | Membresía en una Organization de empresa cliente, con rol `admin` (el responsable la recibe al aceptar su invitación, que además activa la empresa) | Vista de cliente: en su primer ingreso completa el cuestionario de información de la empresa (obligatorio, con reescritura por IA) y luego puede consultarlo y editarlo en «Información de la empresa»; gestiona colaboradores y los cursos propios dentro del cupo de su empresa, ve métricas y usa soporte. |
| **Usuario** (Employee) | Membresía en una Organization de empresa cliente | Explora cursos disponibles, guarda objetivos personales, se inscribe voluntariamente y toma cursos asignados; ve su progreso y diagnóstico de habilidades. |

Dos usuarios siguen entrando por el login heredado con contraseña mientras se
completa su migración a WorkOS — ver la Fase 6 de `MIGRATION_PLAN.md` para el
estado exacto y qué falta para retirarlo del todo.

## Base de datos

La primera entrega de cursos incorpora visibilidad, cupos, objetivos personales y exploración con inscripción. Las migraciones `0017` y `0018` (antes 0005 y 0006) ya se aplicaron al Supabase conectado; otros entornos deben aplicarlas en orden. Los cursos no se marcan como libres o de refuerzo al crearlos: la relación se calcula por trabajador. Las necesidades de aprendizaje pueden generar asignaciones al publicarse un curso que las cubra; la asignación manual por empresa requiere `0033_company_course_assignments.sql`.

### Examen diagnóstico

El examen diagnóstico (Laboratorio, Developer) lo genera siempre Gemini, sin preguntas de respaldo: si la API falla, se muestra el error y se reintenta. Cada persona tiene versiones del examen; se conservan la vigente y las 2 anteriores (`MAX_VERSIONS` en `backend/services/diagnostic/diagnosticRetention.js`) y el Developer puede descargar un informe PDF por versión. La trabajadora responde el examen en **Evaluaciones**; el servidor lo califica y la versión siguiente usa esos resultados y los cursos tomados. Si cambia de cargo, el examen anterior sin responder deja de ofrecerse y el equipo de Clarity prepara otra versión con las habilidades del cargo nuevo. Requiere la migración `0019_diagnostic_versions.sql` (ya aplicada al Supabase conectado). Un examen completo se pide a Gemini en una sola petición (unos 25 s para 9 competencias). Google retira modelos con frecuencia y el plan gratuito limita las peticiones por día y por modelo: los modelos están en `backend/services/gemini/geminiAdapter.js` (los "lite" van primero), un modelo sin cuota se pausa solo hasta que se renueve y se puede fijar uno con la variable `GEMINI_MODEL` en `Clarity/.env`. Para quitar el límite diario, activa la facturación en Google AI Studio.

### Borrado de usuarios

Eliminar una cuenta (Usuarios → Eliminar cuenta) borra todo lo suyo: su cuenta de WorkOS, su fila en `public.users` y, por cascada en la base (migración `0020_user_deletion_cascade.sql`, ya aplicada al Supabase conectado), sus exámenes diagnósticos con resultados, inscripciones, objetivos personales, tickets con su actividad y sus borradores de cursos; además su nómina, invitaciones y perfil en ClarityAuth (`backend/services/userPurgeService.js`). Lo que creó para otras personas o para la empresa (cursos publicados, exámenes de otros, competencias aprobadas) se conserva sin su nombre. Los datos propios se borran antes que la cuenta de WorkOS y los errores no se ignoran, así que un fallo se puede reintentar. Los campos que solo registran quién hizo una acción en ClarityAuth (`invited_by_email`, `uploaded_by_email`, `completed_by_email`, `admin_email`) no se tocan.

### Correos del sistema

Settings → **Correos del sistema** muestra los correos que la app envía de verdad (invitación y aviso de cargo en conflicto), con cuándo salen, a quién llegan, su remitente (`RESEND_FROM_EMAIL`), una vista previa y un envío de prueba. La lista sale de `backend/services/email/emailCatalog.js`: si se agrega un correo nuevo a la app, hay que registrarlo ahí. Todos comparten el diseño de `emailLayout.js`, con el logo como imagen adjunta incrustada (`backend/assets/email/logo.png`); si se define `EMAIL_LOGO_URL` se usa esa URL pública en su lugar. Las plantillas de bienvenida con contraseña y de curso asignado que había antes se quitaron de la pantalla porque ningún flujo vigente las usa (la tabla `email_templates` ni siquiera existe).

El esquema de Supabase se administra en gran parte a mano desde el panel, pero
algunos cambios sí quedan versionados en [`backend/sql/`](backend/sql/) — los
archivos numerados (`0001_...`) son migraciones para correr tal cual, en
orden, en el SQL Editor de Supabase.

La `0005_company_context.sql` agrega `invitations.role_slug` y la tabla
`clarity_auth.company_context` (respuestas del cuestionario: por pregunta se
guarda el texto `original` y el `final` aprobado). **Hay que correrla antes de
desplegar el backend**: sin la columna, las invitaciones fallan.

### Esquema y migraciones (`backend/db`)

`backend/db/schema/` es el esquema completo para una base nueva (se ejecutan los archivos en orden). Los cambios sobre una base que ya existe van en `backend/db/migrations/`, numerados, idempotentes y en una sola transacción; se pegan en el SQL Editor de Supabase, siempre primero en dev. La `0001_revision_final.sql` cierra los hallazgos de datos de la Ronda 4 (ver `PENDIENTES_AUDITORIA.md`) y **hay que correrla antes de desplegar el backend**: el envío del examen y la edición de grupos llaman a funciones que crea. Las pruebas de `backend/tests/sql` montan el esquema y la migración en una base en memoria (PGlite). Lo que se dice arriba de `backend/sql/` y de `clarity_auth` es histórico: ese esquema ya no existe.

## Notas conocidas

- El backend usa la clave `service_role`, por lo que el control de acceso de cada petición depende de Express. La migración `0013_close_open_policies.sql` contiene el cierre de políticas públicas; para comprobar el estado **real** de RLS, permisos y políticas de Storage del proyecto conectado, usa `backend/sql/diagnostics/0033_storage_and_integrity_readonly.sql`. No deduzcas ese estado de la existencia del archivo SQL.
- Las capturas de tickets requieren `backend/sql/0032_ticket_attachments.sql`: crea un bucket privado separado de `course-images` y la columna `tickets.attachment_path`. El backend no guarda base64 ni usa el bucket público para capturas de soporte. Revisa la auditoría en `backend/sql/diagnostics/0033_database_audit_2026-11-29.md` antes de aplicar migraciones pendientes.
- Las asignaciones obligatorias de Formación requieren `backend/sql/0033_company_course_assignments.sql`. El administrador puede seleccionar toda la plantilla activa o algunas personas y fijar o editar un plazo sin reiniciar el avance del curso. Los administradores aparecen como destinatarios solo cuando la empresa tiene activada la opción «Administradores también se capacitan»; la función de base de datos vuelve a comprobar esa condición al guardar.
