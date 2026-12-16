import React from "react";
import { FeatureCard, PageSection, SectionIntro } from "@/components";
import { DIAGNOSIS_OUTCOMES } from "../../content";

const Diagnosis = () => (
  <PageSection id="diagnostico" aria-labelledby="diagnostico-title">
    <div className="home-split home-split--reverse">
      <img
        className="home-illustration"
        src="/assets/illustrations/skill-gap-chart.svg"
        alt="Gráfico de ejemplo: nivel esperado frente a nivel actual en tres competencias, con una brecha de dos niveles en negociación"
        width="520"
        height="340"
        loading="lazy"
      />
      <div>
        <SectionIntro
          eyebrow="Diagnóstico"
          title="La formación empieza donde está la brecha"
          titleId="diagnostico-title"
          description="El examen diagnóstico compara el nivel de cada persona con el que exige su cargo. Así la empresa invierte solo en lo que falta, y cada colaborador sabe exactamente qué debe mejorar."
        />
        <div className="home-grid home-grid--compact">
          {DIAGNOSIS_OUTCOMES.map(({ label, text }) => (
            <FeatureCard key={label} tone="accent" meta={label} title={text} as="p" />
          ))}
        </div>
      </div>
    </div>
  </PageSection>
);

export default Diagnosis;
