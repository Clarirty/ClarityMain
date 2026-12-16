import React, { useState, useMemo } from "react";
import { Modal } from "@/components/feedback";
import { Input, Select, Textarea } from "@/components/form";
import { Button } from "@/components/ui";
import { useInFlight } from "@/hooks/useInFlight";
import "./SkillFormModal.css";

// Valor por defecto estable: uno nuevo en cada render haría creer que "items" cambió.
const NO_ITEMS = [];

/**
 * SkillFormModal — Modal para crear o editar una habilidad/categoría en la taxonomía.
 * Permite seleccionar categorías y subcategorías existentes para evitar errores ortográficos,
 * o bien crear una nueva si no existe.
 */
const SkillFormModal = ({ isOpen, onClose, onSave, initialData, items = NO_ITEMS }) => {
  const [selectedCatOption, setSelectedCatOption] = useState("");
  const [customCategory, setCustomCategory] = useState("");

  const [selectedSubOption, setSelectedSubOption] = useState("");
  const [customSubcategory, setCustomSubcategory] = useState("");

  const [skill, setSkill] = useState("");
  const [description, setDescription] = useState("");
  const { run, busy: isSubmitting } = useInFlight();

  const isEditing = Boolean(initialData?.id);

  // Lista de categorías existentes para evitar faltas de ortografía
  const existingCategories = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.category))).filter(Boolean);
  }, [items]);

  // Lista de subcategorías existentes para la categoría elegida
  const existingSubcategories = useMemo(() => {
    const currentCat = selectedCatOption === "__new__" ? customCategory : selectedCatOption;
    const filtered = items.filter((i) => !currentCat || i.category === currentCat);
    return Array.from(new Set(filtered.map((i) => i.subcategory))).filter(Boolean);
  }, [items, selectedCatOption, customCategory]);

  // El formulario se rellena cuando cambia lo que recibe (qué habilidad editar, si el modal está
  // abierto o la lista de habilidades). Se hace durante el propio render, el patrón de React para
  // esto, sin un efecto que escriba el estado después.
  const [lastSync, setLastSync] = useState(null);
  if (!lastSync || lastSync.initialData !== initialData || lastSync.isOpen !== isOpen || lastSync.items !== items) {
    setLastSync({ initialData, isOpen, items });
    if (initialData && isOpen) {
      const catMatch = existingCategories.includes(initialData.category);
      if (catMatch) {
        setSelectedCatOption(initialData.category);
        setCustomCategory("");
      } else {
        setSelectedCatOption(initialData.category ? "__new__" : "");
        setCustomCategory(initialData.category || "");
      }

      const subMatch = existingSubcategories.includes(initialData.subcategory);
      if (subMatch) {
        setSelectedSubOption(initialData.subcategory);
        setCustomSubcategory("");
      } else {
        setSelectedSubOption(initialData.subcategory ? "__new__" : "");
        setCustomSubcategory(initialData.subcategory || "");
      }

      setSkill(initialData.skill || "");
      setDescription(initialData.description || "");
    } else if (isOpen) {
      setSelectedCatOption(existingCategories.length > 0 ? existingCategories[0] : "__new__");
      setCustomCategory("");
      setSelectedSubOption(existingSubcategories.length > 0 ? existingSubcategories[0] : "__new__");
      setCustomSubcategory("");
      setSkill("");
      setDescription("");
    }
  }

  const finalCategory = selectedCatOption === "__new__" ? customCategory.trim() : selectedCatOption;
  const finalSubcategory = selectedSubOption === "__new__" ? customSubcategory.trim() : selectedSubOption;

  // Validación de duplicado por nombre de habilidad
  const isSkillDuplicate = useMemo(() => {
    const clean = skill.trim().toLowerCase();
    if (!clean) return false;
    return items.some(
      (i) => i.id !== initialData?.id && (i.skill || '').trim().toLowerCase() === clean
    );
  }, [skill, items, initialData]);

  const isValid =
    finalCategory.length > 0 &&
    finalSubcategory.length > 0 &&
    skill.trim().length > 0 &&
    description.trim().length > 0 &&
    !isSkillDuplicate;

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!isValid) return undefined;
    return run(async () => {
      const saved = await onSave(
        {
          category: finalCategory,
          subcategory: finalSubcategory,
          skill: skill.trim(),
          description: description.trim(),
        },
        initialData?.id
      );
      // `onSave` devuelve false si el guardado falló: el modal queda abierto para no perder lo escrito.
      if (saved !== false) onClose();
    });
  };

  // Opciones formateadas para la selección de Categoría
  const categorySelectOptions = [
    ...existingCategories.map((c) => ({ value: c, label: c })),
    { value: "__new__", label: "+ Crear nueva categoría…" },
  ];

  // Opciones formateadas para la selección de Subcategoría
  const subcategorySelectOptions = [
    ...existingSubcategories.map((s) => ({ value: s, label: s })),
    { value: "__new__", label: "+ Crear nueva subcategoría…" },
  ];

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSubmitting} type="button">
        Cancelar
      </Button>
      <Button
        variant="primary"
        onClick={handleSubmit}
        disabled={!isValid || isSubmitting}
        type="button"
      >
        {isSubmitting ? "Guardando…" : isEditing ? "Guardar cambios" : "Crear habilidad"}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Editar habilidad de la taxonomía" : "Agregar nueva habilidad"}
      size="md"
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="skill-form">
        {/* Selector de Categoría */}
        <div className="skill-form__group">
          <Select
            label="Categoría *"
            options={categorySelectOptions}
            value={selectedCatOption}
            onChange={(val) => {
              setSelectedCatOption(val);
              if (val !== "__new__") setCustomCategory("");
            }}
            placeholder="Selecciona una categoría…"
          />
          {selectedCatOption === "__new__" && (
            <Input
              label="Nueva categoría"
              placeholder="Escribe el nombre de la nueva categoría…"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              fullWidth
              required
            />
          )}
        </div>

        {/* Selector de Subcategoría */}
        <div className="skill-form__group">
          <Select
            label="Subcategoría *"
            options={subcategorySelectOptions}
            value={selectedSubOption}
            onChange={(val) => {
              setSelectedSubOption(val);
              if (val !== "__new__") setCustomSubcategory("");
            }}
            placeholder="Selecciona una subcategoría…"
          />
          {selectedSubOption === "__new__" && (
            <Input
              label="Nueva subcategoría"
              placeholder="Escribe el nombre de la nueva subcategoría…"
              value={customSubcategory}
              onChange={(e) => setCustomSubcategory(e.target.value)}
              fullWidth
              required
            />
          )}
        </div>

        {/* Nombre de la Habilidad */}
        <Input
          label="Nombre de la habilidad *"
          placeholder="Ej. Escucha activa, Desarrollo Frontend"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          error={isSkillDuplicate ? "Esta habilidad ya se encuentra registrada en la taxonomía." : undefined}
          fullWidth
          required
        />

        {/* Descripción */}
        <Textarea
          label="Descripción *"
          placeholder="Escribe el alcance y propósito de esta habilidad…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          required
          fullWidth
        />
      </form>
    </Modal>
  );
};

export default SkillFormModal;
