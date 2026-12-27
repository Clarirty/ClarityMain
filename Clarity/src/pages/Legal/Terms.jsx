import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import { TERMS_META } from "../pageMeta";
import { TERMS } from "./termsContent";

const Terms = () => {
  usePageMeta(TERMS_META);
  return (
    <>
      <LegalPage {...TERMS} />
      <SiteFooter />
    </>
  );
};

export default Terms;
