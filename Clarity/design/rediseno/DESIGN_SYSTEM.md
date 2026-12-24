# Clarity Learning · Design System (app autenticada)

Versión Fase 6 · 24 dic 2026. Fuente de tokens: `tokens.css`. La landing (`/`) y las páginas legales no usan este sistema y no cambian.

## Índice
1. Principios · 2. Coherencia (hallazgos) · 3. Tokens y tema · 4. Fundamentos de uso · 5. Componentes · 6. Patrones · 7. Responsive · 8. Accesibilidad · 9. Implementación · 10. Decisiones abiertas

## 1. Principios
1. **Herramienta de trabajo.** Bordes, capas y espacio antes que sombras y color.
2. **El color significa algo:** acción, estado, nivel o dato. Nunca va solo: lleva icono, texto o forma.
3. **Una sola forma de hacer cada cosa.** Antes de crear un componente, se amplía uno existente.
4. **Lo que un rol no puede hacer se oculta**; se deshabilita solo lo reversible, y se dice por qué.
5. **Nunca se pierde trabajo:** guardado visible, confirmación según la gravedad, historial.
6. **Cada pantalla tiene todos sus estados** y conserva su encabezado en todos ellos.
7. **Densidad según quién trabaja:** Developer y Admin densos; Employee con aire; Provider simple.

## 2. Coherencia entre paneles

| # | Pantalla | Problema | Gravedad | Corrección aplicada |
|---|---|---|---|---|
| H1 | Todos los paneles en tablet y móvil | Botones pequeños, chips, paginación, selects y enlaces de 18–32 px (768 casos) | Alta | Mínimo 40×40 px bajo 900 px de ancho; interruptores y «quitar etiqueta» amplían el área sin cambiar el dibujo |
| H2 | Calendario de racha | «Cumplido» y «día dorado» solo se distinguían por color | Alta | Marca ✓ y ★ en cada día y en la leyenda |
| H17 | Dashboard Employee (radar) | La etiqueta anunciaba «la tabla siguiente» y no había tabla | Alta | Control «Ver datos en tabla» bajo el radar y etiqueta corregida (la tabla se arma al implementar) |
| H3 | Admin, Developer, Employee, Provider y Cursos | Un mismo estado tenía icono o color distinto según la pantalla, o no tenía icono | Media | Una sola pareja color + icono por estado; «En progreso» pasa a «En curso» |
| H4 | Comprobaciones, guardado automático, avisos | Iconos de estado verdes y ámbar por debajo de 3:1 sobre claro | Media | Usan --success-fg y --warning-fg |
| H6 | Carga, error y sin permiso (Developer, Employee, Cursos) | El encabezado de página desaparecía; Admin sí lo conservaba | Media | El encabezado es fijo; solo el contenido muestra esqueleto o error |
| H7 | Estados de error y sin permiso | Cuatro redacciones distintas y títulos como «No pudimos cargar Tickets» | Media | Qué pasó · por qué · qué hacer, con la misma frase |
| H11 | Developer · correo mal configurado | Código técnico gris sobre fondo rojo suave por debajo de 4,5:1 | Media | Usa --danger-fg |
| H12 | Diálogos y paneles sin aria-modal (9) | El lector de pantalla podía salir del diálogo | Media | aria-modal="true" en todos |
| H14 | Equipo a 1280 px y mapa de calor a 360 px | La tabla se salía 37 px; el mapa se cortaba | Media | Celdas más compactas bajo 1300 px; mapa con desplazamiento y primera columna fija |
| H15 | Catálogo de cursos en móvil | Los filtros ocupaban más de media pantalla | Media | Búsqueda + botón «Filtros» que abre un cajón (componente nuevo: FilterDrawer, pedido por el patrón «barra → cajón») |
| H16 | Tema oscuro | Nivel 4 y la serie 8 de gráficas casi invisibles sobre tarjeta oscura | Media | --level-4 y --chart-8 aclarados solo en oscuro |
| H18 | Reproductor de desafío (escena) | Sin título de nivel 1 para lector de pantalla | Media | h1 oculto visualmente |
| H5 | Diálogos | Dos anchos estándar (440 y 480 px) | Baja | 480 px estándar y 640 px ancho |
| H8 | Menú de Admin | «Formación» usaba birrete; en los demás paneles un curso es un libro | Baja | book-open en todos |
| H9 | Vista de lección, vista previa e informe impreso | Títulos de 18, 22 y 24 px y pesos distintos para el mismo nivel | Baja | La misma jerarquía en editor, vista previa y visor |
| H10 | Estados vacíos | «Todavía no» y «Aún no» mezclados | Baja | «Aún no» |
| H13 | Notas de Admin y Developer, onboarding | El artboard cortaba contenido | Baja | Altura corregida |

Variaciones que se mantienen a propósito: Employee tiene más aire y racha en la barra superior; Provider muestra «Equipo» solo al jefe; los reproductores (examen, desafío, curso) ocultan el menú para concentrar la atención; dentro de una situación simulada el personaje habla de usted.

Cómo se revisó: medición automática del render de los artboards estáticos (texto, iconos, bordes, anchos de diálogo, tamaños táctiles, nombres accesibles) y revisión visual por muestreo. Los prototipos navegables reciben las reglas CSS, pero sus estados dinámicos no se midieron uno por uno y sus esqueletos de carga internos conservan el diseño anterior.

## 3. Tokens y tema

`tokens.css` = archivo actual **sin modificar** + sección 7 acotada a `body[data-ui="app"]`. Así la landing no cambia aunque comparta el archivo.

### 3.1 Tokens que cambian dentro de la app
| Token | Actual | Nuevo (app) |
|---|---|---|
| `--surface-sunken` | `var(--clr-surface-2-light)` | `#F1F5F9` |
| `--border-subtle` | `var(--clr-surface-2-light)` | `#EDF1F6` |
| `--success-fg` | `var(--green-600)` | `#166534` |
| `--warning-fg` | `var(--amber-600)` | `#92400E` |
| `--radius-xs` | `4px` | `2px` |
| `--radius-sm` | `6px` | `4px` |
| `--radius-md` | `10px` | `4px` |
| `--radius-lg` | `14px` | `6px` |
| `--radius-xl` | `20px` | `6px` |
| `--shadow-xs` | `0 1px 2px rgba(26, 36, 46, 0.06)` | `none` |
| `--shadow-sm` | `0 1px 3px rgba(26, 36, 46, 0.08), 0 1px 2px rgba(26, 36, 46, 0.04)` | `none` |
| `--shadow-md` | `0 6px 16px -4px rgba(26, 36, 46, 0.12), 0 2px 4px rgba(26, 36, 46, 0.05)` | `var(--shadow-overlay)` |
| `--shadow-lg` | `0 18px 40px -12px rgba(26, 36, 46, 0.22), 0 4px 10px rgba(26, 36, 46, 0.06)` | `var(--shadow-overlay)` |
| `--glow-cyan-soft` | `0 0 18px rgba(126, 246, 255, 0.45)` | `none` |
| `--duration-fast` | `120ms` | `100ms` |
| `--duration-base` | `200ms` | `150ms` |
| `--duration-slow` | `320ms` | `240ms` |
| `--surface-sunken` (oscuro) | `var(--clr-surface-2)` | `#101F37` |
| `--border-subtle` (oscuro) | `var(--clr-border)` | `rgba(255, 255, 255, 0.06)` |

Además, `--text-*` pasa de px a rem con el mismo tamaño visual.

### 3.2 Tokens nuevos
`--shadow-overlay`, `--focus-ring`, `--focus-offset`, `--surface-hover`, `--surface-selected`, `--surface-overlay`, `--border-control`, `--accent-soft-fg`, `--danger-solid`, `--danger-solid-hover`, `--text-on-danger`, `--streak-text`, `--gold-text`, `--sidebar-bg`, `--sidebar-text`, `--sidebar-label`, `--sidebar-hover`, `--sidebar-active`, `--sidebar-line`, `--type-page-title`, `--type-section`, `--type-kpi`, `--z-sticky`, `--z-popover`, `--z-drawer`, `--z-overlay`, `--z-toast`

### 3.3 Alias heredados que se pueden retirar (ola 5)
`--clr-primary`, `--clr-primary-hover`, `--clr-primary-soft`, `--clr-accent`, `--clr-bg`, `--clr-bg-1`, `--clr-bg-2`, `--clr-bg-3`, `--clr-bg-alt`, `--clr-error`, `--clr-text-main`, `--clr-brand-primary-rgb`, `--control-height-*`, `--shadow-light-*`, `--transition-fast`, `--transition-normal`, `--space-xs…4xl`, `--container-width`, `--nav-height`, y `--glow-cyan` / `--glow-cyan-soft` (el foco usa `--focus-ring`). Condición para cada uno: `grep -r "var(--nombre" src` sin resultados fuera de la landing. Si la landing lo usa, se queda en `:root`.

### 3.4 Mecanismo de tema (propuesta)
Hoy: `:root` oscuro + `.theme-light` en `<body>`. Propuesta: en la app, `<body data-ui="app" data-theme="light|dark">`, puesto por el layout autenticado y quitado al salir. La landing sigue con su mecanismo. Durante la migración, el layout pone a la vez `data-theme="light"` y la clase `.theme-light`; la clase se retira en la ola 5. La preferencia se guarda por usuario y, sin preferencia, se usa claro.

## 4. Fundamentos de uso

### 4.1 Forma, capas y tipografía
Radios: 2 (detalle) · 4 (controles, badges) · 6 (tarjetas, modales). Pastilla solo en avatares, contadores e interruptores. Sombra solo en lo que flota (`--shadow-overlay`). Capas: página → tarjeta → hundido. Tipos: `--type-page-title` (h1, uno por pantalla), `--type-section` (h2), `--type-kpi` (cifras), cuerpo 14, apoyo 12, mínimo 11. Cifras tabulares en tablas. Lora solo en lecciones. Fira Code solo en datos técnicos.

### 4.2 Estados (un solo mapa)
Badge = icono 12 px + texto + semántico.

| Sistema | Estado | Semántico | Icono Lucide |
|---|---|---|---|
| Curso | Borrador | contorno | file-edit |
| Curso | En revisión | info | clock |
| Curso | Aprobado | éxito | check-circle-2 |
| Curso / desafío | Publicado | éxito | navigation |
| Curso | Público | acento | building-2 |
| Curso | Global | acento | globe |
| Curso | Rechazado | peligro | circle-x |
| Curso | Versión anterior | neutro | archive |
| Persona | En meta | éxito | check-circle-2 |
| Persona | Por mejorar | advertencia | trending-up |
| Persona | Requiere atención | peligro | triangle-alert |
| Persona | Sin diagnóstico | neutro | circle-dashed |
| Ticket | Pendiente | advertencia | clock |
| Ticket | En resolución | info | wrench |
| Ticket | Por cerrar | advertencia | message-square-alert |
| Ticket | Cerrado | éxito | check-circle-2 |
| Entrega | En curso | info | loader-circle |
| Entrega | Completado | éxito | check-circle-2 |
| Entrega | Por vencer | advertencia | clock |
| Entrega | Vencido | peligro | clock |
| Banco / proceso de IA | En cola | neutro | clock |
| Banco / proceso de IA | Generando | info | loader-circle |
| Banco / proceso de IA | Listo | éxito | check-circle-2 |
| Banco / proceso de IA | Fallido | peligro | circle-x |
| Banco | Sin banco | neutro | circle-dashed |
| Banco / proceso de IA | Retirado | neutro | archive |
| Prioridad | Alta / Media / Baja | peligro / advertencia / contorno | arrow-up / equal / arrow-down |

Para etiquetas sin estado (competencia, tipo, duración, fecha) se usa `Tag`, neutro y sin icono.

### 4.3 Iconografía
Solo Lucide, trazo 1,75. Tamaños: 12 (badge), 14 (botón sm), 16 (botón, lista), 18 (navegación), 24 (vacío). Un concepto, un icono:

| Concepto | Icono | Concepto | Icono |
|---|---|---|---|
| Dashboard / Resumen | layout-dashboard | Curso, Formación | book-open |
| Desafío | zap | Examen, evaluación | clipboard-check |
| Laboratorio | flask-conical | Ticket, soporte | life-buoy |
| Racha (solo racha) | flame | Empresa | building-2 |
| Personas, equipo | users | Persona | user |
| Rendimiento | chart-line | Ajustes | settings |
| Panel Clarity | wrench | Panel Administración | shield |
| Panel Proveedor | presentation | Panel Usuario | user |
| Lección | file-sliders | Quiz | list-checks |
| Video | play | Importar / Exportar | upload / download |

### 4.4 Microcopy
- **Tuteo en toda la interfaz** (los 4 paneles y el acceso). «Usted» solo en diálogos de situaciones simuladas y en plantillas que el usuario envía a terceros si así lo escribe.
- Mayúscula solo inicial. Excepción: nombres propios de panel o sección ya definidos.
- Fechas: «23 dic 2026» en tablas; «Miércoles 23 de diciembre» en encabezados; relativas hasta 48 h («hace 2 h»). Hora 24 h: «09:10».
- Números: miles con punto (12.480), decimales con coma (2,5), porcentaje con espacio (74 %), pesos «$ 1.430.000», dólares «US$ 6,84».
- Error: **qué pasó · por qué · qué hacer**. «No pudimos cargar los tickets. No se pudo conectar con el servidor. Lo que ya guardaste está a salvo; intenta de nuevo.» + código técnico al final + Reintentar.
- Vacío: **qué falta · por qué · siguiente paso**. «Aún no tienes grupos. Crea uno y elígelo al compartir un curso. [Crear grupo]».
- Sin permiso: «No tienes permiso para ver X. Tu rol no incluye esta sección. Pídele acceso a quien administra tu organización.»
- Botones con verbo exacto: «Eliminar curso», no «Aceptar».

### 4.5 Movimiento
| Qué | Duración | Curva |
|---|---|---|
| Hover, foco, pulsación | `--duration-fast` 100 ms | `--ease-out` |
| Menú, popover, acordeón | `--duration-base` 150 ms | `--ease-out` |
| SlideOver, cajón, modal | `--duration-slow` 240 ms | `--ease-out` |
| Celebración de racha | 240 ms, una vez | `--ease-out` |

Se anima opacidad y transform. No se anima: cambio de página, filas de tabla, gráficas al cargar (`isAnimationActive={false}`), esqueletos en bucle llamativo. Con `prefers-reduced-motion` las duraciones son 0 y la celebración es estática.

### 4.6 Gráficas
Series con `--chart-1…8`; niveles con `--level-1…4`. Sin degradados ni sombras; rejilla con `--border-subtle`; ejes 12 px `--text-muted`; radar y línea con escala fija 1–4; meta con línea punteada (no solo color). Tooltip con nombre, valor y meta, también al enfocar con teclado. **Toda gráfica** lleva `role="img"` con un resumen y «Ver datos en tabla». Heatmap: valor escrito en cada celda, ▾ y borde si está bajo la meta, «—» sin dato. Sparkline: siempre junto al número y la variación escrita. Medidores (`ProgressBar`): `role="progressbar"` con valor.

## 5. Componentes

«Props» son **sugeridas**: no tuve el código fuente, solo el listado de componentes. Hay que contrastarlas al migrar.

### Acciones y formulario
| Componente | Propósito y anatomía | Variantes · estados | Props sugeridas | Usar / no hacer |
|---|---|---|---|---|
| Button | Acción. Icono opcional + verbo | primary, secondary, ghost, danger; sm 32, md 40, lg 48 · hover, foco, activo, deshabilitado, cargando | `variant size icon loading disabled` | Un primario por vista. No usar como enlace de navegación |
| Input | Etiqueta, control, ayuda o error | texto, correo, número, búsqueda · foco, error, deshabilitado | `label hint error iconLeft` | Etiqueta visible. El placeholder no la reemplaza |
| Textarea | Texto largo con contador | igual que Input | `label hint error maxLength` | No para texto con formato |
| Select | Lista corta (≤ 8) | sm, md · error, deshabilitado | `label options value onChange` | Más de 8 opciones: SearchSelect |
| SearchSelect | Lista larga con búsqueda | con grupos · cargando, sin resultados | `options loadOptions value` | Mostrar «sin resultados», nunca lista vacía |
| MultiSearchSelect | Varios valores con Tags | con «todos» | `values onChange max` | No ocultar lo elegido |
| Checkbox | Selección independiente | marcado, parcial, deshabilitado | `checked indeterminate label` | No para activar ajustes inmediatos |
| Switch | Ajuste que se aplica al instante | on, off, deshabilitado | `checked onChange label` | No dentro de un formulario con «Guardar» |
| TagInput | Etiquetas de una taxonomía | sugerencias · error, máximo | `value suggestions max allowNew` | Quitar con teclado y botón de 40 px |
| FilterBar | Búsqueda + chips + orden | barra; cajón bajo 768 | `filters value onChange onClear` | Siempre permitir limpiar |
| FilterDrawer (nuevo) | Cajón de filtros en móvil | abierto, cerrado | `open filters resultCount onApply` | El botón final dice cuántos resultados |
| ToggleChip | Filtro o vista conmutable | on/off, con contador | `pressed onPressedChange` | Usa `aria-pressed`; no es una pestaña |
| ChoiceCards (nuevo) | Elegir 1 entre 2–4 con explicación | seleccionada, deshabilitada con motivo | `options value onChange` | Es un radiogroup |

### Presentación de datos
| Componente | Propósito y anatomía | Variantes · estados | Props sugeridas | Usar / no hacer |
|---|---|---|---|---|
| Badge | Estado (4.2) | semánticos + contorno | `status` o `tone icon` | Mejor `status`: fija color e icono. No sin texto |
| Tag | Metadato | neutro, removible | `onRemove` | No comunica estado |
| Avatar | Iniciales o foto | sm, md, lg | `name src size` | `alt` vacío si el nombre está al lado |
| Card | Agrupar | plana, con encabezado | `title actions` | Sin tarjetas dentro de tarjetas |
| StatCard | Una cifra con contexto | con delta, con sparkline · cargando | `label value delta trend` | El delta lleva flecha y texto |
| SummaryCard | Varias cifras relacionadas | franja o rejilla | `items` | No mezclar temas |
| FeatureCard | Contenido destacado con acción | curso, desafío, examen | `cover title meta action badge` | Una acción principal |
| DataTable | Listas comparables | orden, selección, acciones, columnas, paginación · cargando, vacía, sin coincidencias, error | `columns rows rowKey sort onSort selection rowActions priority state` | `priority` decide qué se oculta. No para menos de 3 columnas |
| Pagination | Navegar páginas | 25/50/100 | `page pageSize total onChange` | Mostrar el total |
| DescriptionList | Pares dato-valor | 1 o 2 columnas | `items` | No para editar |
| CheckList | Requisitos cumplidos o pendientes | ok, falta | `items onItemClick` | Cada falta lleva a su campo |
| Timeline | Historial | revisión, actividad | `items` | Lo más reciente primero |
| ProgressBar | Avance | sm, md, determinado | `value max label` | Con el número escrito |
| LevelIndicator (nuevo) | Nivel 1–4 | 4 niveles | `level` | Número siempre visible |
| Heatmap (nuevo) | Área × competencia | por área, por persona | `rows cols values goal` | Ver 4.6 |
| Radar / LineChart | Competencias, evolución | con meta | `series goal tableLabel` | Ver 4.6 |
| StreakBadge y calendario | Racha | activa, en riesgo, apagada, dorada | `days status history` | Nunca fuera del contexto de racha |

### Navegación y estructura
| Componente | Propósito y anatomía | Variantes · estados | Props sugeridas | Usar / no hacer |
|---|---|---|---|---|
| Sidebar | Menú del panel + «Mis paneles» + usuario | expandido 248, compacto 64, cajón | `panel items panels user collapsed` | Siempre azul de marca. No anidar más de un nivel |
| PageSection / encabezado | h1, subtítulo, acciones | con volver | `title subtitle actions back` | Presente en todos los estados |
| SectionHeader | h2 + acción | simple | `title action` | No saltar niveles |
| Tabs | Vistas del mismo objeto | con contador; scroll horizontal | `items value onChange` | No para pasos de un proceso |
| Disclosure | Acordeón | abierto, cerrado | `title defaultOpen` | No esconder lo obligatorio |
| Carousel | Fila desplazable | necesidades, cursos | `items label` | Con botones; nunca avanza solo |
| WizardStepper | Pasos | actual, hecho, pendiente, con error | `steps current onStep` | En móvil muestra solo el actual |

### Superposiciones y retroalimentación
| Componente | Propósito y anatomía | Variantes · estados | Props sugeridas | Usar / no hacer |
|---|---|---|---|---|
| Modal | Decisión corta | 480, ancho 640 | `open title onClose footer wide` | No listas largas |
| ConfirmDialog (nuevo) | Confirmación por gravedad | 1 simple, 2 con motivo, 3 escribir nombre | `level consequences confirmLabel requireText onConfirm` | «Qué va a pasar» + verbo exacto |
| SlideOver | Detalle sin salir de la lista | 480, 720, 880; pantalla completa bajo 768 | `open size title footer onClose` | No apilar dos |
| ActionMenu | Acciones de una fila | con separador de peligro | `items label` | Lo destructivo al final |
| Alert | Aviso en contexto | info, advertencia, peligro, éxito | `tone title action` | No para confirmar un guardado |
| Toast | Resultado de una acción | éxito, error, con deshacer | `tone message action` | El error importante no se esfuma solo |
| Skeleton | Carga con la forma final | línea, tarjeta, tabla | `variant rows` | No reemplaza el encabezado |
| Spinner | Espera dentro de un control | sm, md | `size label` | No a pantalla completa |
| EmptyState | Vacío, error, sin permiso | con icono 24 | `tone title description action` | Siguiente paso claro |
| InlineEmpty | Vacío dentro de una tarjeta | una línea | `text action` | Sin icono grande |
| StatusPage | 403, 404, 500, sesión, suspensión | standalone | `code title description action` | Siempre una salida |
| TicketFormModal | Nueva solicitud | con adjuntos · enviando, error | `open defaultSubject onSubmit` | Conserva lo escrito si falla |

### Editores y módulos
| Componente | Propósito y anatomía | Variantes · estados | Props sugeridas | Usar / no hacer |
|---|---|---|---|---|
| RichTextEditor | Lección: barra + lienzo | con imágenes redimensionables | `value onChange onUpload` | Misma tipografía que el visor |
| VideoUploader | Subir video | vacío, subiendo, fallido, listo | `file progress onRetry maxSize` | Reanudar, no empezar de cero |
| UploadProgress (nuevo) | Progreso de archivo | igual | `progress status` | Con texto |
| SaveIndicator (nuevo) | Guardado automático | guardado, guardando, sin guardar, sin conexión, conflicto | `status savedAt onResolve` | Siempre visible en el editor |
| BlockList / BlockEditor (nuevo) | Piezas del curso | lección, video, quiz | `pieces selected onReorder` | Arrastrar **y** Subir/Bajar |
| PublishChecklist (nuevo) | Qué falta para publicar | completo, incompleto | `items` | Enlaza a la pieza |
| RecipientPicker (nuevo) | Grupos y personas | con conteo | `groups people value` | Mostrar cuántos recibirán |
| BulkActionDock, ColumnPicker, TechValue, JobRow, ProviderTeam, MailPreview (nuevos) | Acciones masivas, columnas, dato técnico, cola de IA, equipo, correo | según Fase 4 y 5 | `selectedCount` / `columns` / `value` / `job` / `members` / `template` | Solo en su contexto |

## 6. Patrones

| Patrón | Cuándo | Receta |
|---|---|---|
| Tabla | Comparar registros | FilterBar → DataTable → Pagination. Fila de 36 px, cifras a la derecha, selección abre barra de acciones |
| Master-detail | Revisar muchos sin perder la lista | Tabla + SlideOver (480 ficha, 720 con tablas, 880 listas largas). Tickets: 3 columnas |
| Filtros | Más de una dimensión | Chips visibles (≤ 8) + orden; bajo 768, FilterDrawer. Estado en la URL |
| Wizard | Crear algo con 3+ grupos de datos | Stepper, guardado automático, validación al salir del campo, resumen de faltantes, salir solo pregunta si hay cambios |
| Confirmaciones | Acción con consecuencias | N1 reversible: un botón. N2 con motivo (≥ 10 caracteres). N3 irreversible: escribir el nombre |
| Vacíos | Sin datos | Primer uso ≠ sin coincidencias ≠ sin permiso ≠ error |
| Procesos de IA | Trabajo en cola | En cola → generando («18 de 30») → listo / fallido (causa, intento N de 3, Reintentar). Se puede cerrar; lo publicado sigue activo |
| Parcial | Falla una parte | Alert en esa parte; el resto funciona |

## 7. Responsive

| Ancho | Menú | Contenido |
|---|---|---|
| ≥ 1440 (2xl) | Expandido 248 | Máx. 1200; paneles de detalle a la derecha |
| 1280–1439 (xl) | Expandido | Rejillas de 4; celdas compactas |
| 1024–1279 (lg) | Compacto 64 | Rejillas de 2–3; columnas secundarias ocultas |
| 768–1023 (md) | Compacto 64 | Master-detail apilado; objetivos 40 px |
| 360–767 (sm) | Cajón | 1 columna; SlideOver a pantalla completa |

Los cortes de arriba son de ventana (media queries). Dentro de cada componente los artboards usan container queries (699, 899, 1099 y 1299 px); conviene conservarlas así, porque el componente responde a su contenedor y no a la ventana.

| Patrón | md | sm |
|---|---|---|
| Topbar | Migas completas | Menú + título + avatar (y racha en Employee) |
| SlideOver | Panel | Pantalla completa |
| Tablas | Columnas prioritarias; scroll si hace falta | Vista de tarjetas (`data-label`) |
| Filtros | Barra que envuelve | Búsqueda + cajón |
| Pestañas | Scroll horizontal | Scroll horizontal |
| Wizard | Stepper completo | Solo paso actual (crear/editar se hace en computador) |
| Editor de bloques | Lista 250 px + detalle | No disponible: aviso para usar computador |
| Heatmap | Completo o con scroll | Scroll con primera columna fija, o «Por persona» |
| Radar | Completo | Ancho completo + tabla disponible |

### Pantallas críticas

| Pantalla | En móvil se omite o simplifica | Por qué |
|---|---|---|
| Dashboard Employee | Tabla de cursos pasa a tarjetas | Cabe el avance sin scroll lateral |
| Desafío | Sin menú; tablero en una columna y selector en lugar de arrastrar | Foco y precisión táctil |
| Examen | Sin menú; una situación por pantalla | Evitar salidas accidentales |
| Visor de curso | Índice en cajón | El texto necesita el ancho |
| Resumen Admin | Informe impreso y comparaciones anchas quedan en segundo plano; filtros apilados | Consulta rápida |
| Tickets Developer | Lista y detalle en pantallas separadas | Tres columnas no caben |
| Aprobación de curso | Solo revisar, aprobar o rechazar; sin edición | Editar exige precisión |

Táctil y teclado: objetivos ≥ 40 px; `padding-bottom: env(safe-area-inset-bottom)` en barras inferiores; altura con `100dvh`; los pies con CTA son `position: sticky` y el campo enfocado usa `scroll-margin-bottom` para que el teclado en pantalla no lo tape; `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.

## 8. Accesibilidad (objetivo WCAG 2.2 AA)

Esto es una revisión de diseño, no una certificación: falta probar con lector de pantalla y en el navegador real sobre el código.

### 8.1 Contraste
Texto: todas las combinaciones cumplen en ambos temas. Los bordes de botones secundarios usan `--border-strong` (< 3:1) y no necesitan cumplir porque el texto identifica el botón; los campos de formulario usan `--border-control`, que sí cumple.

| Uso | Color | Fondo | Mín. | Claro | Oscuro | Resultado |
|---|---|---|---|---|---|---|
| Texto | `--text-primary` | `--surface-card` | 4,5:1 | 18,92 | 15,46 | Cumple |
| Texto | `--text-primary` | `--surface-page` | 4,5:1 | 17,65 | 16,28 | Cumple |
| Texto | `--text-primary` | `--surface-sunken` | 4,5:1 | 17,27 | 14,19 | Cumple |
| Texto | `--text-primary` | `--surface-selected` | 4,5:1 | 16,71 | 12,15 | Cumple |
| Texto | `--text-secondary` | `--surface-card` | 4,5:1 | 7,58 | 10,62 | Cumple |
| Texto | `--text-secondary` | `--surface-page` | 4,5:1 | 7,07 | 11,06 | Cumple |
| Texto | `--text-secondary` | `--surface-sunken` | 4,5:1 | 6,92 | 9,89 | Cumple |
| Texto | `--text-secondary` | `--surface-selected` | 4,5:1 | 6,69 | 8,64 | Cumple |
| Texto | `--text-muted` | `--surface-card` | 4,5:1 | 5,43 | 6,53 | Cumple |
| Texto | `--text-muted` | `--surface-page` | 4,5:1 | 5,06 | 6,69 | Cumple |
| Texto | `--text-muted` | `--surface-sunken` | 4,5:1 | 4,95 | 6,22 | Cumple |
| Texto | `--text-muted` | `--surface-selected` | 4,5:1 | 4,79 | 5,59 | Cumple |
| Texto | `--text-link` | `--surface-card` | 4,5:1 | 6,7 | 12,63 | Cumple |
| Texto | `--text-link` | `--surface-page` | 4,5:1 | 6,25 | 13,3 | Cumple |
| Texto | `--text-on-accent` | `--accent` | 4,5:1 | 6,7 | 8,38 | Cumple |
| Texto | `--text-on-danger` | `--danger-solid` | 4,5:1 | 6,47 | 6,84 | Cumple |
| Badge | `--success-fg` | `--success-bg` | 4,5:1 | 6,49 | 8,01 | Cumple |
| Badge | `--warning-fg` | `--warning-bg` | 4,5:1 | 6,37 | 8,43 | Cumple |
| Badge | `--danger-fg` | `--danger-bg` | 4,5:1 | 5,3 | 5,69 | Cumple |
| Badge | `--info-fg` | `--info-bg` | 4,5:1 | 5,2 | 10,33 | Cumple |
| Badge | `--accent-soft-fg` | `--surface-selected` | 4,5:1 | 5,92 | 9,93 | Cumple |
| Racha | `--streak-text` | `--surface-card` | 4,5:1 | 5,49 | 11,62 | Cumple |
| Racha | `--streak-text` | `--streak-bg` | 4,5:1 | 4,93 | 9,54 | Cumple |
| Racha | `--gold-text` | `--surface-card` | 4,5:1 | 5,91 | 11,73 | Cumple |
| Sidebar | `--sidebar-text` | `--sidebar-bg` | 4,5:1 | 9,99 | 10,82 | Cumple |
| Sidebar | `--sidebar-label` | `--sidebar-bg` | 4,5:1 | 5,99 | 6,49 | Cumple |
| Mapa de calor | `--clr-bg-deep` | `--level-1` | 4,5:1 | 12,74 | 12,74 | Cumple |
| Mapa de calor | `--clr-bg-deep` | `--level-2` | 4,5:1 | 8,81 | 8,81 | Cumple |
| Mapa de calor | `--clr-bg-deep` | `--level-3` | 4,5:1 | 8,38 | 8,38 | Cumple |
| Mapa de calor | `--white` | `--level-4` | 4,5:1 | 6,7 | 5,17 | Cumple |
| Borde de control | `--border-control` | `--surface-card` | 3:1 | 3,5 | 3,78 | Cumple |
| Borde de control | `--border-control` | `--surface-page` | 3:1 | 3,27 | 3,98 | Cumple |
| Foco | `--border-focus` | `--surface-card` | 3:1 | 5,17 | 7,96 | Cumple |
| Foco | `--border-focus` | `--surface-page` | 3:1 | 4,82 | 8,38 | Cumple |
| Foco | `--clr-brand-accent` | `--sidebar-bg` | 3:1 | 7,96 | 8,62 | Cumple |
| Icono | `--success-fg` | `--surface-card` | 3:1 | 7,13 | 10,31 | Cumple |
| Icono | `--warning-fg` | `--surface-card` | 3:1 | 7,09 | 10,76 | Cumple |
| Icono | `--danger-fg` | `--surface-card` | 3:1 | 6,47 | 6,5 | Cumple |
| Icono decorativo | `--success` | `--surface-card` | 3:1 | 2,28 | 7,89 | Exento: acompaña a un texto o número |
| Icono decorativo | `--warning` | `--surface-card` | 3:1 | 2,15 | 8,37 | Exento: acompaña a un texto o número |
| Icono decorativo | `--streak` | `--surface-card` | 3:1 | 2,61 | 6,88 | Exento: acompaña a un texto o número |
| Icono decorativo | `--gold-500` | `--surface-card` | 3:1 | 2,12 | 8,46 | Exento: acompaña a un texto o número |
| Dato gráfico | `--chart-1` | `--surface-card` | 3:1 | 3,74 | 4,8 | Cumple |
| Dato gráfico | `--chart-2` | `--surface-card` | 3:1 | 3,19 | 5,64 | Cumple |
| Dato gráfico | `--chart-3` | `--surface-card` | 3:1 | 4,6 | 3,91 | Cumple |
| Dato gráfico | `--chart-4` | `--surface-card` | 3:1 | 4,1 | 4,39 | Cumple |
| Dato gráfico | `--chart-5` | `--surface-card` | 3:1 | 5,7 | 3,15 | Cumple |
| Dato gráfico | `--chart-6` | `--surface-card` | 3:1 | 3,09 | 5,82 | Cumple |
| Dato gráfico | `--chart-7` | `--surface-card` | 3:1 | 4,7 | 3,83 | Cumple |
| Dato gráfico | `--chart-8` | `--surface-card` | 3:1 | 7,58 | 7,01 | Cumple |
| Dato gráfico | `--level-1` | `--surface-card` | 3:1 | 1,48 | 12,1 | Claro < 3:1: exige valor escrito o tabla (ya los tienen); nivel 1 lleva borde |
| Dato gráfico | `--level-2` | `--surface-card` | 3:1 | 2,15 | 8,37 | Claro < 3:1: exige valor escrito o tabla (ya los tienen); nivel 1 lleva borde |
| Dato gráfico | `--level-3` | `--surface-card` | 3:1 | 2,26 | 7,96 | Claro < 3:1: exige valor escrito o tabla (ya los tienen); nivel 1 lleva borde |
| Dato gráfico | `--level-4` | `--surface-card` | 3:1 | 6,7 | 3,48 | Cumple |

### 8.2 Foco y orden de tabulación
Anillo sólido de 2 px con offset (`--focus-ring`) en `:focus-visible`; nunca `outline: none` sin reemplazo.

| Zona | Orden y teclas |
|---|---|
| Shell | «Saltar al contenido» → menú → Mis paneles → topbar → h1 → contenido. Al cambiar de ruta, foco al h1 |
| Cajón, SlideOver, diálogos | Foco al título o primer campo; Tab atrapado; Esc cierra; foco vuelve al disparador. En N2/N3, foco al campo, nunca al botón destructivo |
| Wizard | Stepper → campos → pie. Al avanzar, foco al título del paso; con errores, al resumen |
| Editor de bloques | Lista → detalle → pie. ↑↓ recorre piezas, Alt+↑↓ reordena y anuncia «Movida a la posición 3 de 8»; también botones Subir/Bajar |
| Tabla con selección | Casilla general → filas → acciones de fila → barra de acciones masivas (anunciada) → paginación |
| Menú de acciones | Enter/Espacio abre; ↑↓ recorre; Esc cierra y devuelve el foco |
| Tabs | ←→ cambia; Tab entra al panel |

### 8.3 Roles, ARIA y anuncios
| Componente | Esperado |
|---|---|
| Modal / ConfirmDialog | `dialog` / `alertdialog`, `aria-modal`, `aria-labelledby`, `aria-describedby` |
| Tabs | `tablist`, `tab` con `aria-selected`, `tabpanel` |
| ToggleChip / ChoiceCards | `button[aria-pressed]` / `radiogroup` |
| DataTable | `table` con `caption`, `th scope`, `aria-sort` |
| ActionMenu | `aria-haspopup="menu"`, `aria-expanded`, `menu`, `menuitem` |
| ProgressBar | `progressbar` con `aria-valuenow` y nombre |
| Toast | región `role="status"` presente desde el inicio; errores `role="alert"` |
| SaveIndicator | `status` cortés; anuncia cambios de estado, no cada tecla |
| Carga | contenedor `aria-busy` + «Cargando» oculto; al terminar, anuncia el resultado («13 cursos») |
| Radar, línea | `role="img"` + resumen + tabla |
| Heatmap | tabla real; cada celda nombra área, competencia, nivel y si está bajo la meta |
| Racha | «Racha de 12 días, hoy sin practicar»; cada día con fecha y estado |

**Errores de formulario:** resumen arriba (`role="alert"`, enlaces a cada campo) cuando hay 2 o más, y siempre mensaje junto al campo con `aria-invalid` y `aria-describedby`. Se valida al salir del campo y al enviar; no se borra lo escrito.

**Preferencias:** `prefers-reduced-motion` sin transiciones; `prefers-contrast: more` refuerza bordes y texto de apoyo (en `tokens.css`). **Texto al 200 %:** usar rem, alturas mínimas en lugar de fijas, sin `overflow: hidden` sobre texto. Probé el reflujo de 32 pantallas a 1280, 1024, 768 y 360 px; el escalado solo de texto se debe probar sobre el código.

### 8.4 Pruebas manuales por flujo
Para **cada** flujo: (T) solo teclado, (L) lector de pantalla (NVDA+Firefox y VoiceOver+Safari), (Z) zoom 200 % y 400 %, (D) simulación de deuteranopía, protanopía y escala de grises.

| Flujo | T | L | Z | D |
|---|---|---|---|---|
| Login | Tab, Enter envía, mostrar contraseña | Error anunciado y enlazado | Formulario sin scroll lateral | Error con icono y texto |
| Hacer un examen | Elegir con flechas, Siguiente, Salir con confirmación | «Situación 1 de 6», opción elegida | Opciones completas y CTA visible | Selección visible sin color |
| Completar un desafío | Responder y mover tarjetas sin arrastrar | Turnos anunciados en orden; resultado | Chat y tablero en 1 columna | Correcto/incorrecto con icono y texto |
| Ver un curso | Índice, video (espacio, flechas, subtítulos), quiz | Lección actual, progreso | Lectura sin scroll lateral | Progreso y estado legibles |
| Asignar un curso | Elegir destinatarios, fecha, confirmar | Conteo de destinatarios | SlideOver usable | Modo de asignación claro |
| Aprobar un curso | Abrir revisión, recorrer, aprobar o rechazar con motivo | Comprobaciones y motivo obligatorio | Botones siempre accesibles | Estado con texto |

## 9. Guía de implementación

React 19 + Vite + React Router + CSS por componente. Sin Tailwind ni librería de UI.

### 9.1 Mapa componente actual → nuevo
Basado en el listado de `src/components`, sin ver el código: el tipo de cambio es una estimación que se confirma al abrir cada archivo.

| Actual | Nuevo | Cambio | Notas de props |
|---|---|---|---|
| Button | Button | ajuste de estilos | confirmar `variant`, `size`, `loading` |
| Input | Input | ajuste de estilos | `hint`, `error` enlazados por aria |
| Select | Select | ajuste de estilos | — |
| SearchSelect | SearchSelect | ajuste de estilos | estados cargando y sin resultados |
| MultiSearchSelect | MultiSearchSelect | ajuste de estilos | — |
| Textarea | Textarea | ajuste de estilos | contador opcional |
| Checkbox | Checkbox | ajuste de estilos | `indeterminate` |
| Switch | Switch | ajuste de estilos | área táctil 40 |
| TagInput | TagInput | ajuste de estilos | `max`, `allowNew` |
| FilterBar | FilterBar + FilterDrawer | cambio de API | filtros como datos para pintar barra o cajón |
| Badge | Badge | cambio de API | añadir `status` (mapa 4.2); mantener `variant` un tiempo |
| Tag | Tag | ajuste de estilos | — |
| ToggleChip | ToggleChip | ajuste de estilos | `aria-pressed` |
| Avatar | Avatar | ajuste de estilos | — |
| Card | Card | ajuste de estilos | sin sombra |
| StatCard | StatCard | cambio de API | `delta`, `trend` |
| SummaryCard | SummaryCard | ajuste de estilos | — |
| FeatureCard | FeatureCard | ajuste de estilos | base de la tarjeta de curso (variante de gestión) |
| DataTable | DataTable | cambio de API | `priority`, `selection`, `rowActions`, `state` |
| Pagination | Pagination | ajuste de estilos | — |
| Tabs | Tabs | ajuste de estilos | scroll en móvil |
| Disclosure | Disclosure | ajuste de estilos | — |
| Timeline | Timeline | ajuste de estilos | — |
| ProgressBar | ProgressBar | ajuste de estilos | `label` obligatorio |
| WizardStepper | WizardStepper | ajuste de estilos | estado con error, `onStep` |
| Modal | Modal | ajuste de estilos | `wide` |
| ConfirmActionModal + useConfirm | ConfirmDialog | reemplazo | `useConfirm` devuelve el nuevo; niveles 1 y 2 |
| DeleteConfirmModal | ConfirmDialog | se elimina | nivel 3 con `requireText`; adaptador temporal |
| SlideOver | SlideOver | ajuste de estilos | `size`: md 480, lg 720, xl 880 (xl nuevo) |
| ActionMenu | ActionMenu | ajuste de estilos | — |
| Alert | Alert | ajuste de estilos | `action` |
| Toast + ToastProvider | Toast | ajuste de estilos | región viva permanente |
| Skeleton | Skeleton | ajuste de estilos | variantes por forma |
| Spinner | Spinner | ajuste de estilos | `label` |
| LoadingState, PageLoader | Skeleton / Spinner | reemplazo | PageLoader solo en arranque |
| EmptyState | EmptyState | cambio de API | `tone`: vacío, error, sin permiso |
| InlineEmpty | InlineEmpty | ajuste de estilos | — |
| DescriptionList | DescriptionList | ajuste de estilos | — |
| CheckList | CheckList | cambio de API | ítems clicables (base de PublishChecklist) |
| Carousel | Carousel | ajuste de estilos | botones y nombre accesible |
| RichTextEditor | RichTextEditor | ajuste de estilos | no reescribir la lógica |
| VideoUploader | VideoUploader + UploadProgress | cambio de API | `progress`, `onRetry` |
| Sidebar + panelItems | Sidebar | cambio de API | compacto, cajón, «Mis paneles»; iconos de 4.3 |
| PageSection, PanelSection | PageSection | cambio de API | `title subtitle actions back` |
| SectionHeader, SectionIntro, Eyebrow | SectionHeader | reemplazo | SectionIntro/Eyebrow se quedan si la landing los usa |
| StatusPage | StatusPage | ajuste de estilos | — |
| SuspendedOutlet | SuspendedOutlet | sin cambios | usa la StatusPage nueva |
| TicketFormModal | TicketFormModal | ajuste de estilos | sobre Modal |
| Divider, GoogleIcon, ScrollToTop | igual | sin cambios | — |
| Viewfinder | revisar | — | no aparece en los diseños; confirmar quién lo usa |
| Navbar, SiteFooter, LegalPage | igual | sin cambios | landing y legales: no tocar |
| — | SaveIndicator, BlockList/BlockEditor, ChoiceCards, RecipientPicker, LevelIndicator, Heatmap, StreakBadge/Calendar, BulkActionDock, ColumnPicker, TechValue, JobRow, ProviderTeam, MailPreview | nuevo | sección 5 (si ya existen dentro de `features/`, se mueven) |

### 9.2 Olas de migración
| Ola | Alcance | Depende de | Riesgo | Terminado cuando | Se revierte |
|---|---|---|---|---|---|
| 1. Tokens y tema | `tokens.css` sección 7, `data-ui` y `data-theme` en el layout | — | Medio: CSS viejo cambia de aspecto | Capturas de landing idénticas; app sin texto ilegible | Quitar `data-ui` |
| 2. Componentes base | ui, form, feedback; catálogo `/ui-kit` | 1 | Medio: DataTable y confirmaciones | `/ui-kit` muestra todos los estados en ambos temas | Commit por componente |
| 3. Shell | Sidebar, topbar, PageSection, StatusPage, acceso y errores | 2 | Medio: navegación | 4 paneles en 5 anchos, teclado completo | Flag `ui.shell` |
| 4a. Employee | Dashboard, cursos, desafíos, evaluaciones, rendimiento, visor | 3 | Alto: reproductores | Flujos examen, desafío y curso pasan 8.4 | Flag por panel |
| 4b. Admin | Resumen, empresa, equipo, laboratorio, soporte | 3 | Medio: gráficas, impresión | Informe PDF revisado | Flag |
| 4c. Cursos | Catálogo, wizard, editor, revisión (usa Admin, Developer y Provider) | 3 | Alto: editor y guardado | Sin pérdida de datos con red caída; DnD y teclado | Flag |
| 4d. Developer | Dashboard, usuarios, desafíos, tickets, laboratorio, settings | 4c | Medio: tablas grandes | 12.480 filas paginadas fluidas | Flag |
| 4e. Provider | Dashboard, equipo, Mis cursos | 4c | Bajo | Roles jefe y profesor verificados | Flag |
| 5. Limpieza | Alias, `.theme-light`, componentes y flags viejos | todas | Bajo | `grep` sin alias; landing igual | Git |

Propongo Employee primero (más usuarios, valida pronto el valor) y Cursos antes de Developer y Provider porque ambos lo reutilizan.

### 9.3 Coexistencia
- Rama principal con **flags por panel**, sin rama larga de rediseño.
- Si la API no cambia, se actualiza el mismo componente; si cambia, el nuevo nace con su nombre y el viejo queda como adaptador hasta la ola 5.
- El CSS nuevo se acota con `body[data-ui="app"]`; la landing nunca lo recibe.
- `/ui-kit` es el banco visual: cada componente con todos sus estados, en claro y oscuro, con capturas automáticas (Playwright) a 1440, 834 y 390.

### 9.4 Convenciones CSS
- `components/ui/Button/Button.jsx` + `Button.css`. Clases `.btn`, `.btn--primary`, `.btn__icon`, estados `.is-on` o atributos `aria-*`.
- Solo `var(--token)` para color, radio, sombra, espacio, duración y z-index. Medidas de diseño permitidas sueltas: 1px, 2px, 0, %, fr y anchos propios del componente.
- Tema: ningún `[data-theme]` en componentes; el tema cambia tokens. Excepción documentada: gráficas que leen valores en JS.
- Regla anti-valores sueltos en CI: Stylelint `color-no-hex` y `declaration-property-value-allowed-list` para radio, sombra y z-index.
- Container queries para el componente; media queries solo en el layout.

### 9.5 Casos delicados
| Caso | Qué vigilar |
|---|---|
| Tablas grandes | Paginación en servidor; virtualizar solo si > 100 filas visibles; cabecera fija; no medir fila por fila |
| Editor enriquecido | Sanear HTML; mismo CSS que el visor; pegar desde Word; foco al abrir diálogos de imagen |
| Arrastrar y soltar | HTML5 DnD no funciona en táctil: en tablet, botones Subir/Bajar; anunciar la posición |
| Recharts | Colores con `var(--chart-1)` en `stroke`/`fill`; si una prop no acepta `var()`, leer con `getComputedStyle` y releer al cambiar el tema; `isAnimationActive={false}` |
| Reproductores | `100dvh`; salir con confirmación; recuperar avance; `beforeunload` solo con cambios sin guardar |
| Informe imprimible | `@media print`: sin menú, tema claro forzado, `break-inside: avoid`, `print-color-adjust: exact` en heatmap |
| Portales | Montar en `document.body` para heredar `data-ui` y `data-theme`; escala `--z-*` |

### 9.6 Lista de verificación por PR
- [ ] Solo tokens; sin hex ni radios o sombras sueltos
- [ ] Claro y oscuro revisados
- [ ] Estados: cargando, vacío, error, sin permiso, parcial, éxito
- [ ] Encabezado visible en todos los estados
- [ ] 1440, 1280, 1024, 768 y 360 sin scroll lateral de página
- [ ] Objetivos ≥ 40 px en táctil
- [ ] Teclado completo, foco visible y devuelto al cerrar
- [ ] Nombres accesibles; anuncios donde algo cambia solo
- [ ] Estado con icono + texto; gráfica con tabla
- [ ] Microcopy según 4.4
- [ ] Captura en `/ui-kit` o de la pantalla

## 10. Decisiones abiertas
1. **Tema:** ¿`data-theme` en la app (recomendado) o mantener `.theme-light`?
2. **Tema oscuro:** ¿se ofrece al usuario desde el inicio o después de la ola 4 (recomendado)?
3. **Nombres en inglés o con mayúsculas:** «Dashboard», «Settings», «Contenido Educativo». A: se mantienen (actual). B: «Inicio», «Ajustes», «Contenido educativo».
4. **Menú compacto de 768 a 1279 px** (recomendado) o expandido desde 1100 px.
5. **Orden de olas:** el de 9.2 (recomendado) o Admin primero si quien compra es la prioridad.
6. **Alcance «Público» y profesor del proveedor:** tomé las opciones A de la Fase 5 como aprobadas. Confírmalo.
7. **Código fuente:** para cerrar el mapa 9.1 necesito ver `src/components`.
