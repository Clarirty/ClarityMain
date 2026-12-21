import { describe, expect, it } from "vitest";
import { canRunTeamActions } from "./clarityRole";

describe("canRunTeamActions", () => {
  it("oculta las acciones destructivas solo al miembro interno", () => {
    expect(canRunTeamActions({ clarityRole: "member" })).toBe(false);
    expect(canRunTeamActions({ clarityRole: "admin" })).toBe(true);
  });
  it("si el rol no llega, decide el servidor (no se oculta nada)", () => {
    expect(canRunTeamActions({ clarityRole: null })).toBe(true);
    expect(canRunTeamActions(null)).toBe(true);
  });
});
