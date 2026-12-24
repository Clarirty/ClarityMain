import React, { useState, useEffect } from "react";
import { Send, Image, Trash2 } from "lucide-react";
import { createTicket, getLmsCompanies } from "@/features/tickets/services/ticketService";
import { Select, Input, Textarea } from "@/components/form";
import { useToast, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { useAuth } from "@/auth/useAuth";
import { useInFlight } from "@/hooks/useInFlight";
import "./TicketFormModal.css";

const CATEGORIES = [
  { label: "Soporte", value: "support" },
  { label: "Error técnico", value: "technical" },
  { label: "Facturación o cupos", value: "billing" },
  { label: "Otro o nueva funcionalidad", value: "other" }
];

const PRIORITIES = [
  { label: "Baja", value: "low" },
  { label: "Media", value: "medium" },
  { label: "Alta", value: "high" },
  { label: "Urgente", value: "urgent" }
];

/**
 * TicketFormModal — Modal global para crear tickets de soporte.
 * Reutiliza el componente base Modal para portal rendering y cierre limpio.
 */
const TicketFormModal = ({ isOpen, onClose, onSuccess, initialData = null }) => {
  const toast = useToast();
  const { user } = useAuth();
  // Solo el equipo de Clarity elige la empresa afectada: para el resto, el
  // servidor usa la empresa y la persona de la sesión.
  const isTeam = user?.isClarityTeam === true;
  const [formData, setFormData] = useState({
    title: initialData?.title || "",
    description: initialData?.description || "",
    category: initialData?.category || "support",
    priority: initialData?.priority || "medium",
    status: "pending",
    company_id: "",
    attachment_url: ""
  });
  const [attachmentPreview, setAttachmentPreview] = useState("");
  const [isReadingAttachment, setIsReadingAttachment] = useState(false);
  const [companies, setCompanies] = useState([]);
  const { run, busy: isSubmitting } = useInFlight();

  useEffect(() => {
    if (isOpen && isTeam) {
      const loadInitialData = async () => {
        try {
          const companiesData = await getLmsCompanies();
          setCompanies(companiesData || []);
          if (companiesData && companiesData.length > 0) {
            setFormData(prev => ({ ...prev, company_id: companiesData[0].id }));
          }
        } catch (err) {
          console.error("Error cargando datos para el modal:", err);
        }
      };
      loadInitialData();
    }
  }, [isOpen, isTeam]);

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        toast.error("Elige una imagen PNG, JPG o WebP.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("La imagen no debe superar los 5MB.");
        return;
      }
      const reader = new FileReader();
      setIsReadingAttachment(true);
      reader.onloadend = () => {
        setAttachmentPreview(reader.result);
        setIsReadingAttachment(false);
      };
      reader.onerror = () => { setIsReadingAttachment(false); toast.error("No pudimos leer la imagen. Inténtalo de nuevo."); };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveAttachment = () => {
    setAttachmentPreview("");
    setFormData(prev => ({ ...prev, attachment_url: "" }));
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!formData.title.trim() || isReadingAttachment) return undefined;
    return run(submitTicket);
  };

  const submitTicket = async () => {
    try {
      await createTicket({
        ...formData,
        company_id: isTeam ? formData.company_id : undefined,
        attachment_url: attachmentPreview || "",
      });

      toast.success("Ticket creado correctamente");
      if (onSuccess) onSuccess();
      onClose();
      setFormData({
        title: "",
        description: "",
        category: "support",
        priority: "medium",
        status: "pending",
        company_id: companies[0]?.id || "",
        attachment_url: ""
      });
      setAttachmentPreview("");
    } catch (err) {
      toast.error("Error al crear el ticket: " + (err.message || "Inténtalo de nuevo"));
    }
  };

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button variant="primary" onClick={handleSubmit} disabled={isSubmitting || isReadingAttachment || !formData.title.trim()} iconLeft={isTeam ? <Send size={16} /> : undefined}>
        {isReadingAttachment ? "Preparando imagen…" : isSubmitting ? "Enviando…" : isTeam ? "Enviar ticket" : "Enviar solicitud"}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isTeam ? "Crear nuevo ticket" : "Nueva solicitud"}
      size="md"
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="ticket-form">
        <Input
          label={isTeam ? "Título del ticket *" : "Asunto"}
          placeholder={isTeam ? "Ej: Login no responde en Safari..." : "Resume lo que necesitas"}
          value={formData.title}
          maxLength={200}
          onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
          fullWidth
          required
        />

        {isTeam && (
          <Select
            label="Empresa afectada"
            options={companies.map(c => ({ value: c.id, label: c.name }))}
            value={formData.company_id}
            onChange={(val) => setFormData(prev => ({ ...prev, company_id: val }))}
            placeholder="Selecciona una empresa"
          />
        )}

        <div className="ticket-form__row">
          <Select
            label={isTeam ? "Categoría" : "Tipo"}
            options={CATEGORIES}
            value={formData.category}
            onChange={(val) => setFormData(prev => ({ ...prev, category: val }))}
          />
          <Select
            label="Prioridad"
            options={PRIORITIES}
            value={formData.priority}
            onChange={(val) => setFormData(prev => ({ ...prev, priority: val }))}
          />
        </div>

        <Textarea
          label={isTeam ? "Descripción detallada *" : "Detalle"}
          placeholder={isTeam ? "Proporciona todos los detalles posibles..." : "Qué pasó y a quién afecta"}
          required
          rows={3}
          maxLength={1000}
          fullWidth
          value={formData.description}
          onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
        />

        <div className="ticket-form__field">
          <label className="input-label">{isTeam ? "Evidencia o captura (Opcional)" : "Captura (opcional)"}</label>
          {attachmentPreview ? (
            <div className="modal-attachment-preview">
              <img src={attachmentPreview} alt="Captura adjunta" />
              <button type="button" className="btn-remove-attachment" onClick={handleRemoveAttachment} title="Eliminar adjunto">
                <Trash2 size={16} />
              </button>
            </div>
          ) : (
            <label className="modal-file-upload-btn">
              <Image size={18} />
              <span>{isTeam ? "Adjuntar captura de pantalla..." : "Adjuntar archivo"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleImageFileChange}
                hidden
              />
            </label>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default TicketFormModal;
