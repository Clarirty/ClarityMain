import React from "react";
import { CheckList, PageSection, SectionIntro, Viewfinder } from "@/components";
import { AccessRequestForm } from "@/features/leads";
import { FOUNDER_PERKS, NEXT_STEPS } from "../../content";
import "./Access.css";

const Access = () => (
  <PageSection id="acceso" tone="muted" bordered aria-labelledby="acceso-title">
    <div className="home-split home-split--top">
      <div>
        <SectionIntro
          eyebrow="Empresas fundadoras"
          title="Sea de las primeras empresas en usar Clarity Learning"
          titleId="acceso-title"
          description="Estamos sumando un grupo reducido de empresas que implementarán la plataforma con nosotros."
        />
        <CheckList items={FOUNDER_PERKS} className="access__perks" />
        <p className="access__next-title">Qué pasa después</p>
        <ol className="access__next">
          {NEXT_STEPS.map((text, index) => (
            <li key={text}><span className="access__next-number">{index + 1}</span>{text}</li>
          ))}
        </ol>
      </div>
      <Viewfinder>
        <AccessRequestForm />
      </Viewfinder>
    </div>
  </PageSection>
);

export default Access;
