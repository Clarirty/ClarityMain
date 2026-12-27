import React from "react";
import { Button, FeatureCard, PageSection, SectionIntro, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { ABOUT_META } from "../pageMeta";
import { ABOUT_QUESTIONS } from "./content";
import "../Home/Home.css";
import "./About.css";

const About = () => {
  usePageMeta(ABOUT_META);
  return (
    <div className="home">
      <PageSection aria-labelledby="quienes-title">
        <SectionIntro
          as="h1"
          eyebrow="Quiénes somos"
          title="Una plataforma colombiana de capacitación por competencias"
          titleId="quienes-title"
          description="Clarity Learning, de CLARITY LEARNING S.A.S., ayuda a las empresas a saber qué debe dominar cada cargo, dónde está cada persona y qué formación le falta."
        />
        <div className="home-grid home-grid--wide">
          {ABOUT_QUESTIONS.map(({ q, a }) => <FeatureCard key={q} title={q}>{a}</FeatureCard>)}
        </div>
        <Button as="a" href="/#acceso" size="lg" className="about__cta">Solicitar acceso</Button>
      </PageSection>
      <SiteFooter />
    </div>
  );
};

export default About;
