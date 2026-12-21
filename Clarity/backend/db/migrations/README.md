# Migraciones

`db/schema/` es el esquema completo para una base nueva. Los cambios sobre una base que ya existe van aquí,
numerados, y cada uno es **idempotente** (se puede correr más de una vez) y va en una sola transacción.

Cómo aplicar uno: pegar el archivo completo en el SQL Editor de Supabase (siempre primero en DEV) y ejecutarlo.

| Script | Qué cierra |
| --- | --- |
| `0001_revision_final.sql` | PRV-01, DAT-06, DAT-07, DAT-09 / ADV-13, DAT-10, DAT-14, ADV-12 |

`0001` no está reflejado todavía en `db/schema/` (salvo el cierre de vistas de `99_security.sql`): hasta que el dueño
vuelque el esquema real como línea base, la verdad para una base existente es este directorio.
