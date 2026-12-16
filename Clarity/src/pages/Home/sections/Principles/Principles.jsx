import React from "react";
import { PageSection, SectionIntro } from "@/components";
import { PRINCIPLES } from "../../content";
import "./Principles.css";

const Principles = () => (
  <PageSection id="principios" aria-labelledby="principios-title">
    <SectionIntro eyebrow="Principios" title="Cómo trabajamos con su información y su gente" titleId="principios-title" />
    <ul className="home-grid principles">
      {PRINCIPLES.map(({ icon: Icon, title, text }) => (
        <li key={title} className="principles__item">
          <Icon className="principles__icon" size={28} aria-hidden="true" />
          <h3 className="principles__title">{title}</h3>
          <p className="principles__text">{text}</p>
        </li>
      ))}
    </ul>
  </PageSection>
);

export default Principles;
