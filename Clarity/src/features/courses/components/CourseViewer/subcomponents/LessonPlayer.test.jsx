import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import LessonPlayer from "./LessonPlayer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// El reproductor real habla con YouTube y el elemento <video>: aquí solo importa cómo le avisa a la lección.
vi.mock("./VideoPlayer", () => ({
  default: ({ onProgressUpdate }) => (
    <div>
      <button type="button" onClick={() => onProgressUpdate(95, true)}>
        llegar al 90
      </button>
      <button type="button" onClick={() => onProgressUpdate(10, false)}>
        volver al 10
      </button>
    </div>
  ),
}));

let root;
let container;

const videoBlock = (id) => ({ id, type: "video", data: { url: `https://cdn.test/${id}.mp4` } });
const textBlock = { id: "t1", type: "rich_text", data: { text: "<p>Material de apoyo</p>" } };

async function render(props) {
  await act(async () => {
    root.render(<LessonPlayer totalBlocks={3} onNext={() => {}} onPrev={() => {}} {...props} />);
  });
}

const nextButton = () => [...container.querySelectorAll("button")].find((button) => button.textContent.includes("Siguiente"));
const press = (label) =>
  act(async () => {
    [...container.querySelectorAll("button")].find((button) => button.textContent.includes(label)).click();
  });

const setup = () => {
  container = document.createElement("div");
  root = createRoot(container);
};

afterEach(async () => {
  await act(async () => root?.unmount());
});

describe("LessonPlayer: avanzar después de un video", () => {
  it("el botón Siguiente de un video está bloqueado hasta llegar al 90 %", async () => {
    setup();
    await render({ activeBlock: videoBlock("v1"), activeIndex: 0 });
    expect(nextButton().disabled).toBe(true);

    await press("llegar al 90");
    expect(nextButton().disabled).toBe(false);
  });

  it("una vez alcanzado el 90 % ya no se vuelve a bloquear aunque el reproductor informe menos", async () => {
    setup();
    await render({ activeBlock: videoBlock("v1"), activeIndex: 0 });
    await press("llegar al 90");
    await press("volver al 10");
    expect(nextButton().disabled).toBe(false);
  });

  it("al pasar a otro video vuelve a exigir el 90 %, aunque el anterior estuviera completo", async () => {
    setup();
    await render({ activeBlock: videoBlock("v1"), activeIndex: 0 });
    await press("llegar al 90");
    expect(nextButton().disabled).toBe(false);

    await render({ activeBlock: videoBlock("v2"), activeIndex: 1 });
    expect(nextButton().disabled).toBe(true);
  });

  it("al volver a un video ya completado no se pide otra vez el 90 % (el avance se recuerda)", async () => {
    setup();
    await render({ activeBlock: videoBlock("v1"), activeIndex: 0 });
    await press("llegar al 90");
    await render({ activeBlock: textBlock, activeIndex: 1 });
    await render({ activeBlock: videoBlock("v1"), activeIndex: 0 });
    expect(nextButton().disabled).toBe(false);
  });

  it("al retomar en otra sesión un video ya completado permite continuar", async () => {
    setup();
    await render({ activeBlock: videoBlock("v1"), activeIndex: 0, isActiveBlockCompleted: true });
    expect(nextButton().disabled).toBe(false);
  });

  it("una lección de texto no bloquea el avance", async () => {
    setup();
    await render({ activeBlock: textBlock, activeIndex: 0 });
    expect(nextButton().disabled).toBe(false);
  });

  it('permite ver y recorrer las imágenes de una lección', async () => {
    setup();
    await render({ activeBlock: { ...textBlock, data: { text: '<p>Material</p><img src="https://example.test/uno.png" alt="Primera"><img src="https://example.test/dos.png" alt="Segunda">' } }, activeIndex: 0 });
    expect(container.textContent).toContain('Ver imágenes (2)');
    await press('Ver imágenes');
    expect(container.querySelector('.lesson-image-gallery__viewer img').getAttribute('src')).toContain('uno.png');
    await act(async () => container.querySelector('button[aria-label="Imagen siguiente"]').click());
    expect(container.querySelector('.lesson-image-gallery__viewer img').getAttribute('src')).toContain('dos.png');
    await act(async () => container.querySelector('button[aria-label="Imagen anterior"]').click());
    expect(container.querySelector('.lesson-image-gallery__viewer img').getAttribute('src')).toContain('uno.png');
  });

  it("la última lección ofrece completar el curso en vez de avanzar", async () => {
    setup();
    await render({ activeBlock: textBlock, activeIndex: 2, totalBlocks: 3 });
    const labels = [...container.querySelectorAll("button")].map((button) => button.textContent.trim());
    expect(labels.some((label) => label.includes("Completar curso"))).toBe(true);
    expect(nextButton()).toBeUndefined();
  });

  it("sin lección activa muestra el aviso de que no hay contenido", async () => {
    setup();
    await render({ activeBlock: null, activeIndex: 0 });
    expect(container.textContent).toContain("No hay contenido disponible");
  });
});
