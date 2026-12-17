import React from "react";
import { SiteFooter } from "@/components";
import { usePageMeta } from "@/hooks/usePageMeta";
import Hero from "./sections/Hero/Hero";
import Method from "./sections/Method/Method";
import Diagnosis from "./sections/Diagnosis/Diagnosis";
import Roles from "./sections/Roles/Roles";
import Principles from "./sections/Principles/Principles";
import Access from "./sections/Access/Access";
import Faq from "./sections/Faq/Faq";
import "./Home.css";

const META = {
  title: "Clarity Learning | Aprendizaje empresarial por competencias",
  description: "Clarity Learning mide las competencias de cada cargo con exámenes hechos para su empresa y genera cursos para cerrar las brechas. Solicite acceso.",
  path: "/",
};

const Home = () => {
  usePageMeta(META);
  return (
    <div className="home">
      <Hero />
      <Method />
      <Diagnosis />
      <Roles />
      <Principles />
      <Access />
      <Faq />
      <SiteFooter />
    </div>
  );
};

export default Home;
