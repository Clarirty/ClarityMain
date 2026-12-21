import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./safeReturnTo";

describe("safeReturnTo", () => {
  it.each(["/admin/dashboard", "/employee/cursos?tab=1", "/"])("deja pasar la ruta interna %s", (value) => {
    expect(safeReturnTo(value)).toBe(value);
  });

  it.each(["//sitio-malo.com", "https://sitio-malo.com", "/\\sitio-malo.com", "javascript:alert(1)", "sitio", "", null, undefined, 42, "/" + "a".repeat(250)])(
    "descarta %s",
    (value) => {
      expect(safeReturnTo(value)).toBeNull();
    }
  );
});
