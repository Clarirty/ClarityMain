# Pendientes de la auditoría

Se actualiza al cerrar cada fase. **La ronda más reciente es la Ronda 4 (al final de este archivo): revisión final y pruebas en vivo.** Rama de trabajo actual: `audit/ronda3` (sobre `merge/ana`, que ya contiene a `audit/hardening` y a `master`). El merge a `master` se hace al final, revisando esta lista; nada se ha subido a GitHub.

## Orden sugerido para cerrar

1. Probar a mano (lista más abajo) en tu entorno de desarrollo, sobre todo: login con Google, **aceptar una invitación real**, un video de lección, crear y editar un curso.
2. Ejecutar `backend/sql/0013_close_open_policies.sql` en Supabase (con copia de seguridad) y correr sus consultas de comprobación.
3. Decidir si ejecutar `backend/sql/0014_drop_legacy_password_column.sql` (borra los hashes del login retirado; irreversible).
4. Merge de `audit/ronda3` a `master` (incluye todo lo anterior).
5. En producción: definir `TRUST_PROXY` si hay proxy, y permitir el acceso a `cdn.sheetjs.com` en la instalación.

## Para ti (acciones fuera del código)

- [x] Ejecutado en Supabase: 0013 (más el cierre de la vista `skills_taxonomy_flat`), 0015 (8 índices únicos, sin duplicados previos), 0016 (registro de auditoría) y 0014 (columna `users.password` borrada, sin copia de seguridad por decisión del dueño). Las consultas de comprobación dieron 0 en tablas sin RLS, permisos públicos y políticas abiertas.
- [x] *(obsoleto: el rediseño de la base eliminó `clarity_auth`; el backend usa solo `public`)* `public` y `clarity_auth` deben estar en "Exposed schemas"; la seguridad la dan el RLS y la ausencia de permisos públicos, ya comprobados.
- [ ] Probar a mano lo que las pruebas automáticas no cubren: login con Google, borrar una empresa de prueba, suspender a un miembro, revocar una invitación, crear un ticket como Developer y como admin de empresa.
- [ ] Probar a mano la Fase 5: abrir un curso existente con imágenes, cajas de idea clave, código y texto alineado, en el visor y en el editor, y comprobar que se ve igual que antes. Abrir la vista previa de una plantilla de correo.
- [ ] Merge de `audit/ronda3` a `master` al final (ya incluye `audit/hardening`).

## Funcionalidad que falta o decisiones de producto

- [ ] **No existe pantalla de tickets para empleados.** El backend ya permite que creen y vean sus tickets (Fase 3), pero la interfaz solo existe para Developer (Tickets) y Admin de empresa (Soporte).
- [ ] La plantilla de correo `user_welcome` y `sendWelcomeUserEmail` mencionan un enlace de creación de contraseña (`/create-password`) que ya no existe. Nadie los envía hoy. Decidir si se eliminan o se reescriben.
- [ ] Listado de empresas de WorkOS limitado a 100: si hay más, las rutas de empresas responden 404 para las que no aparecen. Hay que paginar ese listado si el volumen crece.
- [ ] Probar a mano lo que cambió en la tanda C: reproducir un video de una lección (el botón Siguiente se habilita al 90 %), crear y editar un curso (el borrador se recupera al volver), arrastrar para reordenar piezas de contenido, abrir y editar una habilidad de la taxonomía, cambiar el filtro de estado de los tickets, y abrir un examen del laboratorio para editarlo.
- [ ] **El panel del empleado usa datos de ejemplo.** `employeeDashboardService.js` devuelve datos fijos (`MOCK_DASHBOARD_DATA`: progreso 68 %, cursos asignados 5, etc.) con una espera simulada; no consulta al backend. Es una funcionalidad por construir, no un fallo de esta auditoría.
- [ ] Quedan 3 advertencias de lint de dependencias de efectos (`react-hooks/exhaustive-deps`); no son errores y arreglarlas puede cambiar cuándo se ejecutan los efectos.
- [ ] Probar a mano la carga por panel: entrar a cada panel y cambiar de sección. Con conexión lenta debe verse el indicador solo en el área de contenido, sin que desaparezca el menú lateral. Tras un despliegue nuevo, una pestaña que llevaba abierta mucho tiempo puede pedir un trozo con nombre antiguo y fallar: basta recargar la página.
- [ ] Probar a mano el cliente HTTP común: iniciar sesión, abrir cada panel (Developer, Admin, Proveedor, Empleado), crear/editar algo en cada uno, cerrar sesión; y **aceptar una invitación real** (es lo que más depende de la cookie). Con el backend apagado, abrir la app debe mostrar la pantalla "Algo salió mal" y no el login.
- [ ] Probar a mano la tanda B: iniciar sesión con Google (con y sin `returnTo`), aceptar una invitación real, y cerrar sesión. Abrir dos pestañas de login a la vez: la primera en terminar fallará con "no pudimos iniciar tu sesión" porque solo se guarda un nonce a la vez; basta con volver a iniciar sesión.
- [ ] Los estados `state` de OAuth que estaban en curso al desplegar dejan de valer: quien estaba a mitad de un login tendrá que repetirlo una vez.
- [ ] Varias rutas de `authRoutes.js` (onboarding, cargo, etc.) siguen siendo `async` sin envoltorio de errores. Los de login, callback, invitaciones y logout ya usan `asyncRoute`; el resto conviene migrarlos.
- [ ] **Producción:** si el backend va detrás de un proxy, definir `TRUST_PROXY` (ver `.env.example`); sin eso el límite de peticiones cuenta la IP del proxy.
- [x] (Fase 18) El arranque ahora falla si falta la clave de servicio de Supabase.
- [ ] Rutas `/api/admin/admins/:membershipId/*`: no comprueban que la membresía sea de la organización interna (el efecto es limitado, solo admins internos).

- [x] (Fase 17) El HTML de los cursos también se sanea en el backend al guardar; los 3 cursos que había ya estaban limpios.
- [ ] Las pruebas del frontend se ejecutan con `npm test` en `Clarity/` (hoy solo cubren el sanitizador); las del backend con `npm test` en `Clarity/backend`.

- [ ] **Decisión de producto (tanda A):** el equipo de Clarity ya no puede editar el contenido ni borrar un curso de proveedor que esté en revisión o aprobado (para corregirlo, el proveedor crea una versión nueva). Sí puede editar y borrar los que están en borrador o rechazados, y puede archivar o despublicar con el cambio de estado. Si necesitan poder corregir cursos aprobados directamente, hay que decidir cómo.
- [ ] Dos versiones nuevas de un mismo curso pueden crearse a la vez (doble clic): hace falta un índice único parcial en la base de datos (SQL), no se hizo.
- [ ] Si falla el borrado final de un curso después de limpiar sus quizzes y habilidades (ventana de milisegundos), el curso queda sin quizzes. Una función en Postgres (RPC) lo haría atómico; requiere SQL.

- [ ] **Cambios de comportamiento de la tanda C que debes conocer:** (1) un Excel de empleados con más de 500 filas válidas ahora se rechaza con un mensaje, antes se descartaba el exceso sin avisar; (2) una fila con cédula de más de 30 caracteres, o nombre o cargo de más de 120, cuenta como inválida; (3) un Excel de cargos con un nombre de más de 120 caracteres o más de 500 cargos se rechaza; (4) la carga masiva de taxonomía admite hasta 1000 habilidades por envío; (5) si guardar una plantilla falla (por ejemplo, la tabla `email_templates` no existe) ahora se ve el error en vez de parecer que guardó.
- [ ] La carga masiva de taxonomía hace varias consultas por habilidad una tras otra: con cientos de filas puede tardar. Una carga por lotes o una función en Postgres lo resolvería.
- [ ] Las búsquedas por correo con `ilike` ahora escapan los comodines; si en el futuro se agregan más, usar `utils/escapeLike.js`.

- [ ] **`xlsx` (frontend) ahora viene de `cdn.sheetjs.com`**, no de npm (SheetJS dejó de publicar ahí). El `package-lock.json` guarda su hash de integridad, pero `npm install` necesita llegar a ese sitio: si se instala en un entorno sin acceso a internet general, hay que permitir `cdn.sheetjs.com` o guardar el `.tgz` en un repositorio propio.
- [ ] Probar a mano la importación de habilidades desde Excel: un `.xlsx`, un `.xls` antiguo y un `.csv` (por ejemplo exportado de Google Sheets, con tildes).
- [ ] **`uuid` (backend), riesgo aceptado:** el aviso afecta a `uuid` v3/v5/v6 con buffer; `exceljs` solo usa `v4()` sin buffer, así que no es explotable. El "arreglo" que sugiere npm es instalar `exceljs` 3.4.0, una versión anterior, y no se aplica. Reaparecerá en `npm audit`.
- [ ] Probar a mano tras la actualización de `react-router`: navegar entre secciones de cada panel, el botón atrás, recargar en una ruta interna, y las redirecciones por rol.
- [ ] `vite` pasó de 8.0.9 a 8.3.6 (solo desarrollo y compilación): comprobar `npm run dev` una vez.

## Solucionado

- [x] H-01 Toma de cuenta sin autenticación (OTP expuesto y `set-password` público): login heredado retirado. Commit `c6a47c5`.
- [x] H-06 Hash débil de contraseñas: desaparece con el login heredado.
- [x] H-02 / H-03 Borrado de la organización interna, membresías, cargos e invitaciones sin comprobar la empresa, y borrado de usuarios del equipo o de proveedores. Commit `da0e77a`.
- [x] H-04 Tickets accesibles entre empresas, y autor siempre asignado al primer usuario de la lista. Commit `fde4356`.
- [x] H-05 Listados de usuarios y empresas visibles para cualquier empleado. Commit `fde4356`.

- [x] H-07 / H-18 / H-23 Cabeceras de seguridad (`helmet`), límite de peticiones (general, rutas públicas de login e invitaciones, correos de prueba), tamaño de cuerpo según ruta, errores sin detalles internos, `session-debug` eliminado y logs con enlaces de contraseña eliminados (Fase 4).

- [x] H-08 XSS almacenado en cursos (visor de lecciones, carga del editor) y vista previa de plantillas (ahora en `iframe` aislado); H-09 HTML sin escapar en los correos de invitación, cargo en conflicto y prueba de plantillas (Fase 5).

- [x] H-12 / H-13 / H-14 Ciclo de vida de cursos (Fase 6, tanda A): el equipo de Clarity ya no puede publicar, editar ni borrar con `PUT`/`PATCH`/`DELETE` un curso de proveedor en revisión o aprobado; la comprobación de estado y de propiedad va dentro de la propia escritura (sin carrera con la aprobación); quizzes y habilidades se sincronizan sin perder datos (insertar antes de borrar, por diferencia) y los errores ya llegan a quien guarda; la decisión de una revisión exige haber tomado el curso, dentro del `UPDATE`.

- [x] H-15 / H-16 Invitaciones y login (Fase 6, tanda B): la invitación se reclama con una escritura condicionada a que siga pendiente (sin doble aceptación ni carrera con una revocación) y vuelve a pendiente si falla la membresía; el inicio de sesión con Google lleva un nonce ligado al navegador (contra login-CSRF) y un `returnTo` validado; el token de invitación se valida y se codifica en la URL de regreso; cerrar sesión revoca la sesión en WorkOS.

- [x] H-17 / H-19 / H-20 Validación de entradas (Fase 6, tanda C): taxonomía y plantillas de correo con esquemas zod (ids conocidos, longitudes, asunto en una línea, correo de prueba válido); un fallo al guardar una plantilla ya no se disfraza de éxito; las búsquedas `ilike` con correos y nombres escapan `_` y `%` (evita coincidir con otra persona); los Excel se inspeccionan antes de descomprimir (tipo, entradas, tamaño descomprimido declarado) y se acotan las filas y la longitud de cada dato; el nombre del archivo se sanea antes de guardarse; los datos que van dentro de un prompt de IA se limpian y acotan, y una reescritura desproporcionada se descarta.

- [x] H-11 Dependencias (Fase 7, parte 1): backend de 8 avisos a 1 (`body-parser`, `multer`, `proxy-addr` crítico, `qs`, `ws`, `zod` actualizados; `qs` de Express forzado a 6.16 con `overrides`); frontend de 4 a 1 (`react-router` a 7.18.5, y se quitó `@supabase/supabase-js`, que no se usaba y arrastraba `ws`).

- [x] H-11 `xlsx` (Fase 7, parte 2): actualizado a 0.20.3 (corrige prototype pollution y ReDoS); `npm audit` del frontend en 0. La lectura del archivo se extrajo a `parseTaxonomyFile` con 15 pruebas (xlsx, xls, csv, tsv, codificaciones, columnas), y la librería se carga solo al importar: el paquete principal bajó de 1.315 kB a 986 kB. De paso se corrigieron dos fallos que ya existían: un CSV en UTF-8 sin BOM (el de Google Sheets) mostraba las tildes rotas, y una columna "Subcategoría" antes de "Categoría" se tomaba como categoría.

- [x] H-21 Cliente HTTP común (Fase 8, tanda A): `src/lib/apiClient.js` con URL base única (adiós a los puertos 3001/5000 mezclados y al `undefined/...`), cookie de sesión siempre incluida, y aviso global: un 401 a mitad de uso lleva a "sesión vencida" y una cuenta suspendida o empresa inactiva se detecta al instante. Los 57 `fetch` de 14 archivos migrados. Si el backend falla al consultar la identidad (caído, 500, sin conexión) ya no se manda al login como si no hubiera sesión, sino a la pantalla de error.
- [x] **Corrección de la tanda B de la Fase 6:** `AcceptInvite.jsx` llamaba a `/auth/accept-invite/:token` sin `credentials: "include"`. Como ese endpoint ahora guarda el nonce en la cookie de sesión, un `fetch` entre orígenes sin esa opción la descartaba y el callback habría rechazado la invitación. Quedó resuelto al migrar a `apiFetch`.

- [x] H-22 Carga por panel (Fase 8, tanda B): las páginas de Developer, Admin, Proveedor y Empleado y los pasos posteriores al login se descargan solo cuando alguien entra. El paquete principal pasó de 1.315 kB (sin cambios de la Fase 7) a 986 kB (con `xlsx` bajo demanda) y ahora a **236 kB**; `recharts` (299 kB) solo viaja con las páginas del empleado que lo usan. Dentro de cada panel el menú lateral se queda y solo el área de contenido muestra el indicador. Una prueba de humo recorre las 18 rutas de los 4 paneles con la sesión de su rol.
- [x] De paso se corrigió que `Onboarding` y `CargoConflict` guardaran el cuerpo de un error del servidor como si fuera la lista de cargos.

- [x] H-24 / lint (Fase 8, tanda C): **de 39 errores de lint a 0** (y de 10 advertencias a 5). Se quitó estado y variables que no se leían (incluido el progreso del video, que se guardaba sin usarse), se ordenaron declaraciones (`Select`, `ToastProvider`), el hook `useToast` pasó a su propio archivo, y los 11 efectos que escribían estado se reemplazaron: las cargas de datos son cadenas de promesas (el indicador de "cargando" se marca fuera de los efectos) y el estado que se copiaba de props se reinicia durante el render. Se eliminó `getCurrentEmployee` (leía `localStorage` y nadie lo llamaba) y el enlace a `/ui-kit` ya no sale en producción. Cada archivo con lógica de estado tiene ahora pruebas que fijan su comportamiento (`LessonPlayer`, `Toast`, `TicketsManagement`, `TicketDetails`, `SkillFormModal`, `StepContent`, `CourseWizard`, `useLaboratorio`).
- [x] De paso: un borrador guardado de curso en mal estado ya no rompe el asistente (antes lanzaba un error al leerlo).

- [x] Fase 9: validación final (ver el informe final en la conversación). Además se ajustó el registro de errores: un error del cliente (cuerpo demasiado grande, JSON mal formado) ahora deja una línea en el log y no una traza completa.

## Riesgos que quedan (no se tocaron o requieren una decisión)

- [x] **Base de datos:** políticas abiertas cerradas (0013) y hashes antiguos eliminados (0014).
- [ ] **N+1 y límites en el backend (H-25):** la carga masiva de taxonomía hace varias consultas por habilidad, el tablero del Developer trae tablas completas para contar (PostgREST corta en 1000 filas, así que las métricas pueden quedar cortas), y varias llamadas a WorkOS están limitadas a 100 resultados sin paginar.
- [x] El HTML de cursos se sanea también al guardar (Fase 17).
- [ ] **El límite de peticiones vive en memoria de cada proceso:** con varias instancias del backend cada una cuenta por separado.
- [ ] **Falta una prueba de extremo a extremo con un navegador** y pruebas contra una base de datos real; las pruebas del backend usan dobles de Supabase y WorkOS.
- [ ] **Mezcla de español e inglés en nombres de archivos y carpetas** (por ejemplo `DashboardProvider/Dashboard/DashboardProveedor.jsx`): es consistente por capas y no se cambió, porque renombrar rutas y carpetas es un cambio grande sin beneficio funcional.
- [ ] `npm audit` del backend seguirá mostrando 1 aviso moderado de `uuid` (no explotable, ver arriba).

## Ronda 2 (fases 10 en adelante)

- [x] Fase 10: **ningún archivo JS/JSX pasa de 300 líneas de código** y la regla `max-lines` de ESLint lo exige desde ahora. Se partieron `authRoutes`, `laboratoryService`, `courseService`, `CursosManagement`, `useLaboratorio`, `CourseWizard`, `StepContent`, `EmailTemplatesManager`, `CompanyDetailPanel` y `RichTextEditor`; las hojas de estilo de más de 400 líneas se dividieron en partes importadas en el mismo orden (contenido idéntico). De paso se unificó `formatDate` de Usuarios (estaba copiado 4 veces) y se corrigió que el diálogo de borrar un examen no se dibujaba.
- [x] Fase 11: **pruebas de los scripts SQL** con una base PostgreSQL en memoria (`@electric-sql/pglite`, solo desarrollo): el 0013 deja RLS activo, sin políticas ni permisos para `anon`/`authenticated`, y es repetible; el 0014 quita la columna y conserva los datos. Nuevo `backend/sql/diagnostics/0015_duplicates_readonly.sql` (solo lectura, con una prueba que lo garantiza): **ejecútalo en Supabase antes del 0015** y dime si alguna consulta devuelve filas.
- [x] Fase 12: **doble clic / doble Enter en el frontend.** Nuevo hook `useInFlight` (bloqueo síncrono por clave, no depende de que React vuelva a dibujar) aplicado a: crear ticket, guardar habilidad, guardar dato de empresa, resolver ticket y cambiar su estado, borrar ticket y examen, importar/borrar taxonomía (de paso el diálogo de borrar recibía `loading` y esperaba `isDeleting`, así que nunca mostraba el estado de carga), reenviar invitación y cambiar estado de proveedor, cambiar estado/«admins entrenan»/cargo/borrar empresa, agregar/subir/borrar cargos y revocar invitaciones. Pruebas que fallaban antes del arreglo: crear ticket y guardar habilidad llaman una sola vez con dos envíos seguidos.
- [x] Fase 13: **duplicados en el backend por peticiones simultáneas.** Crear categoría/subcategoría, vincular usuario, crear empresa de la app, asignar habilidades a un curso y crear habilidad ya reconocen el error de duplicado de la base (23505): reutilizan la fila que creó la otra petición o responden 409, en vez de fallar o duplicar. Funciona antes y después de ejecutar el 0015. Las invitaciones pendientes ya tenían índice único.
- [x] Fase 14: **script `backend/sql/0015_unique_indexes.sql`** (8 índices únicos: `users` por `workos_user_id` y correo, empresas por organización, categorías/subcategorías/habilidades por nombre sin distinguir mayúsculas, y habilidad por curso). Probado con la base en memoria (incluye el caso de datos ya duplicados: falla entero sin dejar nada a medias). **Se ejecuta al final, después del diagnóstico.** Los nombres de tablas y columnas se deducen del código: si Supabase rechaza alguno, hay que avisar.
- [x] Fase 15: **idempotencia de escrituras** (`backend/middleware/idempotency.js`, montado en `/api` salvo `/auth`). Un POST idéntico (misma sesión, ruta y cuerpo) que llega mientras el primero está en curso, o en los 2 s siguientes, recibe la misma respuesta sin ejecutarse otra vez; con la cabecera `Idempotency-Key` se reconoce hasta 10 min. Los errores del servidor no se guardan. Vive en memoria de cada proceso (los índices únicos del 0015 son la garantía con varias instancias). El cliente no necesita cambios: la huella del cuerpo basta contra el doble clic.
- [x] Fase 16: **registro de auditoría** (`middleware/auditTrail.js` + script `backend/sql/0016_audit_log.sql`): cada POST/PUT/PATCH/DELETE a administración, cursos, proveedores, taxonomía, plantillas, laboratorio, tickets y contexto de empresa deja una fila (quién, organización, método, ruta sin consulta, resultado, IP; sin cuerpo). Mejor esfuerzo: si la tabla aún no existe solo se avisa en el log. **Se activa al ejecutar el 0016.**
- [x] Fase 17: **el HTML de los cursos se sanea al guardar** (`backend/utils/sanitizeRichHtml.js`, con `sanitize-html`, misma lista permitida que el editor): al crear, actualizar y actualizar solo el contenido. Pruebas con 12 vectores de ataque (script, eventos, `javascript:`, iframe, svg, `data:` no imagen, estilos con `url()`/`position`/escapes CSS, formularios…). Para el HTML ya guardado: `node backend/scripts/sanitizeStoredCourses.js` (simulación) y con `--apply` para guardarlo — **lo ejecutas tú al final**.
- [x] Fase 18: **el backend ya no arranca sin la clave de servicio de Supabase** (antes caía en silencio a la clave pública; con el 0013 aplicado no habría funcionado igual) ni con una clave anon puesta como clave de servicio. **Límite por sesión** además del de IP (una empresa detrás de una misma salida ya no se cuenta junta). **Logs estructurados**: una línea JSON por petición con `X-Request-Id`, sin consulta ni cuerpo. Queda pendiente: el límite sigue en memoria de cada proceso (un almacén compartido en Supabase añadiría una consulta por petición; con una sola instancia no hace falta).
- [x] Fase 19: **CSP** como etiqueta meta en el HTML de producción (`tools/csp.js`; solo orígenes propios, la API configurada, Google Fonts y los reproductores de YouTube/Vimeo; sin scripts en línea ni `eval`). No se aplica en desarrollo. Una etiqueta meta no admite `frame-ancestors`: contra el enmarcado hace falta la cabecera en el servidor que sirva el frontend. **CI** en `.github/workflows/ci.yml` (lint, pruebas y build del frontend; pruebas del backend; `npm audit` de producción en nivel alto) y **Dependabot** semanal para ambos `package.json` y las Actions. Pruébalo: abre la app construida (`npm run build && npm run preview`) y revisa la consola del navegador por si bloquea algún recurso legítimo (videos, imágenes, fuentes).
- [x] Fase 20: validación final de la Ronda 2: lint sin errores, 208 pruebas de frontend, 255 del backend, build correcto, `npm audit` de producción sin vulnerabilidades graves. Las pruebas con base en memoria fallaban a veces si la máquina estaba ocupada (tiempos de espera); se subieron los límites.

## Para ejecutar al final (los corres tú en el SQL Editor de Supabase, en este orden)

1. `backend/sql/0013_close_open_policies.sql` (si no lo corriste ya) y comprobar que la app sigue funcionando.
2. `backend/sql/diagnostics/0015_duplicates_readonly.sql` (solo lectura): si alguna consulta devuelve filas, avisar antes de seguir.
3. `backend/sql/0015_unique_indexes.sql`.
4. `backend/sql/0016_audit_log.sql`.
5. `backend/sql/0014_drop_legacy_password_column.sql` (irreversible; solo si ya no se usará el acceso por contraseña).
6. En la carpeta `backend`: `node scripts/sanitizeStoredCourses.js` (simulación) y, si el resultado es el esperado, `node scripts/sanitizeStoredCourses.js --apply`.
- [x] Hallazgo al verificar en Supabase: la vista `public.skills_taxonomy_flat` (no se usa en el código) seguía legible con la clave pública, porque el 0013 solo recorría tablas y las vistas saltan el RLS. El 0013 ahora también cierra las vistas (retira permisos y activa `security_invoker`); con prueba.

## Estado al cerrar la Ronda 2

**Hecho y verificado:** fases 10 a 20 (archivos de hasta 300 líneas con regla de lint, pruebas de los scripts SQL, protección contra doble clic y duplicados en frontend y backend, índices únicos, idempotencia de POST, registro de auditoría, saneo del HTML al guardar, arranque estricto de Supabase, límite por sesión, logs estructurados, CSP, CI y Dependabot). Todos los scripts SQL ya están ejecutados en Supabase.

**Lo único que falta (acciones tuyas):**
- [ ] Pruebas manuales con el backend reiniciado: doble clic en "Enviar" de un ticket (debe crearse uno), guardar una habilidad, editar un curso, iniciar sesión con Google tras borrar la columna de contraseñas, y revisar que `clarity_auth.audit_log` recibe filas.
- [ ] Abrir la versión construida (`npm run build && npm run preview`) y mirar la consola del navegador: el CSP podría bloquear algún recurso legítimo (videos, imágenes, fuentes).
- [ ] Merge a `master` (lo hago cuando lo pidas; ahora es el de `audit/ronda3`).

**Límites conocidos (no se resolvieron):**
- [ ] La idempotencia y el límite de peticiones viven en memoria de cada proceso; con varias instancias del backend los índices únicos son la garantía. Un almacén compartido añadiría una consulta por petición.
- [ ] El CSP es una etiqueta meta: no cubre `frame-ancestors`; hace falta la cabecera en el servidor que sirva el frontend.
- [ ] Fuera del alcance de esta auditoría: MFA, rotación de claves, gestor de secretos, copias de seguridad, pentest externo, revisión de roles en WorkOS y alertas de plataforma.

## Ronda de UI/UX (rama `ui/a11y-cleanup`)

**Hecho y verificado (lint, 208+ pruebas de frontend, build):**
- [x] Fase A: hook `useDialog` (Escape solo en la capa superior, foco atrapado y devuelto, scroll con contador) aplicado a `Modal`, `SlideOver` y los dos modales del Laboratorio (que además quedan a la misma altura que `Modal`, así la confirmación de borrado ya no queda debajo). `Select` reescrito accesible (teclado, `combobox`/`listbox`, etiqueta asociada). Con pruebas en `Modal.test.jsx`.
- [x] Revisión de los `outline: none`: los 10 tienen foco de reemplazo (sombra o `:focus-within`); no se cambió nada.
- [x] Fase C: eliminado el `.btn` duplicado de `global.css` (el Navbar usa el componente `Button`), hover del botón primario sin salto ni brillo, `alert()` reemplazados por toast, tamaños de fuente en px pasados a rem (equivalentes exactos) y escala `--text-*` para CSS nuevo.

**Fase E (validación en navegador real con Playwright, API simulada con datos de ejemplo):**
- [x] Probado en Chromium: el modal se abre con foco dentro, bloquea el scroll, Tab no escapa, Escape cierra y devuelve el foco; el Select abre con Enter, elige con flechas y Escape; el botón "Entrar" del Navbar se ve bien sobre fondo oscuro.
- [x] Bug real: la pantalla de error global (ErrorBoundary, fuera del Router) usaba `<Link>` y fallaba otra vez, dejando la pantalla en blanco. Ahora usa enlaces normales fuera del Router (con prueba).
- [x] Cursos: la barra de filtros dejaba la búsqueda cortada y flechas pegadas al texto; el estado "Publicado" de la tarjeta no se leía sobre el azul de la portada (ahora va sobre una pastilla clara).
- [x] Móvil (375 px): sin desborde horizontal en Tickets (pestañas con scroll propio), Usuarios (pestañas con scroll) y panel Admin (tarjetas con `minmax(0,1fr)`, una columna bajo 480 px). Menos aire bajo el título en móvil.
- Barrido de 18 pantallas a 375, 768 y 1440 px: ya no queda ninguna con desborde horizontal. Algunas pantallas de Provider y Employee no se pudieron dibujar con mis datos simulados (formas de respuesta que no conozco): esas no se validaron.

**Fase B (tema único), hecha y comparada píxel a píxel:**
- [x] El tema se decide una vez en `<body>` (`App.jsx`): claro en todo menos `/`, `/ui-kit` y `/login` (oscuras). Los modales, el panel lateral y los avisos, que se dibujan en portales a `<body>`, heredan los mismos tokens: se quitó `theme-light` de los 4 `<main>` y del `SlideOver`, el bloque de tokens de `Modal.css` y los `!important` que existían solo para ganarle al tema. El `Toast` fija sus propios tokens para seguir oscuro.
- [x] 54 capturas (4 roles, páginas públicas, modales, panel lateral, confirmación, asistente; 1440 y 375 px) antes y después: 53 idénticas. La diferencia es deliberada: el botón "Cancelar" de los diálogos ahora se ve como los demás botones ghost de la página (antes era texto plano).
- Queda el `.theme-light` en las páginas independientes (Login, Onboarding, AcceptInvite, StatusPage, PageLoader): ya es redundante en casi todas, pero StatusPage y PageLoader se usan fuera de la app (ErrorBoundary) y lo necesitan.

**Sin hacer:**
- [ ] Revisar a ojo las pantallas de Provider y Employee con datos reales, la confirmación de borrado sobre los modales del Laboratorio y el recorrido completo del asistente de cursos.
- [ ] Navbar de dashboard en móvil: "Clarity Learning" y "Cerrar sesión" se parten en dos líneas a 375 px.
- [ ] Llevar los 50+ tamaños de fuente y los 9 breakpoints a la escala y los ~930 colores hex a tokens, mirando cada pantalla.
- [ ] D: auditoría visual fina de tablas, `StatCard` y densidad.

## Integración de la rama Ana (rama `merge/ana`, sin subir a GitHub)

Se integró `origin/Ana` (1 commit, 254 archivos) sobre `master`. Decisiones del dueño: correos = catálogo fijo de Ana (se quitó la edición de plantillas); Modal/Select/Sidebar = base propia + las opciones nuevas que usa Ana (`hideClose`, `closeOnEscape`, `disabled`); SQL de Ana renumerado después de los propios.

**Qué prevaleció**
- **Backend:** funcionalidad de Ana (cursos por empresa con RPC, aprendizaje, diagnóstico, laboratorio con versiones, tickets, correos) con mis protecciones encima: validación de entradas en tickets/laboratorio/cursos/correo de prueba, saneo del HTML al guardar, auditoría e idempotencia en las rutas nuevas, `denyProvider` y sesión WorkOS obligatoria en `requireCourseManager`. Un solo cliente de Gemini (`geminiClient.js`): clave en cabecera (no en la URL), pausas por cuota y `GeminiUnavailableError` de Ana, causas de fallo de la mía. Un solo saneador de HTML en el frontend (`sanitizeLessonHtml` delega en el de DOMPurify propio).
- **Cursos:** el módulo de gestión por empresa de Ana (cupo, audiencias, plazos, necesidades de contenido) sobre mi estructura (hooks y diálogos), y el flujo de proveedores con revisión intacto (los cursos con `provider_id` siguen por mis rutas). Al aprobar un curso de proveedor ahora también se marca `visibility = 'global'`.
- **Laboratorio:** el de Ana (versiones, regeneración por competencia, informe, retención) partido en hooks pequeños; el diálogo de borrar ahora borra la ficha con todas sus versiones.
- **Un bug de la rama de Ana corregido:** `PUT /api/courses/due-policy` quedaba tapada por la ruta `/:id` y respondía 400.
- **Pruebas (al momento de la integración):** frontend 218, backend 251 (vitest) + 290 de Ana (`node --test`); `npm test` en `backend/` corre las dos. Las cifras actuales están en «Estado al cerrar esta ronda» de la Ronda 3.

**SQL de Ana renumerado:** `0017_course_visibility_and_quotas` … `0025_learning_course_progress` (antes 0005–0013). El README de Ana dice que sus dos primeras migraciones ya se aplicaron al "Supabase conectado": hay que comprobar cuáles existen ya antes de ejecutar nada.

**Antes de usar en producción**
- [ ] Comprobar con la consulta de solo lectura qué scripts 0017–0025 ya están aplicados y ejecutar en orden los que falten (sin ellos fallan las rutas de cursos, aprendizaje, diagnóstico y tickets nuevos).
- [ ] Probar a mano: crear un curso como Admin de empresa (cupo), publicar para una empresa, aprobar un curso de proveedor, flujo del empleado (explorar, inscribirse, avance), laboratorio (generar, regenerar, guardar versión), ticket nuevo con aviso por correo, vista previa y envío de prueba de los correos.
- [ ] Revisar el CSP con las pantallas nuevas (`npm run build && npm run preview`).
- [x] **Edición de los correos reales** (a pedido del dueño, sobre el catálogo de Ana): en Settings → Correos del sistema se pueden editar el asunto, el título y los mensajes (principal y final) de cada correo que la app envía, con `{{datos}}`, `**negrita**` y botón «Restaurar original». Solo texto: se escapa todo, los datos deben existir en ese correo y el asunto/título van en una línea. Se guarda en `clarity_auth.email_overrides` (**script `backend/sql/0026_email_overrides.sql`, pendiente de ejecutar**; sin él los correos salen con su texto original y editar avisa qué falta). Los datos, botones y pie del correo no se editan. Todos los envíos (invitación, conflicto de cargo, necesidad de contenido, tickets) y el correo de prueba usan los textos editados.
- [x] **Editor de correos más claro**: lista de correos arriba, editor y vista previa en vivo lado a lado (borrador sin guardar, `POST /api/templates/:id/preview`), vista Escritorio/Móvil, aviso al cambiar de correo con cambios sin guardar, Descartar, "Editado" en la lista, avisos de configuración comunes en un solo banner y prueba de envío con el borrador.

## Ronda 3 (rama `audit/ronda3`, sobre `merge/ana`): hallazgos tras unir con Ana

Cuatro auditores en paralelo (seguridad 7,5 · calidad 7,5 · arquitectura 6,5 · rendimiento 6 → promedio 6,9). Lo siguiente se corrigió, una fase por commit y verificado con pruebas.

**Hecho**
- [x] **Fase 21 (seguridad):** tope por sesión y por hora (20) en las escrituras que mandan correo al equipo (crear ticket, pedir cupo, guardar contexto de aprendizaje); la clave del límite por sesión solo cuenta la cookie `clarity_session` (antes, añadir cookies basura daba cupo nuevo en cada petición); el asistente de aprendizaje suma topes diarios por persona (60) y por empresa (400) para que nadie agote la cuota de Gemini; el recorrido de claves vencidas del asistente ya no ocurre en cada consulta.
- [x] **Fase 22 (rendimiento y datos de más):** el catálogo del empleado no descarga el contenido de los cursos (usa `lesson_count`, ver 0028; sin la columna sigue funcionando como antes), usa mapas en vez de búsquedas repetidas y ya no entrega `audience_company_ids` (ids de otras empresas).
- [x] **Fase 23 (rendimiento y exactitud):** el tablero Developer cuenta en la base (antes bajaba tablas enteras y el límite de 1000 filas dejaba cifras cortas); la lista de cursos se pagina para no cortarse en 1000.
- [x] **Fase 24:** los correos de tickets salen en segundo plano (crear o responder un ticket ya no espera a Resend); una prueba de tickets que no comprobaba nada (`.catch` vacío) se corrigió.
- [x] **Fase 25:** script `0028_course_lesson_count_and_missing_indexes.sql` (columna generada `courses.lesson_count` e índices que faltan, cada uno solo si no existe ya uno que empiece por esa columna).
- [x] **Fase 26 (seguridad):** las escrituras de `/api` solo se aceptan si el `Origin` es el de la app (defensa CSRF para sitios hermanos).
- [x] **Fase 27 (calidad):** un solo envío a la vez (`useInFlight`) en cupo de cursos, plazos, objetivos de aprendizaje y envío de evaluación; el cuadro de notas del ticket ya no manda dos mensajes con dos Enter; el rastreo del video usa siempre el callback vigente; se borró la pantalla `CreatePassword` (sin ruta y con endpoints retirados). Avisos de lint: 6 → 3 (los que quedan son cargas al montar).
- [x] La prueba de los scripts de diagnóstico acepta consultas que empiezan con `with`.
- [x] **Fases 37–38 (progreso verificado por el servidor):** el navegador ya no declara qué bloques terminó. `POST /learning/enrollments/:id/blocks/:blockId/complete` registra un bloque (`learning_block_completions`) solo si cumple las reglas, y el curso se marca completado cuando todos los bloques están registrados; `POST .../blocks/:blockId/quiz` califica el quiz en el servidor (`learning_quiz_attempts`) y un bloque de quiz solo se completa con un intento aprobado (70 % o más); `PATCH .../progress` solo recuerda la posición. Reglas: tiempo mínimo desde el bloque anterior o desde la inscripción (lectura: 25 % del tiempo estimado a 200 palabras por minuto, entre 2 y 120 s; video: 20 s; constantes en `learningProgressService.js`), máximo 5 intentos de un quiz por hora, y el curso que recibe quien estudia ya no trae las respuestas correctas ni los datos internos (`audience_company_ids`, `created_by`, `owner_company_id`). El visor espera al servidor, avisa si no se puede avanzar y bloquea «Siguiente» hasta aprobar el quiz; la vista previa de quien crea o revisa el curso sigue calificando localmente. Límite que no se puede cerrar desde el servidor: que alguien haya VISTO de verdad un video o leído un texto lo reporta su navegador; el tiempo mínimo hace que falsificarlo cueste tiempo, no que sea imposible.
- [x] **Fase 39:** un Admin que solo puede leer un curso (global o de otra empresa) ya no recibe las respuestas de los quizzes ni datos internos, y de la audiencia solo ve su propia empresa (`courseManagementService.viewCourse` / `forViewer`; el equipo de Clarity y quien gestiona el curso lo ven completo).
- [x] **Fase 40:** `POST /api/tickets/:id/activity` y `PATCH /api/tickets/:id/status` tienen su propio tope de correo (60 por sesión y hora, más holgado para el soporte); el quiz solo dice qué preguntas acertó al aprobar (`results` es `null` si no aprueba) y tiene tope diario (15 intentos por módulo) además del horario (5).
- [x] **Fase 41:** cada clic en «Siguiente» hace una sola petición y 3 consultas (antes ~3 peticiones y ~10 consultas): los bloques completados vienen dentro de la consulta de la inscripción, el módulo siguiente se recuerda en la misma llamada (`next_block_id`), recordar la posición no descarga el contenido del curso y el catálogo solo se recarga al salir del curso.
- [x] **Fase 42:** 10 formularios usan el candado síncrono contra el doble envío (`useInFlight`): crear empresa/proveedor, invitar administrador y usuario, subir empleados, acciones de membresía, conflicto de cargo, onboarding de persona y de empresa, información de la empresa y cargo del equipo. (`CourseWizard` ya tenía su propio candado.)
- [x] **Fase 43:** pruebas HTTP del avance de cursos con sesión simulada (la base falsa ahora entiende `rpc`), y se quitó una prueba de título engañoso.
- [x] **Fase 44:** el resumen del equipo (`companyProfileService.team`) lee todo por páginas y pide los ids en grupos de 100 (probado con 250 personas y 1250 inscripciones).
- [x] **Fase 45:** el aviso de decisión de revisión, el de curso enviado a revisión y el de necesidad de contenido salen en segundo plano (`utils/background.js`). Siguen esperando A PROPÓSITO el correo de invitación (si falla se borra la invitación y hay que avisarle a quien invita) y el de conflicto de cargo (la persona espera la confirmación).
- [x] **Fase 46:** los listados de WorkOS (usuarios, organizaciones y miembros de una organización) se leen completos siguiendo el cursor (`utils/workosPages.js`); quedan sin paginar, a propósito, las membresías de UN usuario y el chequeo de «último administrador».
- [x] **Fase 47:** `statusError` (utils/httpErrors.js) reemplaza a `courseError` en los servicios de aprendizaje; el `ErrorBoundary` ya no importa una página (recibe `fallback`) y `src/architecture.test.js` vigila también que `components`, `features`, `lib`, `hooks` y `auth` no importen de `pages`.
- [x] **Fase 48:** los adjuntos de ticket solo aceptan imagen en base64 de hasta 5 MB o una imagen del almacenamiento público del propio proyecto (antes cualquier URL http y hasta 8 MB); el enlace de cuentas por correo no se hace si WorkOS marca el correo como no verificado (la sesión ahora guarda `emailVerified`; las sesiones ya abiertas no lo traen y siguen funcionando).
- [x] **Fase 49:** los topes de correo (crear ticket, pedir cupo, guardar contexto, responder o cambiar el estado de un ticket) cuentan por PERSONA y corren después de autenticar (antes la clave era la cookie sellada, que se reescribe al renovar el token y reiniciaba el tope); los cuerpos de hasta 10 MB (`/api/courses`, `/api/provider/courses`, `/api/tickets`) solo se leen de quien ya tiene sesión (`requireAuth` no repite el trabajo al montarse otra vez); un intento de quiz fallado ya no devuelve ni cuántas ni cuáles acertó (solo `passed: false`), y la pantalla dice «Necesitas al menos 70 %».
- [x] **Fase 50:** candado síncrono (`useInFlight`) en las acciones de cursos (`useCourseActions`: eliminar, enviar a revisión, decidir, tomar/liberar/retirar, versión nueva), en el borrado de cuentas (`UserDetailPanel`) y en la descarga del informe del laboratorio (que además se quedaba cargando si fallaba); pruebas de idempotencia del avance, de errores reales de las rutas de cursos y de cada uno de esos candados; los 3 avisos de lint que quedaban se documentaron (son cargas al abrir la pantalla: volverlas dependencias reiniciaría la carga en bucle). Lint: 0 avisos.
- [x] **Fase 51:** `uuidSchema` pasa a `backend/validations/ids.js` y el alias `courseError` desaparece (se usa `statusError` en todo el backend); `backend/tests/architecture.test.js` vigila que las rutas no importen ni usen el cliente de la base y que los servicios no dependan de las rutas.
- [x] **Fase 52:** completar un módulo ya no descarga el contenido del curso en cada clic (los bloques, reducidos a lo necesario para validar, se guardan un minuto en memoria) y las listas de cursos piden a la base todo menos el contenido (las columnas se descubren una vez por conexión leyendo una fila; sin `lesson_count` se lee todo como antes).
- [x] **Fase 53:** guardar o borrar un curso descarta al instante la memoria corta de bloques del avance (`courseContentVersion`; otra instancia del servidor tarda hasta un minuto); se borró el código sin dueño (`recommended_improvements.sql`, `sanitizeStoredCourses.js` y su prueba).
- [x] **Ronda de seguridad (auditoría 4, fases 54–61):**
  - **54:** rechazar el borrado de alguien del equipo o de un proveedor ya no purga sus datos antes de decir que no.
  - **55:** tope de intentos de quiz por persona y evaluación (8/hora) ANTES de la ruta: el servicio cuenta leyendo y luego insertando, y una ráfaga de 100 peticiones lo esquivaba. El tope exacto (5/hora, 15/día) sigue siendo el del servicio; hacerlo atómico del todo pide un RPC (ver abierto).
  - **56:** el token de invitación se enmascara en los logs (`/accept-invite/:token`); revocar solo afecta invitaciones pendientes.
  - **57:** al quitar acceso al equipo, la persona afectada sale de la membresía y no del cuerpo (se podía mandar el usuario de otra persona y saltarse el «no a uno mismo»).
  - **58:** borrar empresas, cuentas, administradores, exámenes y plantillas, y suspender administradores, exige el rol `admin` de la organización interna (`requireClarityAdmin`); cambios de membresía invalidan al instante la memoria de `requireAdmin`.
  - **59:** las imágenes subidas se identifican por su contenido (PNG/JPEG/GIF/WebP), la extensión ya no sale del nombre y el bucket `course-images` no se crea solo (debe existir).
  - **60:** los adjuntos de tickets solo pueden ser de `course-images/tickets/`; se rechazan escrituras con `Sec-Fetch-Site: cross-site` aunque no traigan `Origin`; el aviso de conflicto de cargo tiene tope de correos.
  - **61:** el cargo se busca en el laboratorio sin comodines de `ilike`; el tope de reescrituras con IA barre las claves vencidas (`createSlidingLimit`).
- [x] **Fase 62:** `0030` (ejecutado): el tope de intentos de quiz se cuenta y registra de forma atómica (`record_learning_quiz_attempt`, con la inscripción bloqueada); `submitQuiz` la usa y, si falta, avisa que hay que ejecutar el 0030. El limitador de la fase 55 queda como segunda capa. RLS comprobado en la base real (tablas, permisos, funciones y vistas).
- [x] **Fase 63:** `requireClarityAdmin` también en borrar membresía, cambiar rol de miembro, borrar cargo y revocar invitación de empresas, borrado de taxonomía (incluido el masivo) y reactivar/revocar invitaciones del equipo; `npm run test:unit` y `npm test` del backend ya no necesitan `.env` (`test/helpers/fakeEnv.js` rellena credenciales falsas, antes se caían 19 pruebas en un clon limpio).
- [ ] Seguridad abierta: `membershipService` importa de un middleware (mover la caché de membresías a su propio módulo y ampliar la guardia); la pantalla de Developer no oculta los botones de borrar a quien no es `admin` y sigue mandando `targetUserId`; `npm audit` marca 2 vulnerabilidades moderadas en `exceljs` (por `uuid`).
- Aceptado sin cambio (auditoría 4): historial del asistente enviado por el navegador (los ids se filtran contra lo permitido), ids de habilidades sin validar al aprobar cargos, datos de taxonomía en prompts (la salida se valida con zod), sesión copiada válida hasta que expire el token de acceso, `emailVerified` nulo en sesiones antiguas, estado de cuenta en caché 60 s en otras instancias (en la propia se invalida al suspender) y que se trate como activa si WorkOS falla.
- [x] **Fase 28:** el informe de empresa agrupa exámenes e inscripciones por persona una sola vez (antes buscaba en la lista completa por cada persona), con prueba del servicio. Los RPC por curso de `reconcileDiagnosticLearningNeeds` se dejan en serie A PROPÓSITO: en paralelo, dos cursos que cubren la misma necesidad inscribirían a la persona en los dos (hoy el primero la resuelve y el segundo ya no).
- [x] **Fase 29:** las listas de cursos (Developer, Admin y proveedor) no traen el contenido, solo `lesson_count`; el contenido completo se pide al abrir un curso para verlo o editarlo (`GET /courses/:id` y el nuevo `GET /provider/courses/:id`, que respeta la propiedad). La base sigue leyendo `*` (quitar columnas exige listarlas todas); lo que baja al navegador ya es liviano.
- [x] **Fase 30:** la lista del laboratorio no trae el texto de las preguntas (se piden al editar), lee los exámenes por páginas y pide los ids en grupos de 100.
- [x] **Fase 31:** las 8 rutas con la misma función `handle` usan un solo `routeHandler` (`utils/routeHandler.js`); cada una conserva su forma de responder errores (en el equipo de proveedores solo se muestran los errores propios, un error de WorkOS no se filtra).
- [x] **Fases 32–34:** las consultas de `companyProfileRoutes` (y ya no expone `workos_organization_id`), del pedido de cupo, la taxonomía y los cursos de proveedor de `courseRoutes`, y del onboarding pasan a servicios con pruebas. `employeeTemplateRoutes` no consulta la base (solo genera el Excel).
- [x] **Fases 35–36:** cursos, tickets y personas compartidos pasan a `src/features/{courses,tickets,people}` y el estilo común de los paneles a `components/layout`; ningún panel importa del panel Developer y una prueba (`src/architecture.test.js`) lo vigila.

**Para ejecutar (lo corres tú)**
- [x] `backend/sql/0028_course_lesson_count_and_missing_indexes.sql` (ya ejecutado).
- [x] `backend/sql/0029_learning_block_completions_and_quiz_attempts.sql`: **ya ejecutado**. Crea las tablas donde el servidor registra cada bloque completado y cada intento de quiz, y copia a ellas el avance que ya existía (nadie pierde lo que lleva). Sin él, completar un módulo o calificar un quiz responde un aviso de que falta ejecutarlo; el resto de la app sigue igual. Se puede repetir.

**Pendiente de decisión o de más trabajo**
- [ ] Informe de empresa: ya usa mapas; calcularlo en SQL solo hará falta con miles de personas.
- [ ] Índices duplicados en la base real (ver respuesta del bloque 4 del diagnóstico `0027`): hay que pegar ese resultado antes de borrar nada; los de uso en 0 no sirven de guía (las estadísticas están en 0 incluso en las llaves primarias).
- [ ] Verificar en Supabase que `diagnostic_exams` y `diagnostic_exam_questions` tengan RLS activo y sin permisos para anon (se crearon fuera de los scripts del repositorio).
- [ ] Arquitectura: volcar el esquema real como `0000_baseline.sql` (lo hace el dueño con `supabase db dump --schema public,clarity_auth -f 0000_baseline.sql`; hay que revisarlo antes de subirlo porque trae todo); decidir qué hacer con `courses.competencies` frente a `course_skills` y con las listas de uuid sin llave foránea (exige migrar datos).
- [ ] Menores: la idempotencia con `Idempotency-Key` explícita ignora el cuerpo (la clave va atada a la sesión, riesgo bajo); `companyProfileService.profile` entrega `special_permissions` y `user_limit` al Admin de su propia empresa; carrera de milisegundos en el tiempo mínimo de bloques (varias peticiones paralelas se comparan con la misma referencia: se exige el máximo y no la suma); bloques de un curso sin `id` o con `id` repetido usan su posición como clave (exigir ids únicos al guardar); cobertura de rutas sin prueba HTTP con sesión (`company-context`, `learning-insights`); accesibilidad de `CompanyContext` (`FactStrip`); cuatro formas de responder errores en el backend (`routeHandler`, `sendRouteError`, `sendDiagnosticError` y `actionResult` de `adminCompanyRoutes`) sin unificar a propósito; rutas de Ana con contexto de empresa (`catch` que traga errores reales en `companyContextService.readContext`).
- [ ] Rendimiento que NO se arregló: `listUsers` de WorkOS lee todos los usuarios y membresías en cada petición (una caché corta de 15–30 s mostraría datos viejos tras invitar o suspender; hay que decidir si se acepta o se invalida en cada mutación); `getAllMemberships` hace N llamadas a WorkOS (una por empresa) en paralelo y sin tope; los límites, la idempotencia y varias cachés viven en la memoria de cada instancia (con 2 o más instancias hay que moverlos a Redis o a una tabla compartida).
- [x] Código sin dueño borrado: `recommended_improvements.sql` (sus índices ya existen por 0015 y 0028) y `sanitizeStoredCourses.js` con su prueba (herramienta de uso único).
- [x] La memoria corta de bloques del avance se descarta al guardar o borrar un curso (`courseContentVersion`); el minuto solo cubre otra instancia del servidor.

**Estado al cerrar esta ronda:** eslint 0 errores y 0 avisos; frontend 296 pruebas; backend 427 (vitest) + 379 (`node --test`); build correcto. Puntaje de la última re-auditoría (hecha antes de la ronda de seguridad 54–61): seguridad 8,0 · calidad 8,0 · arquitectura 7,6 · rendimiento 7,3 (promedio 7,7; al empezar la ronda 6,9).

## Ronda 4 (revisión final, rama `integration/final` sobre `dev`): auditoría por rol, diseño, datos y pruebas en vivo

Ocho auditorías de código en paralelo (una por rol: visitante, Developer, admin de empresa, proveedor y empleado; más diseño, formularios y persistencia, y adversarial) y, después, cinco agentes de **pruebas en vivo contra el servidor real** con siete cuentas `[QA]` (WorkOS de pruebas y Supabase dev; ver «Entorno de pruebas»). Unos 120 hallazgos únicos; cada arreglo va en su rama, con prueba que falla sin el arreglo, y `integration/final` las reúne con los conflictos ya resueltos para entrar a `dev` de una vez. Los ids son de cada auditoría: «(en vivo)» marca los de las pruebas contra el servidor, que repiten prefijo con los de la revisión por código.

**Hecho: seguridad, permisos y aislamiento**
- [x] `fix/adv-01-async-routes` **ADV-01:** `safeRouter()` envuelve todos los handlers de los 27 routers; una ruta `async` ya no puede tumbar el proceso con una promesa rechazada. `unhandledRejection` se registra sin salir.
- [x] `fix/adv-02-clarity-admin` **ADV-02:** un `member` del equipo interno ya no borra cursos (incluidos los de proveedor), cambia cupos, cambia el estado de empresas y proveedores, suspende miembros de empresa ni invita al equipo (`requireClarityAdmin`). Las empresas siguen gestionando sus propios cursos.
- [x] `fix/adv-06-delete-company` **ADV-06:** `deleteCompany` comprueba el error de cada paso, desvincula tickets y cuentas y deja para el final lo irreversible (la organización de WorkOS); si algo falla antes, aborta y se puede reintentar.
- [x] `fix/adv-04-cambio-de-empresa` **ADV-04:** una persona sacada de una empresa e invitada a otra pasa a la nueva y rehace cargo y registro (antes quedaba atada a la anterior).
- [x] `fix/adv-05-invitacion-atomica` **ADV-05:** aceptar una invitación sin poder crear la fila del LMS devuelve la invitación a pendiente (antes quedaba aceptada sin cuenta).
- [x] `fix/prv-07-proveedor-sin-sondeo` **PRV-07:** el jefe de un proveedor ya no averigua si un correo pertenece a otra organización ni da acceso a cuentas ajenas (mensaje neutro).
- [x] `fix/emp-06-panel-empleado` **EMP-06, ADM-08:** `/employee` y su API son solo para quien se capacita (`requireLearner`), con el mismo criterio que el menú.
- [x] `fix/live-dev-02-07` **DEV-05 (en vivo):** cambiar `admins-train` y borrar tickets pasan a ser solo del rol `admin` del equipo. **DEV-06 (en vivo):** en una acción solo-admin, un `member` recibe 403 aunque la empresa o el id no existan (antes 404, que delataba cuáles existen; `utils/routeGuards.js`).
- [x] `fix/live-ids-tickets-destinatarios` un error interno de la base ya no muestra su código de Postgres (antes `23503` en la respuesta); **ADM-02 (en vivo):** un curso con destinatarios de otra empresa se rechaza ANTES de guardarse (antes respondía 400 pero quedaba creado y gastaba cupo).
- [x] `fix/vis-01-logout-suspendido`, `fix/vis-login-invitaciones` **VIS-01…04, VIS-08:** cerrar sesión funciona con la cuenta suspendida; mensajes correctos al cancelar Google, error de red distinto de «invitación no válida» y `returnTo` solo interno (sin redirección abierta).
- [x] `fix/dev-08-admins-train`, `fix/vis-09-10-adv-09` **VIS-05, VIS-09, VIS-10, ADV-09:** una sola renovación del token por sesión y un fallo pasajero ya no cierra la sesión; la membresía interna se cachea 30 s por persona (se limpia al cambiar el equipo); la invitación avisa de otra sesión abierta.

**Hecho: datos y validación**
- [x] `fix/db-migracion-0001` + `fix/funciones-atomicas` **PRV-01 (en vivo), DAT-06, DAT-07, DAT-09, ADV-13, DAT-10, DAT-14, ADV-12:** ver «Para ejecutar». El envío del examen y la edición de grupos usan funciones atómicas de la base.
- [x] `fix/adv-07-destinatarios-curso` **ADV-07, ADM-01:** cambiar estado o contenido de un curso no listado ya no borra a sus destinatarios.
- [x] `fix/adv-08-bloques-curso` **ADV-08**, `fix/prv-06-bloques-vacios` **PRV-06 (en vivo):** los cursos de proveedor y del equipo validan la estructura de sus bloques (quiz con respuesta dentro de rango, video http(s), lectura con texto); una lectura vacía, un quiz sin preguntas o un video sin enlace no se envían a revisión (el borrador sí puede estar a medias).
- [x] `fix/adv-10-onboarding-limites`, `fix/onboarding-cargo-atomico` **ADV-10, VIS-06, EMP-02:** nombre y apellido de hasta 100 caracteres; el cargo no se cambia una vez confirmado; el cargo se guarda antes de cerrar el onboarding.
- [x] `fix/dat-01-invitacion-topes`, `fix/dat-02-excel-empleados`, `fix/dat-04-validacion-curso`, `fix/dat-05-11-validaciones` **DAT-01, 02, 04, 05, 11:** topes (cédula 40, nombre 200, correo 320), la nómina se guarda antes de mandar el correo, el Excel da el motivo de cada fila descartada y ya no pisa cargos, y nivel/versión/duración/ids dan 400 y no 500.
- [x] `fix/live-api-errores`, `fix/live-ids-tickets-destinatarios`, `fix/live-dev-02-07` **(en vivo):** las rutas `/api/*` que no existen responden JSON; los `PATCH` de estado y contenido de un curso de empresa validan el cuerpo (un cuerpo vacío despublicaba el curso o lo vaciaba); `level` vacío ya no da 500; ids que no son uuid dan 404 y no 500; ticket con empresa inexistente da 404; proveedor o administrador inexistentes dan 404; editar un curso sin mandar estado, duración, plazo o audiencia los conserva; los avisos de validación salen en español; el tope de un comentario de ticket es 2000 en el esquema y en el servicio; correo de invitación de instructor hasta 254; la portada solo admite imagen o dirección http(s).
- [x] `fix/dat-03-portada-liviana` **DAT-03 (parcial):** la portada se reduce a 960 px y JPEG 82 % en el navegador antes de guardarse. NO se movió a Storage (ver «Pendiente de decisión»).

**Hecho: panel y accesibilidad**
- [x] `fix/adm-cifras-panel` **ADM-05, 06, 07:** las cifras del panel y del informe de empresa se leen por páginas (con más de 1000 filas salían cortas) y solo cuentan a quienes se capacitan; un Admin que no se capacita no figura como empleado sin diagnóstico; el Admin que se capacita aparece al asignar cursos y se avisa si se marcan más de 200 personas.
- [x] `fix/dev-panel-developer` **DEV-01, DEV-03, DEV-08:** un `member` no ve botones que el servidor le rechaza (`clarityRole` en `/auth/me`); borrar un curso con error no deja el diálogo en blanco; cambiar el estado de una empresa que no existe en el LMS devuelve error.
- [x] `fix/emp-textos-y-errores`, `fix/emp-evaluaciones-visor`, `fix/prv-equipo-version-cache` **EMP-01, 03, 04, 05, 08, 19, DIS-01, PRV-01, 04, 06 (revisión por código):** sin la nota interna «Audiencia pendiente» ni la sección «Sugeridos» que nunca se llenaba; el cargo en la cabecera; errores de carga con «Reintentar» en lugar de «no hay datos»; el examen ya enviado no entra en bucle; quiz sin preguntas; videos externos con confirmación manual; `/provider/equipo` solo para el jefe; la versión nueva conserva el plazo; un fallo pasajero no se cachea 60 s como «sin acceso».
- [x] `fix/dis-accesibilidad` **DIS-02 a DIS-07:** etiqueta y error enlazados en `Input` y `Textarea`, avisos anunciados a lectores de pantalla, menú lateral móvil (oculto del orden de Tab, Escape, fondo con nombre), filas con teclado, contraste del texto atenuado (de 4,44:1 a 5,06:1) y foco visible.
- [x] `feat/dev-login` **login de desarrollo:** `POST /api/auth/dev-login`, con sesiones reales de WorkOS de pruebas. Solo existe con TODAS estas guardas: `NODE_ENV=development`, fuera de Vercel, `ALLOW_DEV_LOGIN=true`, host de `SUPABASE_URL` igual a `DEV_SUPABASE_HOST`, clave de WorkOS `sk_test_`, `DEV_LOGIN_PASSWORD` definida y correo `@clarity-dev.test`. Con cualquier otra combinación la ruta no existe (404). Una prueba por guarda. **No activar en producción.**
- [x] **Integración:** `safeRouter` envolvía `requireClarityAdmin` y los `router.param` respondían 404 antes que el 403 del rol; `routeGuards.js` reconoce el middleware aunque esté envuelto. Se quitó `safeArray` (variable sin usar), el único error de lint que traía `dev`.

**Para ejecutar (lo corres tú; primero en dev)**
1. `backend/db/migrations/0001_revision_final.sql` en el SQL Editor de Supabase. Idempotente y en una sola transacción: si hay datos que la violan (versiones abiertas duplicadas o cargos de `job_title_skills` repetidos) se detiene con un mensaje claro y no cambia nada. **Ya aplicado en dev** (columna `diagnostic_exams.company_id` llena en todos los exámenes; funciones comprobadas contra datos `[QA]`). Pendiente en producción.
   - **Antes de desplegar el código de `fix/funciones-atomicas`:** ese código llama a `submit_diagnostic_exam` y `save_company_group`; sin el script, enviar un examen y guardar un grupo fallan.
   - Hace: un índice único para una sola versión abierta por curso (PRV-01), `support_tickets.description` obligatoria (DAT-14), no borrar un cargo con personas (DAT-10; `no action`, borrar una empresa entera sigue funcionando), coherencia del examen y su empresa (DAT-07), clave de `job_title_skills` en minúsculas (DAT-06), grupos atómicos y miembros siempre de la misma empresa (DAT-09, ADV-13) y las vistas cerradas para `anon` y `authenticated` (ADV-12, también en `99_security.sql`).
   - Probado sobre el esquema completo en `tests/sql/migration0001.test.js` (corre el script dos veces).
2. Comprobar que existe el bucket `course-images` (en dev no existía: las imágenes de portada y de contenido devuelven «Bucket not found»).
3. Revisar que en producción NO estén `ALLOW_DEV_LOGIN` ni `DEV_LOGIN_PASSWORD`.

**Pendiente de decisión (producto)**
- [ ] **Roles de `member`:** además de `admins-train` y borrar tickets (ya solo `admin`), un `member` todavía puede reclamar, aprobar y rechazar cursos de proveedor; aprobar publica el curso para todas las empresas. Recomendación: solo `admin`. Tampoco hay forma de promover a alguien del equipo a `admin` (el equipo nuevo nace siempre `member`).
- [ ] **Portada de curso (DAT-03):** el servidor impide a propósito subir portadas al bucket público (sería visible por enlace, incluso la de un borrador). Opciones: bucket privado con URLs firmadas (lo más seguro), bucket público solo para cursos publicados, o dejar la versión reducida.
- [ ] **DAT-08:** las columnas de empresa plan, límite de usuarios, renovación y permisos especiales no las escribe nadie y el límite no se aplica. Recomendación: ocultar el contador «N / límite» y decidir después de la entrega.
- [ ] **ADM-03:** el Admin ve los objetivos personales de cada empleado (recomendación: ocultarlos). **ADM-17:** la regla de «requiere atención» es muy sensible (recomendación: dejar los umbrales y mostrar el motivo).
- [ ] **VIS-07:** las páginas legales siguen como borrador; faltan razón social, NIT y domicilio. Bloqueante si el producto sale al público.
- [ ] Tope del título de curso: 100 en el esquema de empresa y 200 en el de equipo (recomendación: 100).

**Pendiente (código, sin decisión)**
- [x] **ADV-03:** el formulario público de Vercel (`api/access-requests.js`) ya tiene límite: 5 envíos aceptados por hora y por IP en cada instancia de la función (`utils/windowLimiter.js`, responde 429 con `Retry-After`) y un tope total de 30 solicitudes nuevas por hora contra la base, que sí vale para todas las instancias (`accessRequestService`, también para la ruta de Express). Los envíos inválidos o fallidos no gastan cupo. Ver «Ronda 6».
- [ ] El límite de 5 solicitudes por hora de `POST /api/access-requests` cuenta también las inválidas (`skipFailedRequests`), y `/api/taxonomy`, `/api/provider/taxonomy` y `/api/laboratory` leen hasta 2 MB de JSON antes de exigir sesión (`app.js`).
- [ ] `GET /api/courses` y `GET /api/tickets` no paginan; `limit` y `offset` se ignoran. `GET /api/tickets/:id` expone `attachment_path`.
- [ ] Accesibilidad que no se cubrió: el menú móvil abierto no atrapa el foco; las filas del panel de proveedor no son enlaces reales; quedan reglas de contraste con el gris claro en placeholders y textos sobre fondo oscuro. No se midió en el navegador.
- [ ] DEV-01 (revisión por código): los botones de retirar administradores y de eliminar cursos siguen visibles para un `member` (el servidor ya responde 403). DIS-01: faltan el detalle de empresa y las tarjetas de cargos.
- [ ] DEV-02 (revisión por código): sin promover a admin ni exigir que quede al menos uno; DEV-04: dejar a una empresa sin administrador.
- [ ] Deuda de diseño (DIS-08 a DIS-14) y las mejoras sueltas de las listas DAT-12 a 21, ADV-11 y 14, ADM, PRV, EMP y VIS.
- [ ] Higiene: quedan comentarios que mencionan `clarity_auth` (`app.js`, `config/workos.js`, `middleware/requireProvider.js`, `services/invitationEmailService.js`, `services/workosDataService.js`; no hay consultas a ese esquema), y este archivo, el README y `DISENO_EXAMENES_AUTOMATICOS.md` siguen hablando de él. El punto «Exposed schemas» de arriba está obsoleto.

**Entorno de pruebas (dev)**
- Siete cuentas `@clarity-dev.test` (Developer admin y member, admin y empleado de dos empresas, jefe de proveedor), con organizaciones `[QA] Empresa Alfa`, `[QA] Empresa Beta` y `[QA] Proveedor` en WorkOS de pruebas y Supabase dev. Se crean con scripts fuera del repositorio; el acceso es el login de desarrollo.
- Quedan en dev datos de las pruebas: dos tickets y un curso archivado `[QA-TEST]`. Puede haber salido algún correo a direcciones `@clarity-dev.test` y a `CLARITY_NOTIFICATIONS_EMAIL`.

**Estado al cerrar esta ronda:** eslint 0 errores y 0 avisos; frontend 96 archivos y 636 pruebas; backend 649 (vitest, incluye `tests/sql` sobre PGlite) + 622 (`node --test`); build correcto. Las pruebas en vivo fueron solo contra la API: no se abrió ninguna pantalla en un navegador, así que contraste real, responsive y el aspecto visual no se comprobaron.

## Ronda 5 (decisiones de producto y pendientes de código de la Ronda 4, rama `integration/ronda-5`)

Cierra lo que la Ronda 4 dejó abierto con las decisiones del dueño (recomendaciones aceptadas) y el código que no necesitaba decisión. Cada tema fue una rama desde `dev`, con prueba que falla sin el arreglo.

**Hecho**
- [x] `fix/member-permisos-revision` **Roles del `member` del equipo:** reclamar, soltar, aprobar y rechazar un curso de proveedor (aprobar lo publica para todas las empresas) y reactivar a un miembro de empresa son solo del rol `admin` (`requireClarityAdmin`). La interfaz ya no ofrece Aprobar, Rechazar ni Tomar revisión a un `member`. `clarityRole.js` se movió a `src/auth/` porque ahora lo usa una funcionalidad compartida.
- [x] `fix/producto-tope-titulo-limite` **Tope del título:** 100 caracteres también en el esquema del equipo (antes 200; el formulario y el esquema de empresa ya eran 100). **DAT-08:** el perfil de la empresa ya no muestra «N / límite» ni «Usuarios permitidos: Por definir», que nadie aplica; plan y renovación solo aparecen si alguien los definió. Las columnas siguen en la base.
- [x] `fix/producto-adm-privacidad-alertas` **ADM-03:** el contexto de una persona en el laboratorio de la empresa ya no trae su objetivo personal de aprendizaje (el examen lo sigue usando para generarse; el Developer lo sigue viendo). **ADM-17:** se mantienen los umbrales; Seguimiento muestra qué competencias están bajo el 70 % y con qué puntaje, y el texto de la sección ya no omite ese criterio.
- [x] `fix/limites-publicos-y-paginacion` el límite de 5 solicitudes por hora de `POST /api/access-requests` solo cuenta lo aceptado (`skipFailedRequests`); `/api/taxonomy`, `/api/provider/taxonomy` y `/api/laboratory` piden sesión antes de leer 2 MB (con `auditTrail` antes, para que un intento sin sesión siga quedando en `request_log`); `GET /api/courses` y `GET /api/tickets` aceptan `?limit=` (1 a 500) y `?offset=` (sin ellos devuelven todo, como antes; con ellos una página y `X-Total-Count`); `GET /api/tickets/:id` ya no expone `attachment_path`.
- [x] `fix/limpieza-clarity-auth` comentarios y documentos que nombraban el schema `clarity_auth` (ya no existe) ahora citan `user_invitations`, `providers`, `request_log`, `company_positions` y `company_profiles`. Se cierra el punto de «Higiene» de la Ronda 4.
- [x] **Datos de prueba en dev:** se borró el curso archivado `[QA-TEST] Curso uno`. No quedan tickets de las cuentas QA (la tabla está vacía). Siguen las siete cuentas `@clarity-dev.test` y sus organizaciones, que hacen falta para probar.

**Decidido sin cambio de código**
- Portada de curso: se entrega con la versión reducida (960 px, JPEG 82 %). Mover las portadas a un bucket privado con URLs firmadas queda para después de la entrega; en dev falta el bucket `course-images`, hay que revisar si existe en producción.

**Sigue pendiente**
- [ ] **VIS-07:** páginas legales como borrador; faltan razón social, NIT y domicilio. Bloqueante si el producto sale al público.
- [x] **ADV-03:** resuelto en la Ronda 6.
- [ ] Promover a alguien del equipo a `admin` y exigir que siempre quede uno (DEV-02 de la revisión por código); botones de retirar administradores y eliminar cursos que un `member` todavía ve (el servidor responde 403); menú móvil sin foco atrapado; filas del proveedor sin enlace real; contraste medido en el navegador.
- [ ] La paginación es del servidor: el frontend sigue pidiendo todo. Usarla en la interfaz (cargar más) es trabajo aparte. El corte es en memoria, no en la consulta SQL.
- [ ] Deuda de diseño (DIS-08 a DIS-14) y mejoras sueltas de las listas DAT-12 a 21, ADV-11 y 14, ADM, PRV, EMP y VIS.
- [ ] El título del curso a 100 caracteres rechaza al guardar un curso que ya tuviera 101 a 200 (la base aún admite 200). Revisar si existe alguno antes de desplegar.

**Estado al cerrar esta ronda:** eslint 0 errores; frontend 98 archivos y 643 pruebas; backend 674 (vitest, con `tests/sql` sobre PGlite) y 624 (`node --test`); build correcto. No hay migraciones nuevas: el script `0001_revision_final.sql` sigue siendo el único y ya está en dev.

## Ronda 6 (ADV-03: límite del formulario público en Vercel, rama `fix/adv-03-vercel-limite`)

**Hecho**
- [x] **Por IP, por instancia:** `api/access-requests.js` usa `createWindowLimiter` (5 por hora y por IP, la misma regla de la ruta de Express). Responde 429 con `Retry-After`. Solo cuenta lo aceptado (201); un formulario inválido o un fallo interno no gastan el cupo. La IP sale de `x-vercel-forwarded-for`, luego `x-forwarded-for` (la primera) y luego el socket.
- [x] **Total por hora, para todas las instancias:** `accessRequestService` rechaza con 429 (`ACCESS_REQUESTS_BUSY`) cuando ya hay 30 solicitudes en la última hora (`HOURLY_LIMIT`), sin importar quién las envíe. Una función de Vercel no comparte memoria entre instancias, así que el tope por IP por sí solo se evade con envíos desde varias IPs o contra varias instancias; este es el que acota el daño. No necesita migración: cuenta filas de `access_requests`.

**Límites que quedan**
- [ ] El tope por IP es por instancia caliente y se reinicia cuando Vercel recicla la función; no es una garantía global. Si hiciera falta un tope exacto por IP, hay que guardar un hash de la IP en `access_requests` (migración) o usar un almacén compartido (Upstash/Vercel KV) o el firewall de Vercel.
- [ ] Si llegaran 30 solicitudes legítimas en una hora, la 31 recibe 429 hasta que pase la hora. Con una landing es improbable; si hace falta, sube `HOURLY_LIMIT`.
