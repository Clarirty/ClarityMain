import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { ABOUT_META } from "../pageMeta";
import { ABOUT } from "./content";

const About = () => {
  usePageMeta(ABOUT_META);
  return (
    <>
      <LegalPage {...ABOUT} />
      <SiteFooter />
    </>
  );
};

export default About;
