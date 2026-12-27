import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PRIVACY_META } from "../pageMeta";
import { PRIVACY } from "./privacyContent";

const Privacy = () => {
  usePageMeta(PRIVACY_META);
  return (
    <>
      <LegalPage {...PRIVACY} />
      <SiteFooter />
    </>
  );
};

export default Privacy;
