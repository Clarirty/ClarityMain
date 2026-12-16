import React from "react";
import { FeatureCard, PageSection, SectionIntro } from "@/components";
import { FAQS } from "../../content";

const Faq = () => (
  <PageSection aria-labelledby="faq-title">
    <SectionIntro
      eyebrow="Preguntas frecuentes"
      title="Lo que suelen preguntarnos"
      titleId="faq-title"
      aside={<>¿Tiene otra duda? <a href="#acceso">Solicite acceso</a> y la resolvemos en la conversación.</>}
    />
    <div className="home-grid home-grid--wide">
      {FAQS.map(({ q, a }) => <FeatureCard key={q} title={q}>{a}</FeatureCard>)}
    </div>
  </PageSection>
);

export default Faq;
