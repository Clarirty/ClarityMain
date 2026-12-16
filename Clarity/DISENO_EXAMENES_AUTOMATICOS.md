# Diseño: exámenes diagnósticos por empresa y cargo, con asignación automática

Estado: **en construcción**. Etapas 0 y 1 hechas; el resto sigue siendo propuesta. Fecha del análisis: 2026-11.

| Etapa | Estado |
|---|---|
| E0 Endurecer | **Hecha** (ver nota al final de la sección 12) |
| E1 Contexto | **Hecha** (ver nota al final de la sección 12) |
| E2 Datos y cola | **Hecha** (ver nota al final de la sección 12) |
| E3 Developer | **Hecha** (ver nota al final de la sección 12) |
| E4 Asignación | Pendiente |
| E5 Operación | Pendiente |

Alcance: (1) que los exámenes usen el contexto que cada empresa respondió y el cargo de sus trabajadores; (2) que el examen se asigne solo
cuando la persona confirma su cargo; (3) que todo quede trazable de punta a punta.

---

## 1. Decisiones tomadas

| # | Decisión |
|---|---|
| D1 | Un **banco de preguntas por empresa y por cargo**. ~~Un banco genérico de respaldo~~ *(eliminado, ver D11)*. |
| D2 | **2 variantes** por banco (1 si el cargo tiene una sola persona). Cada persona recibe su examen con preguntas y opciones en orden distinto. Número de variantes = constante de configuración. |
| D3 | Los bancos **los genera Developer con un botón**, después de subir la planta (Excel de empleados). Solo se generan cargos que tienen personas. Si aparece un cargo nuevo, se detecta y se ofrece generarlo. |
| D4 | La **asignación** del examen a la persona es automática al confirmar su cargo. |
| D5 | **Se publica solo** (sin revisión humana previa). Seguros: validadores, pausa por empresa, retiro de preguntas/bancos, trazabilidad completa. |
| D6 | **Plazo**: corre desde que la persona abre el examen por primera vez; si la empresa no definió vencimiento, no vence. |
| D7 | Los **administradores de empresa** también reciben examen (si tienen cargo). |
| D8 | Si alguien **cambia de cargo**: examen sin responder → se reemplaza; ya respondido → lo decide un Developer. |
| D9 | **Solo Developer** genera, ve los bancos ("base"), los exámenes asignados ("reales") y la trazabilidad. La empresa no ve nada de esto. |
| D10 | Plan de Gemini: gratuito hoy, de pago a futuro → la cola debe cuidar la cuota. |
| D11 | **Se eliminó el banco genérico.** Perfil de empresa **insuficiente** (sin objetivos, brechas ni herramientas concretas) → el banco de esa empresa y cargo se genera igual, **solo con el cargo** (sin contexto guardado); al completar su información, Developer lo regenera. *(decidido por el usuario; migración 0032)* |
| D12 | Qué pasa cuando la empresa **cambia su contexto**: se profundiza al final. Mientras tanto: los exámenes ya asignados no se tocan; los bancos nuevos usan el contexto vigente. |

Volumen de referencia: 25–50 empleados por empresa → ~5–10 cargos → ~10–15 llamadas a Gemini por empresa.

---

## 2. Qué existe hoy (y se reutiliza)

| Pieza | Archivo | Se reutiliza para |
|---|---|---|
| Catálogo de cargos por empresa | `services/positionService.js`, `clarity_auth.company_positions` | Cargo canónico |
| Cargo del empleado + estado `confirmed/mismatch/pending` | `services/onboardingService.js`, `identityService.js` | Disparador de la asignación |
| Contexto de empresa + perfil estructurado | `services/companyContextService.js`, `gemini/prompts/companyProfile.js` | Brief diagnóstico |
| Generación con validadores | `gemini/diagnosticExamGenerator.js` (`validateCompetencyQuestions`, `shuffleOptions`) | Generación de variantes |
| Exámenes versionados y retención | `diagnostic/laboratoryExamService.js`, `diagnosticRetention.js` | Examen real de la persona |
| Cliente Gemini con pausa por cuota | `gemini/geminiClient.js` (`GeminiUnavailableError.retryAfterSeconds`) | Freno de cola |
| Protección contra inyección en prompts | `utils/promptData.js` (`asPromptData`) | Datos de empresa como dato |
| Antiduplicados HTTP | `middleware/idempotency.js` | Primera barrera (la definitiva es la base de datos) |
| Auditoría HTTP | `middleware/auditTrail.js` → `clarity_auth.audit_log` | Complementa, no reemplaza, la nueva trazabilidad |

### Brechas que el diseño corrige

1. `job_title_skills` es **global** y su clave es el cargo en minúsculas (sin quitar tildes ni espacios dobles).
2. `confirmOnboardingCargo` acepta **texto libre**, sin comprobar el catálogo ni el largo.
3. La generación tarda hasta 90 s y `inBackground` vive **en memoria**: se pierde al reiniciar y se duplica con varias instancias.
4. Si Gemini falla a mitad de un examen, **se pierde lo que sí salió**.
5. El plazo del examen hoy cuenta desde `approved_at` (migración 0023).
6. No existe registro de **qué se generó, con qué contexto, con qué modelo ni quién lo pidió**.

---

## 3. Conceptos

- **Cargo canónico (`position_key`)**: `trim → minúsculas → sin tildes → espacios colapsados`. Se guarda junto al nombre visible.
- **Brief diagnóstico**: resumen saneado del perfil de la empresa. Solo texto breve y estructurado (objetivos, brechas, herramientas, estilo). Nunca incluye datos de personas.
- **`context_hash`**: huella del brief usado. Dos bancos con el mismo hash se generaron con el mismo contexto.
- **Banco**: conjunto de variantes para (empresa, cargo). Siempre es de una empresa; puede llevar el contexto de la empresa o no.
- **Variante**: un examen completo (hasta 9 competencias × 3 preguntas).
- **Examen real**: la copia que recibe una persona (`diagnostic_exams`), con preguntas y opciones mezcladas.

---

## 4. Modelo de datos

> Esquema `public`, junto a `diagnostic_exams`. RLS activado **sin políticas** (solo el backend con la clave de servicio), igual que el cierre de la migración 0013.
> Tipos de id: `uuid`. `company_id` = `public.companies.id`.

### 4.1 `diagnostic_banks`
| Columna | Tipo | Nota |
|---|---|---|
| id | uuid pk | |
| company_id | uuid fk | siempre la empresa dueña del banco |
| position_key | text not null | cargo canónico |
| position_name | text not null | tal como se muestra |
| kind | text | siempre `company` (se conserva la columna; el tipo genérico se eliminó en la 0032) |
| status | text | `generating` \| `ready` \| `failed` \| `retired` |
| skill_ids | uuid[] | máx. 9 (`MAX_SKILLS_PER_EXAM`) |
| context_snapshot_id | uuid fk null | brief usado; `null` si la empresa no tenía contexto suficiente (se generó solo con el cargo) |
| variants_expected | smallint | 1 o 2 (D2) |
| created_by | uuid | Developer que pulsó el botón |
| requested_via | text | `bulk_button` \| `new_position` \| `retry` \| `manual_lab` |
| created_at / ready_at | timestamptz | |
| retired_at / retired_by / retired_reason | | |

Índice único parcial: **un solo banco activo** por (company_id, position_key) con `status in ('generating','ready')`.

### 4.2 `diagnostic_bank_variants` y `diagnostic_bank_questions`
- `variants`: `id, bank_id, variant_no (1..n), status (generating|ready|failed), ready_at`. Único (bank_id, variant_no).
- `bank_questions`: `id, variant_id, skill_id, order_index, question_text, options jsonb, correct_index, rationale, facet, difficulty, flagged_at, flagged_by, flag_reason, retired_at`.
- Se guarda **cada competencia aceptada en cuanto llega** (progreso parcial): un reintento pide solo las que faltan.

### 4.3 `diagnostic_context_snapshots`
`id, company_id, context_hash, brief jsonb (ya saneado), source ('profile'|'answers'|'none'), created_at`. Único (company_id, context_hash).
Permite reproducir **qué se le envió a la IA** sin guardar el texto original de la empresa en otro sitio.

### 4.4 `diagnostic_generation_jobs` (cola durable)
| Columna | Nota |
|---|---|
| id, kind | `bank_variant` \| `assignment` |
| company_id, position_key, variant_no, user_id (null) | alcance |
| dedupe_key | `bank:{company}:{position}:{v}:{context_hash}` o `assign:{user}` |
| priority | 0 = alguien esperando · 1 = lote manual |
| status | `queued` \| `running` \| `waiting_quota` \| `retrying` \| `succeeded` \| `failed` \| `cancelled` \| `held` |
| attempts / max_attempts | 5 por defecto |
| next_attempt_at | backoff con *jitter* |
| locked_by / locked_until | arrendamiento: recupera trabajos de un proceso caído |
| error_code / error_detail | detalle corto, sin prompts ni respuestas |
| requested_by / requested_via / correlation_id | trazabilidad |
| created_at, started_at, finished_at | |

Índice único parcial sobre `dedupe_key` donde `status in ('queued','running','waiting_quota','retrying','held')` → imposible duplicar un trabajo activo.

### 4.5 `diagnostic_generation_runs` (una fila por llamada a Gemini)
`id, job_id, model, prompt_version, context_hash, prompt_sha256, skills_requested[], skills_accepted[], outcome (ok|quota|timeout|invalid|unavailable|not_configured), reject_reasons jsonb, duration_ms, tokens_in, tokens_out, retry_after_seconds, started_at`.
**No guarda el texto del prompt ni de la respuesta** (privacidad); solo su huella para poder comprobar reproducibilidad.

### 4.6 `ai_quota_state`
Una fila por (provider, model): `paused_until, reason, updated_at`. Sustituye el mapa en memoria de `geminiClient` para que **todas las instancias compartan el freno**.

### 4.7 `diagnostic_company_settings`
`company_id pk, auto_publish boolean default true, paused_at, paused_by, paused_reason`. (D5: pausa por empresa.)

### 4.8 Cambios en `diagnostic_exams`
**Verificado en la base real (2026-11):** `status` solo admite `draft | approved | completed` (CHECK `diagnostic_exams_status_check`) y **no se amplía**: el estado "en espera" (`held`) vive en los trabajos (4.4), no en los exámenes. Las columnas nuevas no existen todavía ni chocan con las actuales (`id, user_id, job_title, status, created_by, created_at, approved_at, version, completed_at, correct_count, total_count`). `employee_records` tiene `cedula, nombre, cargo`.

Columnas nuevas (todas nullables, aditivas): `bank_variant_id`, `source` (`manual` \| `auto_company`), `shuffle_seed`, `context_hash`, `assigned_at`, `assigned_by_job`, `first_opened_at`.
Las preguntas del examen real guardan `bank_question_id` (de dónde salió cada una).

### 4.9 `diagnostic_audit_events` (trazabilidad, solo se agrega)
Ver sección 8.

---

## 5. Flujos

### 5.1 Subir la planta (ya existe) → detectar cargos
1. La empresa (o Developer) sube el Excel; se guardan `employee_records` (con cargo).
2. `summarizeRoster(company)` calcula los cargos canónicos distintos (de `employee_records` ∪ `users.cargo`), cuántas personas tiene cada uno y su estado de banco: `sin banco | generando | listo | falló | solo genérico`.
3. Cuando aparece un cargo sin banco (planta nueva, alta suelta o cargo agregado al catálogo) → evento `position_detected` y aviso en el panel de Developer.

### 5.2 Botón "Generar exámenes base" (solo Developer)
1. Developer entra a la empresa y ve la tabla de cargos (sección 7).
2. Pulsa **Generar** (todos los pendientes o los que elija).
3. Servidor: valida permisos y límites → crea/obtiene el **snapshot de contexto** → para cada cargo decide el tipo de banco:
   - perfil suficiente (D11) → el banco lleva el contexto de la empresa; si no → se genera solo con el cargo.
   - variantes = 1 si hay 1 persona, 2 si hay 2 o más.
4. Inserta trabajos `bank_variant` (idempotentes por `dedupe_key`). Responde al instante con los ids.
5. El proceso de la cola los ejecuta (sección 6).

### 5.3 Asignación automática al confirmar el cargo
Disparador: `confirmOnboardingCargo` con resultado `confirmed`, y cualquier paso `mismatch → confirmed` (reconciliación de identidad o corrección del admin).
`assignExam(userId)` — **idempotente**:
1. La persona debe estar activa, no ser proveedor ni equipo de Clarity, y tener empresa y cargo confirmado.
2. Si ya tiene examen (cualquier versión) → no hace nada.
3. Si la empresa tiene `auto_publish = false` → trabajo en `held` (visible para Developer).
4. Busca banco `ready` de (empresa, cargo). Si no hay → estado `preparing` + alerta a Developer (cargo sin banco, personas esperando).
5. Elige la variante con **menos asignaciones** (reparto equilibrado), copia sus preguntas con orden y opciones mezclados por `shuffle_seed`, y crea el examen `approved` con `source` y `bank_variant_id`.
6. Evento `exam_assigned`. **Nunca** borra ni reemplaza versiones por su cuenta, salvo D8.

La respuesta de `/onboarding/cargo` no espera nada de esto: la asignación va por la cola (o en línea si el banco ya existe, que es rápido y sin IA).

### 5.4 Cambio de cargo (D8)
- Examen sin responder → se reemplaza por el del nuevo cargo (evento `exam_replaced`, con motivo y el examen anterior).
- Ya respondido → evento `cargo_changed_exam_kept` + aviso a Developer; no se genera nada.

### 5.5 Plazo (D6)
- `first_opened_at` se fija la primera vez que la persona ve las preguntas, con una sola actualización condicional (`where first_opened_at is null`).
- `due_at = first_opened_at + días de la empresa` si la empresa definió días; si no, no vence.
- Antes de abrirlo se muestra "tendrás N días desde que lo abras" (o nada si no vence).
- Exámenes anteriores: se conserva la regla actual (`approved_at`). **Verificar el cálculo de la migración 0023 antes de tocarlo.**

### 5.6 Estados que ve el empleado (`GET /diagnostic/pending`)
Se amplía la respuesta: `{ exam, state }` con `ready | preparing | none`. Nunca se bloquea el ingreso por esto.

---

## 6. Cola y manejo de cuota

- **Proceso de trabajo** dentro del backend: consulta cada pocos segundos y toma trabajos con una función SQL `claim_next_job()` que usa `FOR UPDATE SKIP LOCKED` y fija `locked_until`. Concurrencia 1–2 y pausa corta entre llamadas.
- **Prioridad**: 0 (alguien esperando) antes que 1 (lote manual); dentro del lote, primero los cargos con más personas.
- **Freno único por cuota**: cuando Gemini responde 429, se escribe `ai_quota_state.paused_until` con el `retryAfterSeconds` que ya devuelve el cliente. Mientras dure, **ningún trabajo** llama a Gemini; pasan a `waiting_quota` sin gastar intentos.
- **Reintentos** con espera creciente y *jitter* (1 min, 5, 15, 60, 180); al agotar `max_attempts` → `failed` con motivo, visible y reintentable.
- **Progreso parcial**: cada competencia aceptada se guarda al llegar; el reintento pide solo las que faltan.
- **Recuperación**: si un proceso cae, `locked_until` vence y otro toma el trabajo.
- **Reserva para el Laboratorio manual**: un tope de llamadas automáticas por hora/día para no consumir toda la cuota.
- **Topes anti-abuso**: máx. de trabajos en cola por empresa y globales; límite de frecuencia en el endpoint de generar.
- **Modelos**: se mantiene la cascada actual (lite primero).

---

## 7. Interfaz (solo Developer, Laboratorio)

Nueva pestaña **"Por cargo"** (por empresa seleccionada):

| Cargo | Personas | Banco | Variantes | Contexto | Examen base | Acciones |
|---|---|---|---|---|---|---|
| Auxiliar de bodega | 12 | Listo (empresa) | 2/2 | v3 · hace 2 d | Ver | Retirar / Regenerar |
| Contador | 1 | Falló (cuota) | 0/1 | — | — | Reintentar |
| Jefe de logística | 1 | Sin banco | — | — | — | Generar |

- Botón **Generar exámenes base** (todos los pendientes) y por fila.
- Al abrir un cargo: sección **Base** (variantes y preguntas, con opción "marcar pregunta") y sección **Reales** (cada persona, su variante, estado y resultado).
- **Cola**: panel con trabajos en espera, pausa por cuota ("reanuda a las 3:42 p. m."), fallidos y reintentar/cancelar.
- **Pausar publicación automática** por empresa (con motivo).
- Alertas: cargos sin banco con personas esperando; trabajos fallidos.

---

## 8. Trazabilidad (diseño)

### 8.1 Objetivo
Poder contestar, para cualquier examen real y cualquier pregunta:
**¿quién lo pidió? ¿cuándo? ¿con qué contexto? ¿con qué modelo? ¿cuántos intentos? ¿qué se rechazó? ¿a quién se le entregó y qué hizo con él?**

### 8.2 Registro de eventos `diagnostic_audit_events` (solo se agrega)
| Columna | Nota |
|---|---|
| id, occurred_at | |
| correlation_id | une todos los eventos de un mismo flujo (un clic de "Generar", una asignación) |
| actor_type | `developer` \| `system` \| `employee` |
| actor_id | quién (null si sistema) |
| company_id, subject_type, subject_id | sobre qué (`bank`, `variant`, `job`, `exam`, `question`, `company`) |
| action | catálogo cerrado (abajo) |
| details | jsonb **mínimo**: ids, contadores, códigos; sin textos de preguntas, prompts ni datos personales |

- **No se puede modificar ni borrar**: un disparador rechaza `UPDATE`/`DELETE`, y la política de retención (p. ej. 24 meses) la ejecuta un proceso administrativo explícito, no la aplicación.
- Escritura **dentro de la misma transacción** que el cambio cuando es posible (función SQL); si no, antes de responder. A diferencia de `auditTrail` (de mejor esfuerzo), aquí **un evento perdido es un error**.

### 8.3 Catálogo de acciones
`position_detected` · `bank_generation_requested` · `job_started` · `gemini_call` (outcome) · `quota_pause_started/ended` · `variant_ready` · `bank_ready` · `bank_failed` · `bank_retired` · `question_flagged` · `question_retired` · `auto_publish_paused/resumed` · `exam_assigned` · `exam_replaced` · `cargo_changed_exam_kept` · `exam_opened` · `exam_submitted` · `job_retried` · `job_cancelled` · `context_snapshot_created`.

### 8.4 Linaje (cómo se cruzan los datos)
```
examen real ──► bank_variant ──► bank ──► context_snapshot (qué contexto)
     │               │             └──► created_by / requested_via (quién y cómo)
     │               └──► jobs ──► generation_runs (modelo, intentos, rechazos, duración)
     └──► preguntas: bank_question_id (de qué pregunta salió) + shuffle_seed (cómo se mezcló)
```
Con eso se reconstruye exactamente lo que recibió cada persona, incluido el orden.

### 8.5 Qué se ve en pantalla
- **Historia del examen** (línea de tiempo): asignado → abierto → enviado, con su variante y banco de origen.
- **Origen del banco**: quién lo generó, cuándo, versión de contexto, modelos usados, intentos, rechazos.
- **Registro filtrable** por empresa, cargo, persona, acción y fecha, con exportación.

### 8.6 Privacidad dentro de la trazabilidad
No se guardan prompts ni respuestas de la IA; solo su huella (`sha256`) y el brief **ya saneado**. Los eventos no llevan nombres ni correos de empleados: solo ids.

---

## 9. Seguridad

| Tema | Medida |
|---|---|
| Autorización | Rutas de generación, bancos, cola y trazabilidad: `requireClarityAdmin`. Empleado: solo su propio estado. La empresa y el cargo salen **de la base**, nunca del cuerpo de la petición. |
| Alcance por empresa | Todo banco `company` lleva `company_id`; una asignación solo puede usar bancos de la empresa de la persona. **Un banco jamás se reutiliza en otra empresa.** |
| Datos hacia la IA | Solo cargo + brief saneado. Se eliminan correos, teléfonos y números de identificación antes de enviar; aviso en el cuestionario ("no escribas nombres de personas"). |
| Inyección de prompt | El brief va como dato (`asPromptData`), con tope de largo; la salida se valida (validadores actuales + sin URLs ni datos personales). |
| Base de datos | RLS activado sin políticas; solo el backend. Restricciones únicas como garantía final de idempotencia. |
| Entradas | `zod` para cuerpos y parámetros; ids con `uuidSchema`; `position_key` solo de valores existentes en la base. |
| Abuso | Límites de frecuencia en generar; tope de trabajos por empresa; la cola con concurrencia baja. |
| Secretos y logs | La clave de Gemini sigue yendo en cabecera; no se registran prompts/respuestas ni datos personales en logs. |
| Datos de clientes y Google | Revisar términos del plan de Gemini (el gratuito puede usar el contenido para mejorar productos; **no verificado**), avisar a las empresas en el cuestionario y reflejarlo en contrato y política de privacidad (Ley 1581: revisión legal). |

---

## 10. Casos límite

| Caso | Comportamiento |
|---|---|
| Doble confirmación / dos pestañas | `assignExam` idempotente + `dedupe_key` única |
| Cargo no está en el catálogo | Se normaliza; si no existe → queda `mismatch`/pendiente de revisión y se registra (no se asigna) |
| Cargo "Contador" vs "contador " vs "CONTADOR" | Un solo `position_key` |
| Empresa sin contexto completo | Su banco se genera solo con el cargo; se regenera al completar su información |
| Perfil vacío porque la IA falló | `source='answers'` (respuestas recortadas) o solo con el cargo |
| Cargo con 1 persona | 1 variante |
| Cargo sin banco al entrar alguien | `preparing` + alerta |
| Banco personalizado listo después | Solo lo reciben los siguientes; **no** se cambia un examen ya entregado |
| Gemini sin cuota | Freno compartido, trabajos en `waiting_quota`, sin perder progreso |
| Proceso caído a mitad | El arrendamiento vence y otro proceso retoma |
| Pregunta mala detectada | Se retira; el banco se regenera; afecta solo a quien no lo ha empezado |
| Empresa pausada | Asignaciones en `held` hasta que Developer reanude |
| Persona eliminada con trabajo pendiente | El trabajo se cancela (`cancelled`) y se registra |
| Empresa suspendida | No se generan ni asignan exámenes |
| Developer genera a mano a la vez | Se mantiene `VERSION_CONFLICT`; la automatización no reemplaza versiones |
| Retención (máx. 3 versiones) | La automatización solo crea la versión 1 |
| Examen sin vencimiento configurado | No vence |

---

## 11. Pruebas

Se sigue el patrón actual de inyección de dependencias (`createLaboratoryExamService(repo, { generate })`):

- Unidad con reloj falso y Gemini simulado: transiciones de estado de trabajos, backoff, pausa por cuota, reanudación.
- `assignExam`: idempotencia, reparto de variantes, mezcla reproducible con `shuffle_seed`, cargo no confirmado, empresa pausada, persona inactiva.
- Aislamiento entre empresas: un banco de la empresa A **nunca** se elige para la B.
- Trazabilidad: cada flujo emite sus eventos con el mismo `correlation_id`; los eventos no contienen texto de preguntas ni datos personales; `UPDATE`/`DELETE` sobre eventos falla.
- Migraciones: aditivas y re-ejecutables (como las existentes).
- Frontend: pestaña "Por cargo", estados `preparing/ready`, cola y pausa.

---

## 12. Orden de construcción

| Etapa | Contenido | Notas |
|---|---|---|
| **E0 Endurecer** | Cargo canónico (`utils/positionKey.js`), validación del cargo contra el catálogo y largo máximo en los 5 puntos de entrada, sin duplicados en el catálogo; script de verificación de la base real | Hecha. **Sin tabla de habilidades por empresa**: cada banco ya guarda su `skill_ids` (4.1), así que no hace falta |
| **E1 Contexto** | Brief saneado, `context_hash`, snapshot, parámetro `company` en el generador; el Laboratorio manual ya lo usa | Sin cola todavía |
| **E2 Datos y cola** | Tablas 4.1–4.9, eventos de auditoría, repositorios, proceso de trabajo, estado de cuota | Con pruebas |
| **E3 Developer** | Pestaña "Por cargo", botón de generar, cola, pausa, retiro/regenerar, historia | |
| **E4 Asignación** | `assignExam` al confirmar cargo, estados del empleado, `first_opened_at` y plazo | |
| **E5 Operación** | Alertas, exportación de trazabilidad, documentación, ajuste de límites | |

---

## 13. Pendientes

- **D12** (cambio de contexto de la empresa): decidir al final.
- **D11**: confirmar la regla de "perfil insuficiente".
- Confirmar si, además del botón, un cargo sin banco al que ya llegó alguien debe **generarse solo** (propuesta: no; alerta, para no gastar cuota sin que Developer lo apruebe).
- Revisión legal de términos de Gemini, política de privacidad y contrato.
- Verificar en la base real: valores permitidos de `diagnostic_exams.status`, columna `employee_records.cargo`, y cálculo del plazo de la migración 0023.

### Nota de la etapa 0 (hecha)

Qué cambió (todo aditivo, sin migraciones):

- `backend/utils/positionKey.js`: `cleanPositionName` (lo que se guarda), `normalizePositionKey` (lo que se compara: sin tildes, mayúsculas, espacios de más ni caracteres invisibles), `samePosition`, `findPosition`.
- **Confirmar cargo en /onboarding** (`onboardingService.confirmOnboardingCargo`): máximo 120 caracteres; si la empresa tiene catálogo, el cargo debe estar en él y se guarda **con el nombre del catálogo**; la comparación con el cargo que registró la empresa ignora tildes y mayúsculas (menos falsos `mismatch`). Sin catálogo se acepta el texto, ya limpio (empresas antiguas).
- **Reconciliación de `mismatch`** (`identityService`): misma comparación por clave canónica.
- **Catálogo** (`positionService`): no deja crear ni cargar "Análista" si ya existe "Analista"; la carga masiva junta variantes y conserva la primera escritura.
- **Otros puntos de entrada** con la misma limpieza y el mismo límite: invitación individual (`validations/invitation.js`, que antes no tenía máximo), planta en Excel, corrección del admin de empresa y corrección del Developer.
- `backend/sql/diagnostics/0031_auto_exams_prerequisites_readonly.sql`: consultas de solo lectura para ver en la base real los estados permitidos de `diagnostic_exams`, la columna `employee_records.cargo`, cargos duplicados en catálogos y personas cuyo cargo no está en el catálogo.

Hallazgos que condicionan etapas siguientes:

- **Plazo (D6)**: hoy se calcula en `learningInsightsService.js` (líneas ~53–61) como `approved_at || created_at` + `companies.diagnostic_exam_due_days`. En E4 los exámenes automáticos usarán `first_opened_at`; los manuales conservan su regla.
- Si el catálogo de una empresa está **vacío**, el cargo se acepta como texto libre. Para los bancos (E2) se usará la clave canónica de ese texto.
- Si la lectura del catálogo falla, `listCompanyPositions` devuelve vacío (ya lo hacía) y la confirmación acepta el texto: se prefirió no bloquear el ingreso de una persona por un fallo transitorio.

### Nota de la etapa 1 (hecha)

Qué cambió (sin migraciones; el Laboratorio manual ya usa el contexto de la empresa):

- `backend/services/diagnostic/companyBrief.js`: arma el **resumen saneado** de la empresa (actividad, objetivos, brechas, herramientas, equipo, estilo) a partir del perfil estructurado, o de las respuestas si no hay perfil. Quita correos, enlaces y números largos; cada texto queda en una línea, sin comillas ni etiquetas y con largo acotado; trae un `hash` SHA-256 del contenido (para saber con qué contexto se generó). Regla D11: se usa si hay **al menos una** sección útil (objetivos, brechas o herramientas); si no, el examen queda genérico (`MIN_USEFUL_SECTIONS`).
- **Generador**: `buildExamPrompt` recibe `company` y lo manda como dato (`DATOS.empresa`) con una regla 7 que pide ambientar los escenarios sin citar el contexto ni nombrar la empresa. Sin contexto el prompt es idéntico al anterior. `PROMPT_VERSION = 'exam-v2'` queda disponible para la trazabilidad (E2). Los validadores ahora **rechazan preguntas con enlaces o correos** (señal de una instrucción colada en los datos).
- **Servicio del Laboratorio**: `runGeneration` carga el resumen de la empresa de la persona (nuevo `loadCompanyBrief` inyectable; el repositorio ahora trae `company_org_id`, que no sale al cliente). **Si leer el contexto falla, se genera igual** sin él. La respuesta de `generate-exam` incluye `context: { used, source, reason, hash }` (nunca el texto). `regenerateCompetency` usa el mismo contexto.
- **Panel del Laboratorio**: en la pantalla de confirmación se ve "Contexto de la empresa: Aplicado (perfil de la empresa)" o por qué no se aplicó.
- **Cuestionario de la empresa** (primer ingreso y edición): aviso de que se usa IA de un tercero y de que no se escriban nombres de personas, correos ni números de identificación.
- Prueba de mutación: si se rompe la conexión del contexto con el generador, fallan 2 de las 7 pruebas nuevas del servicio.

Decisiones tomadas en esta etapa:

- Cifras cortas ("30 %", "25 personas", "2025-2026") se conservan; números de 7 o más dígitos (teléfonos, NIT, cédulas) se omiten. Cifras largas de negocio (p. ej. un presupuesto "1.500.000") también se omiten: es el costo de no depender de adivinar qué es un dato personal.
- No se pueden detectar nombres propios dentro de un texto libre: por eso el aviso en el cuestionario.
- El `hash` se calcula del resumen ya saneado, no de los textos originales.

También se corrigió una prueba intermitente (`src/App.routes.test.jsx`): esperaba un número fijo de turnos a que cargaran las páginas y fallaba con la máquina ocupada; ahora espera la condición.

### Nota de implementación — E2 (datos y cola)

- **Migración `backend/sql/0031_diagnostic_banks_and_jobs.sql`** (la ejecuta el Developer en Supabase): tablas de bancos, variantes, preguntas, snapshots de contexto, cola de trabajos, llamadas a Gemini, estado de cuota, ajustes por empresa y eventos de auditoría (solo se agregan: un trigger bloquea UPDATE/DELETE/TRUNCATE). RLS activa sin políticas; las funciones `enqueue_diagnostic_job` y `claim_diagnostic_job` solo las ejecuta `service_role`. Probada sobre PGlite (Postgres en memoria).
- **Servicio de bancos** (`banks/bankService.js`): une la planta (employee_records + usuarios, el cargo de la cuenta manda), cuenta personas por cargo canónico, crea un banco por empresa y cargo con 2 variantes (1 si hay una sola persona) o el banco genérico si el contexto no alcanza (D11), es idempotente y respeta el aislamiento entre empresas. `retireBank` exige motivo y cancela lo pendiente.
- **Procesador** (`banks/generationWorker.js`): toma un trabajo, genera la variante y guarda **por competencia** lo que va saliendo, de modo que un reintento pide solo lo que falta. La variante 2 espera a la 1 y recibe sus preguntas para no repetirlas. Sin cuota de Gemini se **pausa toda la cola** hasta que se renueve (sin reintentos en ráfaga y sin gastar intentos). Reintentos con espera creciente; al agotarlos, trabajo, variante y banco quedan fallidos y lo pendiente se cancela. Si el proceso cae, el arrendamiento vence y otro retoma el trabajo. Nunca lanza.
- **Trazabilidad**: cada llamada a Gemini deja una fila (modelo, versión del prompt, hash del contexto y del prompt, competencias pedidas/aceptadas, motivos de rechazo, duración) y cada paso un evento con `correlation_id`; nunca se guardan textos de preguntas, prompts ni datos personales. Si la huella no se puede escribir tras 3 intentos, el banco se guarda igual y el trabajo queda marcado `trace_incomplete`.
- **Arranque** (`banks/bankWorkerBootstrap.js`, conectado en `backend/index.js`): `DIAGNOSTIC_WORKER_ENABLED` (por defecto encendido), `DIAGNOSTIC_WORKER_CONCURRENCY` (1–3, por defecto 1), `DIAGNOSTIC_WORKER_POLL_MS` (≥1000, por defecto 5000). Varias instancias son seguras. Si la cola falla (p. ej. migración sin aplicar) el servidor sigue y el worker espacia sus intentos y avisa una sola vez. Apagado ordenado con SIGTERM/SIGINT.
- **Limitación conocida**: las competencias de un cargo nuevo se resuelven con `getSkillsForJobTitle`, que puede usar Gemini y, si no responde, un emparejamiento local; ese resultado queda fijo en el banco. Si fuera de baja calidad, se retira el banco y se genera de nuevo (E3 traerá el botón).

### Nota de implementación — E3 (Developer)

- **Rutas** (`/api/laboratory/banks/...`, detrás de `requireAdmin`: solo equipo de Clarity; quién actúa sale de la sesión, nunca del cuerpo, y los cuerpos son estrictos): resumen de la empresa por cargo, pedir bancos (todos o por cargo), cola, registro filtrable, publicación automática, detalle de un banco, retirar, regenerar y marcar una pregunta. Pedir/regenerar tiene tope por persona y hora; la cola completa tiene un tope global de 400 trabajos pendientes (429 `QUEUE_FULL`).
- **Detalle de un banco = trazabilidad en pantalla**: quién lo pidió y cómo, contexto de la empresa usado (huella y resumen), preguntas por variante, cada trabajo (intentos, error) y cada llamada a Gemini (modelo, resultado, competencias aceptadas, duración, versión del prompt) y el historial de eventos. Sin prompts ni respuestas crudas de la IA.
- **Pestaña "Por cargo"** en el Laboratorio (selector «Exámenes | Por cargo» en la vista principal): tabla de cargos con estado, variantes y botones según el estado; botón «Generar exámenes base (N)» solo con lo pendiente; avisos de pausa por cuota y de contexto insuficiente; panel de cola; interruptor de publicación automática (pausar exige motivo); diálogo de motivo para retirar, regenerar, marcar y pausar. Se refresca sola: cada 6 s con trabajos en marcha, cada 30 s en reposo y nunca con la pestaña oculta.
- **Decisiones**: un banco fallido se reintenta sin motivo (no hay nada que retirar). «Marcar pregunta» solo deja constancia y no la excluye todavía: se corrige regenerando el banco. No se agregó cancelar trabajos sueltos: cancelar una variante dejaría el banco a medias; se retira el banco entero.
- **Pendiente para E4/E5**: la sección «Reales» (cada persona, su variante y resultado) necesita que existan exámenes asignados (E4); exportar el registro y las alertas de cargos sin banco con personas esperando (E5).

### Nota de implementación — E3.5 (calidad del banco)

Se revisó el primer banco real (Contador, 2 variantes de 27 preguntas) y se midió antes de corregir. Hallazgos y qué se hizo:

| Hallazgo | Medición | Corrección |
|---|---|---|
| Clave de respuesta equivocada | 1 de 54 (marcaba como correcta una opción absurda) | Revisión independiente: una segunda llamada elige la mejor opción sin ver la clave; si discrepa, se regenera la competencia. Con las 54 preguntas viejas atrapó el error real. |
| La correcta casi siempre es la más larga | 22/27 y 24/27; 43 % superaba en más de 10 % a la más larga | Prompt `exam-v3` más estricto + control: se rechaza una competencia si 2 de 3 preguntas están sesgadas. Con Gemini real bajó a 17 % (5 y 4 de 27). Queda un sesgo leve: la correcta sigue siendo la más larga o empata en ~80–90 %, por margen pequeño. |
| La variante 2 copia los escenarios de la 1 | similitud mediana 0.80 (distintas: ≤ 0.09) | Mostrarle las preguntas anteriores NO sirve (las copia). Ahora recibe un **enfoque obligatorio distinto** y las **facetas ya usadas**; el texto anterior solo se usa para comprobar (límite 0.35). Con Gemini real: mediana 0.09, máxima 0.27. |
| Errores de ortografía | "Acceptas", "Sedes", "evaluyes"… | El revisor los reporta, pero el modelo pequeño inventa errores (palabras sin tilde que sí estaban bien escritas): solo se acepta una errata si la palabra aparece **tal cual** en la pregunta. Atrapó erratas reales ("Reunes", "Ascribes", "cuarent8"). |
| Competencias poco adecuadas (Jira para un Contador) | 9 competencias, ninguna de contabilidad | Diálogo **«Competencias»** en cada fila de Por cargo: ver las que propone la IA (o las ya aprobadas), quitar, agregar de la taxonomía (máx. 9) y aprobar. Se guardan por nombre de cargo y valen para todas las empresas; los bancos nuevos las usan en vez de volver a preguntarle a la IA. |

Reglas de diseño:
- **La calidad nunca tumba un banco.** En el primer intento un problema rechaza la competencia y se regenera; en el último se acepta y la pregunta queda **marcada** (`flagged_at`/`flag_reason`, «Control automático…» o «Verificación automática…») para que Developer la vea.
- La verificación falla en abierto: si el revisor no responde, el banco se genera igual y la llamada queda registrada (`verify-v1`).
- Cada banco ahora cuesta ~4 llamadas por variante (2 de generación y 2 de verificación como máximo), ~40 s por variante.

Otros arreglos descubiertos al probar con Gemini real:
- El lector aceptaba solo `{"competencies": [...]}`; el modelo a veces devuelve la lista sola → se acepta ambas formas.
- El modelo deja a veces una coma sobrante antes de `}` o `]` → se repara (único arreglo que se intenta).
- `approve-skills` fallaba al aprobar dos veces el mismo cargo (`upsert` sin `onConflict`) → corregido y cubierto con prueba.
- El componente `Switch` generaba clases distintas a las de su CSS (se veía como casilla) → corregido.

### Nota de implementación — rediseño de la pestaña «Por cargo» y del panel de detalle

- **Pantalla principal:** cada fila muestra UNA acción principal según el estado del banco (Generar, Reintentar o Ver) y el resto en un menú de tres puntos (Ver banco, Competencias, Regenerar, Retirar); así la columna no se apila ni cambia de ancho. La columna Cargo lleva el número de personas; el Banco lleva su estado y una barra de variantes listas. Tres tarjetas resumen (contexto, generación, publicación automática) reemplazan las anteriores. Cuando no hay nada por generar no se muestra un botón deshabilitado sino el estado («Todos los cargos tienen su examen base» / «Generando…»). En pantallas angostas se oculta la columna «Examen base» para que las acciones queden a la vista.
- **Panel de detalle (ancho xl) con pestañas fijas:** Resumen (origen, competencias como etiquetas, contexto usado), Preguntas, Generación (trabajos y llamadas a Gemini, distinguiendo generación de revisión) e Historial (cronológico, con color por resultado). En Preguntas: selector de variante, competencias desplegables (solo la primera abierta), «Solo marcadas», «Expandir/Contraer todo»; cada pregunta muestra número, dificultad, faceta, opciones con letra, la correcta resaltada y la explicación a un clic.
- **Design system:** componentes nuevos `Tag`, `DescriptionList`, `Disclosure`, `SummaryCard`; `Tabs` con `variant="line"`, `size="sm"` y contador; `SlideOver` con `size="xl"` y franja `toolbar`; tokens `--panel-width-*` y `--measure`. Todo con tokens, sin medidas sueltas; documentado en `/ui-kit`.

### Nota de implementación — se elimina el banco genérico

Decisión del usuario (el respaldo genérico «no va»): todo banco es de UNA empresa y UN cargo.

- **Sin contexto suficiente:** el banco se genera igual, solo con el cargo (el prompt no lleva datos de la empresa y no se guarda snapshot de contexto). La tabla lo marca como «Solo con el cargo» (frente a «Con contexto de la empresa»), la tarjeta de contexto lo avisa y, al completar la empresa su información, Developer lo regenera (pedir los bancos de nuevo avisa con `stale_context_kept` en vez de cambiarlos solos).
- **Migración `0032_diagnostic_banks_without_generic.sql`** (incremental sobre la 0031, idempotente): borra los genéricos que hubiera, deja `kind` solo en `company`, `company_id` obligatorio, contexto opcional y quita `auto_generic` del origen de un examen.
- **Código:** se quitó el tipo genérico del servicio de bancos, de los repositorios, de las rutas (`/generic`), de la interfaz (la pestaña «Genéricos» que se había agregado y los estados «Solo genérico») y de las pruebas. Quedó lo compartido que sí sirve: `useBankWorkspace`, `startPolling` y `bankDialogs`.

### Nota de implementación — E4 (asignación automática a personas reales)

- **Quién y cuándo:** `assignment/assignmentService.js` entrega el examen cuando una persona queda con el cargo confirmado (al confirmarlo en el onboarding, al resolver un conflicto de cargo, al aparecer en la planta quien ya tenía acceso, o cuando el Admin le corrige el cargo). Es idempotente: quien ya tiene un examen no recibe otro. Solo reciben Usuario y Admin (Admin únicamente si la empresa habilitó que sus administradores se capaciten); Developer nunca. Las entregas corren en segundo plano y nunca frenan el onboarding.
- **Qué recibe:** la variante del banco con menos entregas (empate → la de menor número), con el orden de preguntas y de opciones barajado con una semilla guardada (`shuffle_seed`) y el índice correcto recalculado. El examen queda `approved`, `source='auto_company'`, con `bank_variant_id`, `context_hash` y `assigned_at`.
- **Esperas:** si el banco no está listo o la publicación automática está pausada, la persona queda «esperando» y Evaluaciones le dice «Estamos preparando tu examen». Se le entrega: al quedar listo el banco (el worker llama `assignWaiting` por empresa y cargo), al reanudar la publicación, y como red de seguridad al consultar `GET /diagnostic/pending` (que además devuelve `state: ready | preparing | none`).
- **Cambio de cargo (D8):** un examen automático sin responder de otro cargo se reemplaza (`exam_replaced`); si ya lo respondió o era manual se conserva (`cargo_changed_exam_kept`).
- **Plazo:** en los automáticos los días de la empresa (`diagnostic_exam_due_days`) cuentan desde que la persona recibe las preguntas por primera vez (`first_opened_at`, se fija una sola vez); antes no hay fecha. Los manuales y antiguos siguen contando desde la aprobación.
- **Developer:** la tabla «Por cargo» muestra por cada cargo cuántos exámenes se entregaron y cuántas personas esperan; el panel del banco tiene la pestaña «Entregados» (persona, variante, fechas, estado y resultado). Eventos nuevos en el historial: `exam_assigned`, `exam_opened`, `exam_submitted`.

### Nota de implementación — banco automático para un cargo nuevo

Cuando alguien queda con el cargo confirmado y su cargo no tiene NINGÚN banco, la entrega (`assignExam`) pide generarlo sola (`requestBankGeneration`, origen `new_position`, actor «sistema»): 1 variante si el cargo tiene 1 persona, 2 si tiene más. La persona queda «preparando» y recibe su examen cuando el banco esté listo. No se pide si el cargo ya tiene un banco en cualquier estado: uno fallido o retirado a propósito lo decide Developer (si no, cada consulta de Evaluaciones volvería a gastar cuota de Gemini). Si la cola está llena, la persona sigue esperando y se reintenta en su próxima consulta. El servicio de bancos compartido vive en `banks/defaultBankService.js`.
