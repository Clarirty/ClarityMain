import React from "react";
import { FeatureCard, PageSection, SectionIntro } from "@/components";
import { ROLES } from "../../content";

const Roles = () => (
  <PageSection tone="inverse" aria-labelledby="roles-title">
    <SectionIntro eyebrow="Roles" title="Una sola plataforma, tres perspectivas" titleId="roles-title" />
    <div className="home-grid home-grid--three">
      {ROLES.map(({ icon: Icon, title, text }) => (
        <FeatureCard key={title} tone="inverse" icon={<Icon size={22} />} title={title}>{text}</FeatureCard>
      ))}
    </div>
  </PageSection>
);

export default Roles;
