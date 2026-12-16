import React from "react";
import PageSection from "../PageSection/PageSection";
import SectionIntro from "../SectionIntro/SectionIntro";
import "./LegalPage.css";

const blockKey = (block, index) => `${index}-${Array.isArray(block) ? "list" : block.slice(0, 24)}`;

/** Un bloque de texto: un párrafo (string) o una lista (arreglo de strings). */
const Block = ({ block }) =>
  Array.isArray(block)
    ? <ul className="legal-page__list">{block.map((item) => <li key={item}>{item}</li>)}</ul>
    : <p className="legal-page__text">{block}</p>;

/**
 * LegalPage — documento largo con índice lateral (política de privacidad, términos y similares).
 * El texto vive en un archivo de contenido aparte; aquí solo se maqueta.
 *
 * @param {string} title
 * @param {string} [intro]
 * @param {string} [updatedAt]  - fecha legible de la última actualización
 * @param {{ title: string, body: (string|string[])[] }[]} sections - cada bloque del cuerpo es un párrafo o una lista
 */
const LegalPage = ({ title, intro, updatedAt, sections }) => (
  <PageSection aria-labelledby="legal-title">
    <SectionIntro as="h1" eyebrow="Documento legal" title={title} titleId="legal-title" description={intro} />
    {updatedAt && <p className="legal-page__updated">Última actualización: {updatedAt}</p>}

    <div className="legal-page">
      <nav className="legal-page__toc" aria-label="Contenido del documento">
        <p className="legal-page__toc-title">Contenido</p>
        <ul>
          {sections.map((section, index) => (
            <li key={section.title}><a href={`#seccion-${index + 1}`}>{section.title}</a></li>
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

export default LegalPage;
