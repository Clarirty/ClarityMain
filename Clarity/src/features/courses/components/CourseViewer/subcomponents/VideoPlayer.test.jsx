import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import VideoPlayer from "./VideoPlayer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const render = (url, onProgressUpdate) => act(async () => root.render(<VideoPlayer videoData={{ url }} onProgressUpdate={onProgressUpdate} />));

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

describe("VideoPlayer", () => {
  it("un video que no se puede seguir (p. ej. Vimeo) NO se da por visto al abrirlo", async () => {
    const progress = vi.fn();
    await render("https://vimeo.com/123456", progress);
    expect(progress).not.toHaveBeenCalled();
    expect(container.querySelector("a").getAttribute("href")).toBe("https://vimeo.com/123456");
  });

  it("solo cuenta como visto cuando la persona lo confirma", async () => {
    const progress = vi.fn();
    await render("https://vimeo.com/123456", progress);
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Ya lo vi")).click());
    expect(progress).toHaveBeenCalledWith(100, true);
  });

  it("un archivo mp4, aun con parámetros en la URL, usa el reproductor normal", async () => {
    await render("https://cdn.x.co/clase.mp4?token=abc", vi.fn());
    expect(container.querySelector("video")).not.toBeNull();
    expect(container.querySelector("a")).toBeNull();
  });

  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?feature=share&v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
  ])("reconoce el enlace de YouTube %s", async (url) => {
    await render(url, vi.fn());
    expect(container.querySelector(".custom-yt-container")).not.toBeNull();
  });
});
