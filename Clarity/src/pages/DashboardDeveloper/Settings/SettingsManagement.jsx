import React, { useState, useEffect, useMemo, useRef } from "react";
import { SectionHeader } from "@/components/layout";
import { useConfirm, useToast, Spinner } from "@/components/feedback";
import { FilterBar } from "@/components/form";
import { Button, Tabs } from "@/components/ui";
import { Plus, Layers, Upload, Mail } from "lucide-react";
import { useInFlight } from "@/hooks/useInFlight";

import { parseTaxonomyFile } from "./utils/parseTaxonomyFile";
import TaxonomyTable from "./components/TaxonomyTable/TaxonomyTable";
import SkillFormModal from "./components/SkillFormModal/SkillFormModal";
import TaxonomyReplaceDialog from "./components/TaxonomyReplaceDialog/TaxonomyReplaceDialog";
import EmailTemplatesManager from "./components/EmailTemplates/EmailTemplatesManager";
import {
  getTaxonomyItems,
  saveTaxonomyItem,
  deleteTaxonomyItem,
  bulkDeleteTaxonomyItems,
  previewTaxonomyReplacement,
  applyTaxonomyReplacement,
} from "./services/settingsService";
import "./SettingsManagement.css";

const CLOSED_REPLACE = { open: false, key: 0, fileName: "", items: [], problems: [], plan: null };
const skillsText = (count) => `${count} ${count === 1 ? "habilidad" : "habilidades"}`;

/** Resumen de lo que cambió al cargar o reemplazar la taxonomía, para el aviso final. */
function replacementSummary(result) {
  const parts = [`${result.kept} siguen`, `${result.created} nuevas`];
  if (result.reassigned) parts.push(`${result.reassigned} reasignadas`);
  if (result.dropped) parts.push(`${result.dropped} quitadas`);
  return parts.join(", ");
}

/**
 * SettingsManagement — Módulo de Configuraciones para el rol Developer.
 * Gestiona la taxonomía global y la vista de los correos del sistema.
 */
const SettingsManagement = () => {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const { confirm, confirmDialog } = useConfirm();

  const [activeTab, setActiveTab] = useState("taxonomy"); // "taxonomy" | "templates"
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Selección múltiple
  const [selectedIds, setSelectedIds] = useState([]);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subcategoryFilter, setSubcategoryFilter] = useState("");

  // Modales
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [replace, setReplace] = useState(CLOSED_REPLACE);
  const { run, isBusy } = useInFlight();

  // Carga inicial
  useEffect(() => {
    getTaxonomyItems()
      .then((data) => setItems(data || []))
      .catch(() => toast.error("No se pudieron cargar los datos de taxonomía."))
      .finally(() => setIsLoading(false));
  }, [toast]);

  // Opciones derivadas para los selectores de filtro
  const categoryOptions = useMemo(() => {
    const cats = Array.from(new Set(items.map((i) => i.category))).filter(Boolean);
    return cats.map((cat) => ({ value: cat, label: cat }));
  }, [items]);

  const subcategoryOptions = useMemo(() => {
    const inCategory = items.filter((i) => !categoryFilter || i.category === categoryFilter);
    return Array.from(new Set(inCategory.map((i) => i.subcategory))).filter(Boolean).map((sub) => ({ value: sub, label: sub }));
  }, [items, categoryFilter]);

  // Filtrado de items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchSearch =
        item.skill?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.subcategory?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchCategory = !categoryFilter || item.category === categoryFilter;
      const matchSubcategory = !subcategoryFilter || item.subcategory === subcategoryFilter;

      return matchSearch && matchCategory && matchSubcategory;
    });
  }, [items, searchQuery, categoryFilter, subcategoryFilter]);

  // Handlers de selección
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    setSelectedIds(filteredItems.map((item) => item.id));
  };

  const handleDeselectAll = () => {
    setSelectedIds([]);
  };

  // Solo se borran habilidades que nadie usa; la base lo comprueba y, si alguna se usa, no borra ninguna.
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const ids = selectedIds;
    const ok = await confirm({
      title: "Eliminar habilidades seleccionadas",
      description: `Se eliminarán ${skillsText(ids.length)} de la taxonomía. Solo se pueden eliminar las que nadie usa: si alguna está en un curso, un examen o una asignación, no se elimina ninguna. Esta acción no se puede deshacer.`,
      confirmLabel: `Eliminar ${skillsText(ids.length)}`,
      tone: "danger",
    });
    if (!ok) return;
    await run(async () => {
      try {
        setItems(await bulkDeleteTaxonomyItems(ids));
        toast.success(`Se ${ids.length === 1 ? "eliminó 1 habilidad" : `eliminaron ${ids.length} habilidades`} de la taxonomía.`);
        setSelectedIds([]);
      } catch (err) {
        toast.error(err.message || "Error al eliminar las habilidades seleccionadas.");
      }
    }, "bulk-delete");
  };

  // Handlers de creación/edición
  const handleOpenCreate = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleSave = async (formData, id) => {
    try {
      const updated = await saveTaxonomyItem(formData, id);
      setItems(updated);
      toast.success(id ? "Habilidad actualizada con éxito." : "Nueva habilidad registrada.");
      return true;
    } catch (err) {
      toast.error(err.message || "Error al guardar en la taxonomía.");
      // El modal sigue abierto con lo escrito: no se pierde el formulario si falla el guardado.
      return false;
    }
  };

  // Cargar / Reemplazar taxonomía: se lee el archivo, se muestra el plan y solo se aplica al confirmar.
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => run(() => reviewFile(file.name, event.target.result), "import");
    reader.readAsArrayBuffer(file);
  };

  const reviewFile = async (fileName, buffer) => {
    try {
      const { items: finalItems, problems, isEmpty } = await parseTaxonomyFile(buffer);
      if (isEmpty || (finalItems.length === 0 && problems.length === 0)) {
        toast.error("El archivo no tiene habilidades.");
        return;
      }
      const key = Date.now();
      if (problems.length > 0) {
        setReplace({ open: true, key, fileName, items: finalItems, problems, plan: null });
        return;
      }
      setReplace({ open: true, key, fileName, items: finalItems, problems, plan: { loading: true } });
      try {
        const plan = await previewTaxonomyReplacement(finalItems);
        setReplace((current) => (current.key === key ? { ...current, plan: { data: plan } } : current));
      } catch (err) {
        setReplace((current) => (current.key === key ? { ...current, plan: { error: err.message || "No pudimos revisar la lista." } } : current));
      }
    } catch (err) {
      console.error("Error al leer el archivo de taxonomía:", err);
      toast.error("No pudimos leer el archivo (.xlsx, .xls, .csv o .tsv).");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const closeReplace = () => setReplace((current) => ({ ...CLOSED_REPLACE, key: current.key }));

  const handleApplyReplace = (decisions) => run(async () => {
    try {
      const result = await applyTaxonomyReplacement(replace.items, decisions);
      setItems(await getTaxonomyItems());
      setSelectedIds([]);
      closeReplace();
      toast.success(`Taxonomía cargada: ${replacementSummary(result)}.`);
    } catch (err) {
      toast.error(err.message || "No pudimos cargar la taxonomía. No se cambió nada.");
    }
  }, "replace");

  const handleDelete = async (item) => {
    const ok = await confirm({
      title: "Eliminar habilidad",
      description: `Se eliminará "${item.skill}" de la taxonomía. Solo se puede eliminar si nadie la usa (cursos, exámenes o asignaciones). Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar habilidad",
      tone: "danger",
    });
    if (!ok) return;
    await run(async () => {
      try {
        setItems(await deleteTaxonomyItem(item.id));
        setSelectedIds((prev) => prev.filter((id) => id !== item.id));
        toast.success("Habilidad eliminada de la taxonomía.");
      } catch (err) {
        toast.error(err.message || "No se pudo eliminar la habilidad.");
      }
    }, "delete");
  };

  return (
    <div className="settings-management">

      {/* Encabezado Principal */}
      <SectionHeader
        title="Configuraciones del sistema"
        subtitle={
          activeTab === "taxonomy"
            ? "Administra la taxonomía global de los cursos: categorías, subcategorías, habilidades y sus descripciones."
            : "Los correos que envía Clarity Learning: cuándo salen, a quién llegan, cómo se ven y un envío de prueba."
        }
        actions={
          activeTab === "taxonomy" ? (
            <div className="settings-header-actions">
              <input
                type="file"
                accept=".xlsx, .xls, .csv, .tsv"
                ref={fileInputRef}
                hidden
                onChange={handleFileUpload}
              />

              <Button
                variant="outline"
                iconLeft={<Upload size={18} />}
                onClick={() => fileInputRef.current?.click()}
                loading={isBusy("import")}
                disabled={isLoading}
              >
                {items.length === 0 ? "Cargar taxonomía" : "Reemplazar taxonomía"}
              </Button>
              <Button variant="primary" iconLeft={<Plus size={18} />} onClick={handleOpenCreate}>
                Crear
              </Button>
            </div>
          ) : null
        }
      />

      {/* Navegación por pestañas */}
      <Tabs
        tabs={[
          { id: "taxonomy", label: <><Layers size={16} aria-hidden="true" /> Taxonomía y habilidades</> },
          { id: "templates", label: <><Mail size={16} aria-hidden="true" /> Correos del sistema</> },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
      />

      {/* VISTA SEGÚN EL TAB ACTIVO */}
      {activeTab === "taxonomy" ? (
        <>
          <FilterBar
            search={{
              placeholder: "Buscar por categoría, subcategoría, habilidad o descripción…",
              value: searchQuery,
              onChange: setSearchQuery,
            }}
            selects={[
              {
                placeholder: "Todas las categorías",
                options: categoryOptions,
                value: categoryFilter,
                onChange: (val) => {
                  setCategoryFilter(val);
                  setSubcategoryFilter("");
                },
              },
              {
                placeholder: "Todas las subcategorías",
                options: subcategoryOptions,
                value: subcategoryFilter,
                onChange: setSubcategoryFilter,
              },
            ]}
          />

          <div className="settings-card-container">
            {isLoading ? (
              <Spinner center size="lg" />
            ) : (
              <TaxonomyTable
                items={filteredItems}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onSelectAll={handleSelectAll}
                onDeselectAll={handleDeselectAll}
                onBulkDelete={handleBulkDelete}
                onEdit={handleOpenEdit}
                onDelete={handleDelete}
              />
            )}
          </div>
        </>
      ) : (
        <EmailTemplatesManager />
      )}

      {/* Modal de Creación / Edición de Taxonomía */}
      <SkillFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        initialData={editingItem}
        items={items}
      />

      <TaxonomyReplaceDialog
        key={replace.key}
        isOpen={replace.open}
        fileName={replace.fileName}
        problems={replace.problems}
        plan={replace.plan}
        applying={isBusy("replace")}
        onClose={closeReplace}
        onApply={handleApplyReplace}
      />
      {confirmDialog}
    </div>
  );
};

export default SettingsManagement;
