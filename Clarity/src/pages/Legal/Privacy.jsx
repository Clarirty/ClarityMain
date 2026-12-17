import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PRIVACY } from "./privacyContent";

const META = {
  title: "Política de tratamiento de datos personales | Clarity Learning",
  description: "Cómo Clarity Learning recoge, usa y protege los datos personales de quienes solicitan acceso a la plataforma.",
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
