import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { usePageMeta } from "./usePageMeta";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const Page = (props) => {
  usePageMeta(props);
  return null;
};

let root;
const show = (props) => {
  root ??= createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<Page {...props} />));
};

const meta = (selector) => document.head.querySelectorAll(selector);

describe("usePageMeta", () => {
  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
    document.head.innerHTML = "";
  });

  it("actualiza el título, la descripción y la dirección canónica", () => {
    show({ title: "Privacidad | Clarity", description: "Cómo tratamos sus datos.", path: "/privacidad" });

    expect(document.title).toBe("Privacidad | Clarity");
    expect(meta('meta[name="description"]')[0].content).toBe("Cómo tratamos sus datos.");
    expect(meta('link[rel="canonical"]')[0].href).toBe("https://www.claritylearning.co/privacidad");
    expect(meta('meta[property="og:url"]')[0].content).toBe("https://www.claritylearning.co/privacidad");
  });

  it("no duplica las etiquetas al cambiar de página", () => {
    show({ title: "Uno", description: "a", path: "/" });
    show({ title: "Dos", description: "b", path: "/terminos" });

    expect(meta('meta[name="description"]')).toHaveLength(1);
    expect(meta('link[rel="canonical"]')).toHaveLength(1);
    expect(document.title).toBe("Dos");
  });
});
