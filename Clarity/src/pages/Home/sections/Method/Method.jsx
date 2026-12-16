import React from "react";
import { FeatureCard, PageSection, SectionIntro } from "@/components";
import { METHOD_STEPS } from "../../content";

const Method = () => (
  <PageSection id="metodo" tone="muted" bordered aria-labelledby="metodo-title">
    <SectionIntro
      eyebrow="Método"
      title="Un proceso continuo, de la definición del cargo al resultado"
      titleId="metodo-title"
      aside="Cada etapa alimenta la siguiente. La IA hace el trabajo pesado; su equipo revisa y aprueba."
    />
    <ol className="home-grid home-grid--steps">
      {METHOD_STEPS.map(({ icon: Icon, title, text }, index) => (
        <li key={title}>
          <FeatureCard icon={<Icon size={22} />} meta={`Paso ${index + 1}`} title={title}>{text}</FeatureCard>
        </li>
      ))}
    </ol>
  </PageSection>
);

export default Method;
