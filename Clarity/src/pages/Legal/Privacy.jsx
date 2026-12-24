import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PRIVACY } from "./privacyContent";

const META = {
  title: "Política de Tratamiento de Datos Personales | Clarity Learning",
  description: "Política de Tratamiento de Datos Personales de CLARITY LEARNING S.A.S.",
  path: "/privacidad",
};

const Privacy = () => {
  usePageMeta(META);
  return (
    <>
      <LegalPage {...PRIVACY} />
      <SiteFooter />
    </>
  );
};

export default Privacy;
