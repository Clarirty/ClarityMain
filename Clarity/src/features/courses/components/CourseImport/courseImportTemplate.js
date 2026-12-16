/** Plantilla descargable de la carga masiva. Los comentarios <!-- … --> se ignoran al cargar. */
export const COURSE_IMPORT_TEMPLATE = `<!--
  PLANTILLA DE CURSO · Clarity Learning
  -------------------------------------
  - Cada archivo .md es UN curso con todos sus módulos. Para cargar varios cursos, sube varios archivos.
  - La primera línea es "# Título del curso" (solo una vez por archivo).
  - Justo debajo del título van sus datos:
      descripción:  obligatoria, hasta 300 caracteres.
      competencias: de 1 a 3, separadas por comas, escritas como en la taxonomía de Clarity.
      horas:        opcional (por ejemplo 2 o 1,5).
  - Cada módulo empieza con "##":
      ## Título             → lectura (Markdown normal: negritas, listas, tablas, enlaces, imágenes por URL).
      ## Video: Título      → la primera línea es la URL del video.
      ## Quiz: Título       → preguntas numeradas y opciones con [ ] o [x] (exactamente una [x]).
  - Dentro de una lectura usa "###" para subtítulos ("#" es el título del curso y "##" empieza un módulo).
  - Los cursos se crean como BORRADORES: revísalos y publícalos desde el editor.
  - Volver a subir un curso con el mismo título no lo duplica.
  - Guarda cada curso con un nombre claro, por ejemplo: excel-basico-bodega.md
  - Estos comentarios se ignoran: puedes borrarlos.
-->

# Excel básico para el equipo de bodega
descripción: Registra el inventario en Excel sin errores y con fórmulas básicas.
competencias: Excel Básico
horas: 2

## Qué es una hoja de cálculo
Una hoja de cálculo organiza datos en **filas** y **columnas**. Cada cruce es una *celda*.

### Para qué la usamos en bodega
- Registrar entradas y salidas.
- Calcular el stock disponible.
- Detectar diferencias en los conteos.

| Celda | Contenido      |
|-------|----------------|
| A1    | Código         |
| B1    | Cantidad       |

## Video: Primeros pasos en Excel
https://www.youtube.com/watch?v=XXXXXXXXXXX

## Quiz: Repaso del módulo
1. ¿Qué fórmula suma un rango de celdas?
   - [ ] =PROMEDIO(A1:A5)
   - [x] =SUMA(A1:A5)
   - [ ] =CONTAR(A1:A5)
2. ¿Dónde se cruzan una fila y una columna?
   - [x] En una celda
   - [ ] En una hoja
   - [ ] En un libro

`;

export function downloadCourseImportTemplate() {
  const url = URL.createObjectURL(new Blob([COURSE_IMPORT_TEMPLATE], { type: "text/markdown;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "plantilla-curso-clarity.md" });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
