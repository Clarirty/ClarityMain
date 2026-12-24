import React from "react";
import { ArrowDown } from "lucide-react";
import { Button, Eyebrow, PageSection } from "@/components";
import "./Hero.css";

const Hero = () => (
  <PageSection aria-labelledby="hero-title">
    <div className="home-split">
      <div className="hero">
        <Eyebrow>Desarrollo de competencias con IA</Eyebrow>
        <h1 id="hero-title" className="hero__title">El aprendizaje de su empresa, medido por competencias.</h1>
        <p className="hero__lead">
          Clarity Learning define lo que cada cargo debe dominar, diagnostica a cada persona y construye la formación que cierra la diferencia.
        </p>
        <div className="hero__actions">
          <Button as="a" href="#acceso" size="lg" iconRight={<ArrowDown size={18} />}>Solicitar acceso</Button>
          <Button as="a" href="#metodo" size="lg" variant="outline">Ver cómo funciona</Button>
        </div>
        <p className="hero__note">Un especialista le contactará para conocer su operación.</p>
      </div>
      <img
        className="home-illustration"
        src="/assets/illustrations/org-chart-focus.svg"
        alt="Organigrama donde el visor de Clarity enfoca a una persona y detecta su brecha de competencia"
        width="520"
        height="470"
      />
    </div>
  </PageSection>
);

export default Hero;
