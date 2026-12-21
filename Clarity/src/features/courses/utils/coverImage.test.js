import { afterEach, describe, expect, it, vi } from "vitest";
import { coverDataUrl, fitWithin } from "./coverImage";

describe("fitWithin", () => {
  it("reduce lo ancho conservando la proporción y nunca agranda", () => {
    expect(fitWithin(3840, 2160, 960)).toEqual({ width: 960, height: 540 });
    expect(fitWithin(800, 600, 960)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0 });
  });
});

describe("coverDataUrl", () => {
  afterEach(() => vi.unstubAllGlobals());
  const file = new File([new Uint8Array([1, 2, 3, 4])], "portada.png", { type: "image/png" });

  it("si el navegador no puede reducirla, devuelve la imagen original", async () => {
    // jsdom no decodifica imágenes: la carga falla y debe conservarse la portada tal cual.
    class BrokenImage { set src(_) { setTimeout(() => this.onerror?.(), 0); } }
    vi.stubGlobal("Image", BrokenImage);
    expect(await coverDataUrl(file)).toMatch(/^data:image\/png;base64,/);
  });

  it("usa la versión reducida solo cuando pesa menos que la original", async () => {
    class BigImage { naturalWidth = 3840; naturalHeight = 2160; set src(_) { setTimeout(() => this.onload?.(), 0); } }
    vi.stubGlobal("Image", BigImage);
    const small = "data:image/jpeg;base64,AA";
    const context = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: "" };
    vi.spyOn(document, "createElement").mockImplementation((tag) => (tag === "canvas" ? { getContext: () => context, toDataURL: () => small } : document.constructor.prototype.createElement.call(document, tag)));
    expect(await coverDataUrl(file)).toBe(small);
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 960, 540);
  });

  it("si la reducida pesa más (imagen ya pequeña), conserva la original", async () => {
    class SmallImage { naturalWidth = 100; naturalHeight = 100; set src(_) { setTimeout(() => this.onload?.(), 0); } }
    vi.stubGlobal("Image", SmallImage);
    const huge = `data:image/jpeg;base64,${"A".repeat(500)}`;
    vi.spyOn(document, "createElement").mockImplementation((tag) => (tag === "canvas" ? { getContext: () => ({ fillRect() {}, drawImage() {} }), toDataURL: () => huge } : document.constructor.prototype.createElement.call(document, tag)));
    expect(await coverDataUrl(file)).toMatch(/^data:image\/png;base64,/);
  });
});
