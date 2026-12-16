import React from "react";
import { LegalPage, SiteFooter } from "@/components";
import { PRIVACY } from "./privacyContent";

const Privacy = () => (
  <>
    <LegalPage {...PRIVACY} />
    <SiteFooter />
  </>
);

export default Privacy;
