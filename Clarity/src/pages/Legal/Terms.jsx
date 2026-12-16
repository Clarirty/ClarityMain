import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { TERMS } from "./termsContent";

const Terms = () => (
  <>
    <LegalPage {...TERMS} />
    <SiteFooter />
  </>
);

export default Terms;
