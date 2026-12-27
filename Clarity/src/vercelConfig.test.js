import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { describe, expect, it } from "vitest";

const config = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8"));
const rewrites = config.rewrites;

// El navegador habla con un solo dominio: todo /api/... que no sea una función de Vercel se reenvía al backend de Express
// (servicio de Render), así la cookie de sesión y la URI de retorno de WorkOS viven en claritylearning.co.
describe("vercel.json", () => {
  it("reenvía /api/* al backend, con su ruta completa", () => {
    const api = rewrites.find((rule) => rule.source === "/api/:path*");
    expect(api).toBeTruthy();
    expect(api.destination).toBe("https://claritymain.onrender.com/api/:path*");
  });

  it("la regla del backend va antes que la de la aplicación y esta no captura /api", () => {
    const apiIndex = rewrites.findIndex((rule) => rule.source === "/api/:path*");
    const spaIndex = rewrites.findIndex((rule) => rule.destination === "/app.html");
    expect(apiIndex).toBeGreaterThanOrEqual(0);
    expect(apiIndex).toBeLessThan(spaIndex);
    expect(rewrites[spaIndex].source).toContain("(?!api/)");
  });

  it("las páginas legales reciben su HTML prerenderizado", () => {
    const destino = (source) => rewrites.find((rule) => rule.source === source)?.destination;
    expect(destino("/quienes-somos")).toBe("/quienes-somos.html");
    expect(destino("/privacidad")).toBe("/privacidad.html");
    expect(destino("/terminos")).toBe("/terminos.html");
  });

  it("el formulario de acceso sigue siendo una función de Vercel (las funciones tienen prioridad sobre las reglas)", () => {
    expect(Object.keys(config.functions)).toContain("api/access-requests.js");
  });

  it("ninguna regla manda /api a una dirección que no sea https", () => {
    for (const rule of rewrites.filter((item) => item.source.startsWith("/api"))) {
      expect(rule.destination).toMatch(/^https:\/\//);
    }
  });
});
