import React, { act, lazy } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import SuspendedOutlet from "./SuspendedOutlet";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

afterEach(async () => {
  await act(async () => root?.unmount());
});

// Página perezosa que se resuelve cuando la prueba lo decide.
function deferredPage(text) {
  let resolve;
  const loading = new Promise((done) => {
    resolve = done;
  });
  const Page = lazy(() => loading.then(() => ({ default: () => <p>{text}</p> })));
  return { Page, finish: () => act(async () => resolve()) };
}

async function mount(page) {
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={["/panel/uno"]}>
        <Routes>
          <Route
            path="/panel"
            element={
              <div>
                <nav>menú lateral</nav>
                <SuspendedOutlet />
              </div>
            }
          >
            <Route path="uno" element={page} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
  });
}

describe("SuspendedOutlet", () => {
  it("mientras la página carga muestra un indicador y conserva el menú del panel", async () => {
    const { Page, finish } = deferredPage("contenido de la página");
    await mount(<Page />);

    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(container.textContent).toContain("menú lateral");
    expect(container.textContent).not.toContain("contenido de la página");

    await finish();
    expect(container.textContent).toContain("contenido de la página");
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.textContent).toContain("menú lateral");
  });

  it("si la página ya está cargada la muestra sin indicador", async () => {
    const Page = () => <p>página lista</p>;
    await mount(<Page />);
    expect(container.textContent).toContain("página lista");
    expect(container.querySelector('[role="status"]')).toBeNull();
  });
});
