import React from "react";
import { useBanks } from "../hooks/useBanks";
import BanksTab from "./BanksTab";

/** Conecta la pestaña "Por cargo" con sus datos. Se monta solo al abrirla, así no consulta nada hasta entonces. */
const BanksSection = ({ companies, taxonomy }) => <BanksTab banks={useBanks(companies)} companies={companies} taxonomy={taxonomy} />;

export default BanksSection;
