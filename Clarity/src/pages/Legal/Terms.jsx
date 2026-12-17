import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { TERMS } from "./termsContent";

const META = {
  title: "Términos y condiciones | Clarity Learning",
  description: "Condiciones de uso de la plataforma Clarity Learning para empresas y sus colaboradores.",
  path: "/terminos",
};

const Terms = () => {
  usePageMeta(META);
  return (
    <>
      <LegalPage {...TERMS} />
      <SiteFooter />
    </>
  );
};

export default Terms;
