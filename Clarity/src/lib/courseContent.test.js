import { describe, expect, it } from "vitest";
import { lessonCount, sanitizeCourse } from "./courseContent";

describe("lessonCount", () => {
  it("usa lesson_count de las listas y cuenta el contenido cuando viene completo", () => {
    expect(lessonCount({ lesson_count: 7 })).toBe(7);
    expect(lessonCount({ content_blocks: [{}, {}, {}] })).toBe(3);
    expect(lessonCount({})).toBe(0);
  });
});

describe("sanitizeCourse", () => {
  it("una fila de lista (sin contenido) queda sin content_blocks, no con una lista vacía", () => {
    const row = sanitizeCourse({ id: "c1", lesson_count: 4 });
    expect("content_blocks" in row).toBe(false);
    expect(row.lesson_count).toBe(4);
  });

  it("limpia el HTML de los bloques de texto cuando el curso viene completo", () => {
    const course = sanitizeCourse({ id: "c1", content_blocks: [{ type: "rich_text", data: { text: '<p>Hola</p><script>alert(1)</script>' } }, { type: "video", data: {} }] });
    expect(course.content_blocks[0].data.text).not.toContain("script");
    expect(course.content_blocks[0].data.text).toContain("Hola");
    expect(course.content_blocks[1]).toEqual({ type: "video", data: {} });
  });
});
