import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import PageSection from "../PageSection/PageSection";
import SectionIntro from "../SectionIntro/SectionIntro";
import "./LegalPage.css";

const blockKey = (block, index) => `${index}-${typeof block === "string" ? block.slice(0, 24) : "bloque"}`;

const List = ({ items }) => <ul className="legal-page__list">{items.map((item) => <li key={item}>{item}</li>)}</ul>;

/** Tabla del documento. En pantallas angostas cada fila se lee como una ficha (ver LegalPage.css). */
const Table = ({ head, rows }) => (
  <table className="legal-page__table">
    <thead>
      <tr>{head.map((title) => <th key={title} scope="col">{title}</th>)}</tr>
    </thead>
    <tbody>
      {rows.map(([first, ...rest]) => (
        <tr key={first}>
          <th scope="row">{first}</th>
          {rest.map((cell, index) => (
            <td key={head[index + 1]} data-label={head[index + 1]}>
              {Array.isArray(cell) ? <List items={cell} /> : cell}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

/** Un bloque: párrafo (string), lista (arreglo), subtítulo, lista ordenada o tabla. */
const Block = ({ block }) => {
  if (typeof block === "string") return <p className="legal-page__text">{block}</p>;
  if (Array.isArray(block)) return <List items={block} />;
  if (block.subtitle) return <h3 className="legal-page__subheading">{block.subtitle}</h3>;
  if (block.table) return <Table {...block.table} />;
  return (
    <ol className="legal-page__list" type={block.type}>
      {block.ordered.map((item) => <li key={item}>{item}</li>)}
    </ol>
  );
};

/**
 * LegalPage — documento largo con índice (política de datos, términos y similares).
 * El texto vive en un archivo de contenido aparte; aquí solo se maqueta.
 *
 * @param {string} [eyebrow="Documento legal"] - rótulo sobre el título
 * @param {string} title
 * @param {string} [intro]
 * @param {string} [updatedAt]  - fecha legible de la última actualización
 * @param {{ title: string, body: Array }[]} sections - bloques: texto, arreglo (lista), { subtitle }, { ordered, type } o { table: { head, rows } }
 */
const LegalPage = ({ eyebrow = "Documento legal", title, intro, updatedAt, sections }) => {
  // En pantallas angostas el índice empieza cerrado para no tapar el documento.
  const [tocOpen, setTocOpen] = useState(false);

  return (
    <PageSection aria-labelledby="legal-title">
      <SectionIntro as="h1" eyebrow={eyebrow} title={title} titleId="legal-title" description={intro} />
      {updatedAt && <p className="legal-page__updated">Última actualización: {updatedAt}</p>}

      <div className="legal-page">
        <nav className={`legal-page__toc${tocOpen ? " legal-page__toc--open" : ""}`} aria-label="Contenido del documento">
          <p className="legal-page__toc-title">Contenido</p>
          <button type="button" className="legal-page__toc-toggle" aria-expanded={tocOpen} onClick={() => setTocOpen((open) => !open)}>
            Contenido
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <ul>
            {sections.map((section, index) => (
              <li key={section.title}><a href={`#seccion-${index + 1}`} onClick={() => setTocOpen(false)}>{section.title}</a></li>
            ))}
          </ul>
        </nav>

        <div className="legal-page__body">
          {sections.map((section, index) => (
            <section key={section.title} id={`seccion-${index + 1}`} className="legal-page__section">
              <h2 className="legal-page__heading">{section.title}</h2>
              {section.body.map((block, position) => <Block key={blockKey(block, position)} block={block} />)}
            </section>
          ))}
        </div>
      </div>
    </PageSection>
  );
};

export default LegalPage;
