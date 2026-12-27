// Se ejecuta después de `vite build`: escribe el HTML con texto de las páginas públicas en dist/.
// dist/app.html queda vacío y es el que reciben las demás rutas (ver vercel.json).
import { readFile, rm, writeFile } from "node:fs/promises";
import { build, loadEnv } from "vite";

const SITE_URL = "https://www.claritylearning.co";
const SSR_DIR = "dist-ssr";

await build({ logLevel: "warn", build: { ssr: "src/entry-prerender.jsx", outDir: SSR_DIR } });
const { PAGES, render } = await import(new URL(`../${SSR_DIR}/entry-prerender.js`, import.meta.url));

const template = await readFile("dist/index.html", "utf8");
const manifest = JSON.parse(await readFile("dist/.vite/manifest.json", "utf8"));

// El CSS de la aplicación llega con un import() dinámico; hay que enlazarlo ya para que la página no se vea sin estilos.
const landingOnly = loadEnv("production", process.cwd(), "VITE_").VITE_LANDING_ONLY === "true";
const stylesheets = new Set();
const visited = new Set();
function collectCss(key) {
  if (visited.has(key)) return;
  visited.add(key);
  const chunk = manifest[key];
  if (!chunk) throw new Error(`prerender: falta ${key} en el manifiesto`);
  chunk.css?.forEach((file) => stylesheets.add(file));
  chunk.imports?.forEach(collectCss);
}
collectCss(landingOnly ? "src/LandingApp.jsx" : "src/App.jsx");

const links = [...stylesheets]
  .filter((file) => !template.includes(`/${file}`))
  .map((file) => `<link rel="stylesheet" crossorigin href="/${file}">`)
  .join("\n  ");

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

/** Cambia lo que hay entre los dos grupos de `pattern`; falla si la etiqueta ya no está en index.html. */
function replace(html, pattern, value) {
  if (!pattern.test(html)) throw new Error(`prerender: no se encontró ${pattern}`);
  return html.replace(pattern, (_, before, after) => `${before}${value}${after}`);
}

for (const page of PAGES) {
  const url = `${SITE_URL}${page.path}`;
  let html = template;
  html = replace(html, /(<title>)[^<]*(<\/title>)/, escape(page.title));
  for (const name of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    html = replace(html, new RegExp(`(<meta ${name} content=")[^"]*(")`), escape(page.description));
  }
  for (const name of ['property="og:title"', 'name="twitter:title"']) {
    html = replace(html, new RegExp(`(<meta ${name} content=")[^"]*(")`), escape(page.title));
  }
  html = replace(html, /(<meta property="og:url" content=")[^"]*(")/, url);
  html = replace(html, /(<link rel="canonical" href=")[^"]*(")/, url);
  html = replace(html, /()(<\/head>)/, `  ${links}\n`);
  html = replace(html, /(<body)(>)/, ' class="theme-light"');
  html = replace(html, /(<div id="root">)(<\/div>)/, render(page));
  await writeFile(`dist/${page.file}`, html);
  console.log(`prerender: dist/${page.file} (${html.length} caracteres)`);
}

await writeFile("dist/app.html", template);
await rm(SSR_DIR, { recursive: true, force: true });
await rm("dist/.vite", { recursive: true, force: true });
