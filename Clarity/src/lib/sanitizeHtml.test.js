import { describe, expect, it } from "vitest";
import { sanitizeRichHtml } from "./sanitizeHtml";

const render = (html, options) => {
  const host = document.createElement("div");
  host.innerHTML = sanitizeRichHtml(html, options);
  return host;
};

describe("sanitizeRichHtml: contenido malicioso", () => {
  it.each([
    ["script", '<p>Hola</p><script>alert(1)</script>'],
    ["controlador onerror en imagen", '<img src="x" onerror="alert(1)">'],
    ["controlador onclick", '<p onclick="alert(1)">Texto</p>'],
    ["enlace javascript:", '<a href="javascript:alert(1)">clic</a>'],
    ["iframe", '<iframe src="https://evil.test"></iframe>'],
    ["svg con onload", '<svg onload="alert(1)"><circle/></svg>'],
    ["formulario", '<form action="https://evil.test"><input name="clave"></form>'],
    ["etiqueta style", "<style>body{display:none}</style><p>x</p>"],
    ["object y embed", '<object data="x"></object><embed src="x">'],
  ])("elimina %s", (_label, payload) => {
    const host = render(payload);
    expect(host.querySelector("script, iframe, svg, form, input, style, object, embed")).toBeNull();
    expect(host.innerHTML).not.toMatch(/onerror|onclick|onload|javascript:/i);
  });

  it("neutraliza un enlace con esquema peligroso pero conserva el texto", () => {
    const host = render('<a href="javascript:alert(1)">clic</a>');
    expect(host.textContent).toBe("clic");
    expect(host.querySelector("a")?.getAttribute("href") ?? "").not.toMatch(/javascript/i);
  });

  it("quita propiedades de estilo que permiten tapar la pantalla o cargar recursos", () => {
    const host = render('<p style="position:fixed;top:0;left:0;width:100vw;height:100vh;background:url(https://evil.test/p.png)">x</p>');
    const style = host.querySelector("p").getAttribute("style") ?? "";
    expect(style).not.toMatch(/position|url\(|background/i);
  });

  it.each([
    ["escape CSS en url()", '<p style="width: u\\72l(https://evil.test/p.png)">x</p>'],
    ["comentario que oculta url()", '<p style="width: ur/**/l(https://evil.test/p.png)">x</p>'],
    ["propiedad en mayúsculas", '<p style="POSITION: fixed">x</p>'],
  ])("no deja pasar %s dentro de style", (_label, payload) => {
    const style = render(payload).querySelector("p").getAttribute("style") ?? "";
    expect(style).not.toMatch(/url|position|\\/i);
  });

  it("devuelve cadena vacía para valores vacíos o que no son texto", () => {
    expect(sanitizeRichHtml("")).toBe("");
    expect(sanitizeRichHtml(null)).toBe("");
    expect(sanitizeRichHtml(undefined)).toBe("");
  });
});

describe("sanitizeRichHtml: conserva el formato del editor", () => {
  it("mantiene la caja de idea clave con sus clases y marcador", () => {
    const host = render(
      '<div class="callout-idea-clave"><div class="callout-idea-clave__tag">IDEA CLAVE</div><p class="callout-idea-clave__text" data-placeholder="Escribe aquí">Importante</p></div>'
    );
    expect(host.querySelector(".callout-idea-clave .callout-idea-clave__tag")?.textContent).toBe("IDEA CLAVE");
    expect(host.querySelector(".callout-idea-clave__text")?.getAttribute("data-placeholder")).toBe("Escribe aquí");
  });

  it("mantiene figuras con imagen en base64, alineación, ancho y pie de foto", () => {
    const host = render(
      '<figure class="editor-image-figure align-center"><img src="data:image/png;base64,iVBORw0KGgo=" alt="Imagen" class="editor-img-item" style="width: 320px;"><figcaption class="editor-img-caption">Pie</figcaption></figure>'
    );
    const image = host.querySelector("figure.align-center img.editor-img-item");
    expect(image?.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    expect(image?.getAttribute("style")).toMatch(/width:\s*320px/);
    expect(host.querySelector("figcaption")?.textContent).toBe("Pie");
  });

  it("mantiene imágenes con URL https", () => {
    expect(render('<img src="https://cdn.test/foto.png" alt="x">').querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn.test/foto.png"
    );
  });

  it("mantiene texto enriquecido: títulos, listas, citas, código, alineación y enlaces", () => {
    const host = render(
      '<h2>Título</h2><p style="text-align: center;"><strong>Negrita</strong> <em>cursiva</em> <u>subrayado</u></p>' +
        "<ul><li>Uno</li><li>Dos</li></ul><ol><li>Primero</li></ol><blockquote>Cita</blockquote>" +
        '<pre class="editor-code-block"><code>let a = 1;</code></pre><a href="https://example.com">enlace</a>'
    );
    expect(host.querySelector("h2")?.textContent).toBe("Título");
    expect(host.querySelector("p")?.getAttribute("style")).toMatch(/text-align:\s*center/);
    expect(host.querySelectorAll("strong, em, u")).toHaveLength(3);
    expect(host.querySelectorAll("ul li")).toHaveLength(2);
    expect(host.querySelector("ol li")?.textContent).toBe("Primero");
    expect(host.querySelector("blockquote")?.textContent).toBe("Cita");
    expect(host.querySelector("pre.editor-code-block code")?.textContent).toBe("let a = 1;");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("https://example.com");
  });

  it("abre los enlaces externos en pestaña nueva sin dar acceso a la ventana de origen", () => {
    const anchor = render('<a href="https://example.com" target="_blank">enlace</a>').querySelector("a");
    expect(anchor.getAttribute("target")).toBe("_blank");
    expect(anchor.getAttribute("rel")).toMatch(/noopener/);
    expect(anchor.getAttribute("rel")).toMatch(/noreferrer/);
  });
});

describe("sanitizeRichHtml: modo de lectura y de edición", () => {
  const html = '<div class="callout-idea-clave" contenteditable="true"><p contenteditable="false">x</p></div>';

  it("en lectura elimina contenteditable", () => {
    expect(render(html).innerHTML).not.toMatch(/contenteditable/i);
  });

  it("en edición conserva contenteditable, que el editor necesita", () => {
    expect(render(html, { editable: true }).innerHTML).toMatch(/contenteditable="true"/);
  });

  it("en edición también elimina el contenido malicioso", () => {
    const host = render('<p>ok</p><img src="x" onerror="alert(1)">', { editable: true });
    expect(host.innerHTML).not.toMatch(/onerror/i);
  });
});
