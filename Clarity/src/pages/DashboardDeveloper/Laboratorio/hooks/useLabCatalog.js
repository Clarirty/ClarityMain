import { useEffect, useMemo, useState } from "react";
import * as api from "../services/laboratoryApi";

/**
 * Datos del Laboratorio: personas, taxonomía, empresas y fichas de examen ya creadas, con la
 * búsqueda por texto y empresa del listado y la persona elegida para un examen nuevo.
 */
export function useLabCatalog() {
  const [usersList, setUsersList] = useState([]);
  const [companiesList, setCompaniesList] = useState([]);
  const [taxonomyList, setTaxonomyList] = useState([]);
  const [existingExams, setExistingExams] = useState([]);
  const [isLoadingExams, setIsLoadingExams] = useState(true);
  const [examsError, setExamsError] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [listSearchQuery, setListSearchQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");

  const fetchExistingExams = async () => {
    setIsLoadingExams(true);
    try {
      const data = await api.listExams();
      setExistingExams(data || []);
      setExamsError("");
      return data || [];
    } catch (err) {
      setExamsError(err.message || "No pudimos cargar los exámenes creados.");
      return [];
    } finally {
      setIsLoadingExams(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([api.listUsers(), api.listTaxonomy(), api.listCompanies(), api.listExams()]).then(([users, taxonomy, companies, exams]) => {
      if (cancelled) return;
      if (users.status === "fulfilled") {
        setUsersList((users.value || []).filter(user => !String(user.role?.name || user.role || "").toLowerCase().includes("dev")));
      }
      if (taxonomy.status === "fulfilled") setTaxonomyList(taxonomy.value || []);
      if (companies.status === "fulfilled") setCompaniesList(companies.value || []);
      if (exams.status === "fulfilled") setExistingExams(exams.value || []);
      else setExamsError(exams.reason?.message || "No pudimos cargar los exámenes creados.");
      setIsLoadingExams(false);
    });
    return () => { cancelled = true; };
  }, []);

  const availableUsers = useMemo(() => {
    const withExam = new Set(existingExams.map(exam => exam.user?.id).filter(Boolean));
    return usersList.filter(user => !withExam.has(user.id));
  }, [usersList, existingExams]);

  const filteredExams = useMemo(() => existingExams.filter(exam => {
    const query = listSearchQuery.trim().toLowerCase();
    const matchSearch = !query ||
      (exam.jobTitle || "").toLowerCase().includes(query) ||
      (exam.user?.full_name || "").toLowerCase().includes(query) ||
      (exam.user?.email || "").toLowerCase().includes(query);
    const company = companyFilter.trim().toLowerCase();
    const matchCompany = !company || (exam.user?.companies?.name || "").toLowerCase().includes(company);
    return matchSearch && matchCompany;
  }), [existingExams, listSearchQuery, companyFilter]);

  const personFor = userId => {
    const user = usersList.find(item => item.id === userId);
    const ficha = existingExams.find(exam => exam.user?.id === userId);
    return {
      id: userId,
      full_name: user?.full_name || ficha?.user?.full_name || "Persona",
      email: user?.email || ficha?.user?.email || "",
      company: user?.companies?.name || user?.company?.name || ficha?.user?.companies?.name || null,
    };
  };

  const skillObjects = skillIds => skillIds.map(id => taxonomyList.find(item => item.id === id)).filter(Boolean);

  return {
    usersList, companiesList, taxonomyList, existingExams, isLoadingExams, examsError, fetchExistingExams,
    availableUsers, filteredExams, personFor, skillObjects,
    selectedUserId, setSelectedUserId,
    listSearchQuery, setListSearchQuery, companyFilter, setCompanyFilter,
  };
}
