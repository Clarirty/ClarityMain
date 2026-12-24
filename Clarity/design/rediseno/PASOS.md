# Paso a paso

Pega un mensaje a la vez. No pases al siguiente hasta revisar el resultado. El orden de las olas 4a a 4e es el recomendado (decisión abierta 5): cámbialo si prefieres otro.

## Buenas prácticas: pega esto junto con el paso 0 y al abrir un chat nuevo

```text
En cada paso:
- Antes de editar, dime qué archivos vas a cambiar y espera mi visto bueno.
- Sigue las convenciones del repositorio y las secciones 9.3, 9.4 y 9.5 de design/rediseno/DESIGN_SYSTEM.md.
- Cambios pequeños, un commit por componente o pantalla. No hagas push sin preguntarme.
- No agregues dependencias sin preguntarme.
- No cambies lógica, API ni permisos junto con el diseño.
- Al terminar, corre lint, pruebas y build, y cumple la lista de la sección 9.6.
- Compara con las capturas y dime qué quedó distinto y qué no pudiste comprobar.
```

## Paso 0. Revisión (sin cambiar código)

```text
Lee design/rediseno/LEEME.md. Revisa el repositorio y src/components. Corrige el mapa de la sección 9.1 con lo que existe, dime cómo se prueba y se compila el proyecto, qué riesgos ves y el plan de la ola 1. No modifiques nada. Al terminar, detente.
```
**Revisa antes de seguir:** El mapa coincide con tu código y entiendes el plan.

## Paso 1. Tokens y tema

```text
Lee design/rediseno/LEEME.md. Implementa la ola 1 (secciones 3 y 9.2): tokens.css y los atributos data-ui y data-theme en el layout autenticado. Al terminar, detente.
```
**Revisa antes de seguir:** La landing y las legales se ven idénticas y la app se lee bien.

## Paso 2. Componentes base

```text
Lee design/rediseno/LEEME.md. Implementa la ola 2 (secciones 4, 5 y 8). Empieza por Button y los campos; crea /ui-kit solo para desarrollo, con todos los estados. Un commit por componente. Al terminar, detente.
```
**Revisa antes de seguir:** En /ui-kit cada componente coincide con las capturas, también con teclado.

## Paso 3. Menú, barra superior y acceso

```text
Lee design/rediseno/LEEME.md. Implementa la ola 3: Sidebar, topbar, encabezados, StatusPage, login y errores, detrás del flag ui.shell. Al terminar, detente.
```
**Revisa antes de seguir:** Los 4 paneles navegan bien en computador, tablet y móvil.

## Paso 4a. Panel de empleado

```text
Lee design/rediseno/LEEME.md. Implementa la ola 4a, una pantalla a la vez: Dashboard, Cursos, Desafíos, Evaluaciones, Rendimiento y visor. Al terminar, detente.
```
**Revisa antes de seguir:** Se puede hacer un examen, un desafío y ver un curso de principio a fin.

## Paso 4b. Panel de administración

```text
Lee design/rediseno/LEEME.md. Implementa la ola 4b, una pantalla a la vez. Al terminar, detente.
```
**Revisa antes de seguir:** Gráficas y el informe en PDF revisados.

## Paso 4c. Cursos

```text
Lee design/rediseno/LEEME.md. Implementa la ola 4c: catálogo, wizard, editor y revisión. Al terminar, detente.
```
**Revisa antes de seguir:** No se pierde nada si se cae la red; se puede reordenar con teclado.

## Paso 4d. Panel Developer

```text
Lee design/rediseno/LEEME.md. Implementa la ola 4d, una pantalla a la vez. Al terminar, detente.
```
**Revisa antes de seguir:** Las tablas grandes cargan paginadas y fluidas.

## Paso 4e. Panel Proveedor

```text
Lee design/rediseno/LEEME.md. Implementa la ola 4e. Al terminar, detente.
```
**Revisa antes de seguir:** Jefe y profesor ven solo lo que les corresponde.

## Paso 5. Limpieza

```text
Lee design/rediseno/LEEME.md. Implementa la ola 5: retira alias, .theme-light, componentes y flags que ya no se usen. Muéstrame la lista antes de borrar. Al terminar, detente.
```
**Revisa antes de seguir:** No queda nada viejo en uso y la landing sigue igual.
