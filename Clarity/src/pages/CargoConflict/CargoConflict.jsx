import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ChevronRight, Mail, SquarePen } from "lucide-react";
import { Button } from "@/components/ui";
import { Select } from "@/components/form";
import { useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { apiFetch } from "@/lib/apiClient";
import "./CargoConflict.css";
import { useInFlight } from "@/hooks/useInFlight";

const POLL_INTERVAL_MS = 8_000;

/**
 * A dónde llega alguien con `cargoStatus === 'mismatch'` (ver
 * ProtectedRoute.jsx) — el cargo que eligió en /onboarding no coincide con
 * el que su empresa registró al invitarla. No es un error del sistema, es
 * un desacuerdo entre dos personas — por eso no se resuelve solo con un
 * botón mágico, pero SÍ se detecta solo apenas alguno de los dos lo corrige:
 *
 * - Si la empresa lo corrige (nueva opción "Editar cargo" en el panel de
 *   usuarios), `resolveLmsIdentity` lo reconcilia en el siguiente request
 *   (ver identityService.reconcileCargoStatus). Acá no hace falta ningún
 *   botón para ese caso: mientras la persona sigue en esta pantalla, un
 *   polling liviano cada 8s se entera solo y la deja pasar con un aviso.
 * - Si el error fue de la persona (eligió mal en /onboarding), sí necesita
 *   una acción suya: "Elegí mal, corregirlo" la deja volver a mandar
 *   `POST /onboarding/cargo` con la opción correcta.
 *
 * El botón de avisar no manda el correo directo: primero pide confirmar
 * ("¿Creés que es un error?" → confirmación → recién ahí se envía), para
 * que un clic de más no dispare una alarma falsa a la empresa y a Clarity.
 */
const CargoConflict = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, refresh, logout } = useAuth();
  const [stage, setStage] = useState("info"); // 'info' | 'confirm' | 'sent' | 'edit'
  const { run: lock, busy: isSubmitting } = useInFlight();
  const [positions, setPositions] = useState(null);
  const [positionsFailed, setPositionsFailed] = useState(false);
  const [selectedCargo, setSelectedCargo] = useState(user?.employeeSelectedCargo ?? "");

  // Mientras la persona sigue en esta pantalla (no editando el formulario a
  // mano, para no pisarle una edición en curso), se vuelve a pedir la
  // identidad cada POLL_INTERVAL_MS. Si alguien más (la empresa) corrigió el
  // dato mientras tanto, `reconcileCargoStatus` ya lo resolvió del lado del
  // backend y esta pantalla se entera sola, sin que la persona haga nada.
  const stageRef = useRef(stage);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  useEffect(() => {
    const interval = setInterval(async () => {
      if (stageRef.current === "edit") return;
      const identity = await refresh();
      if (identity && identity.cargoStatus !== "mismatch") {
        toast.success("¡Ya se resolvió! Te dejamos entrar a tu panel.");
        navigate(identity.route || "/", { replace: true });
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refresh, navigate, toast]);

  const loadPositions = () => {
    if (positions !== null) return;
    setPositionsFailed(false);
    // Un fallo no es «no hay cargos»: queda el aviso con «Reintentar» y la lista sin cargar.
    apiFetch("/auth/onboarding/positions")
      .then((res) => { if (!res.ok) throw new Error("positions"); return res.json(); })
      .then((list) => setPositions(Array.isArray(list) ? list : []))
      .catch(() => setPositionsFailed(true));
  };

  const handleSaveCargo = (e) => {
    e.preventDefault();
    if (!selectedCargo) {
      toast.error("Elige un cargo para continuar.");
      return;
    }

    return lock(async () => {
      try {
        const res = await apiFetch("/auth/onboarding/cargo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cargo: selectedCargo }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "No pudimos guardar tu cargo.");

        const identity = await refresh();
        if (data.cargoStatus === "mismatch") {
          toast.error("Sigue sin coincidir con lo que registró tu empresa.");
          setStage("info");
        } else {
          toast.success("Listo, ya puedes entrar a tu panel.");
          navigate(identity?.route || "/", { replace: true });
        }
      } catch (err) {
        toast.error(err.message || "No pudimos guardar tu cargo. Inténtalo nuevamente.");
      }
    }, "submit");
  };

  const handleNotify = () => {
    return lock(async () => {
      try {
        const res = await apiFetch("/auth/cargo-conflict/notify", {
          method: "POST",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "No pudimos enviar el aviso.");
        setStage("sent");
      } catch (err) {
        toast.error(err.message || "No pudimos enviar el aviso. Inténtalo nuevamente.");
      }
    }, "submit");
  };

  return (
    <div className="cargo-conflict-page theme-light">
      <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="cargo-conflict-brand" />
      <div className="cargo-conflict-icon">
        <AlertTriangle size={26} />
      </div>

      <h1 className="cargo-conflict-title">Hay una diferencia en tu cargo</h1>
      <p className="cargo-conflict-description">Todavía no puedes entrar a tu panel hasta que esto se resuelva.</p>

      <div className="cargo-conflict-compare">
        <div>
          <span className="cargo-conflict-compare-label">Elegiste</span>
          <span className="cargo-conflict-compare-value">{user?.employeeSelectedCargo ?? "—"}</span>
        </div>
        <div>
          <span className="cargo-conflict-compare-label">{user?.company ?? "Tu empresa"} registró</span>
          <span className="cargo-conflict-compare-value">{user?.cargo ?? "—"}</span>
        </div>
      </div>

      {stage === "info" && (
        <div className="cargo-conflict-options">
          <button
            type="button"
            className="cargo-conflict-option cargo-conflict-option--primary"
            onClick={() => {
              loadPositions();
              setStage("edit");
            }}
          >
            <span className="cargo-conflict-option-icon">
              <SquarePen size={18} />
            </span>
            <span className="cargo-conflict-option-text">
              <span className="cargo-conflict-option-title">Elige mal, corregirlo</span>
              <span className="cargo-conflict-option-detail">Vuelve a elegir tu cargo correcto de la lista y entras directo.</span>
            </span>
            <ChevronRight size={18} className="cargo-conflict-option-chevron" />
          </button>
          <button type="button" className="cargo-conflict-option" onClick={() => setStage("confirm")}>
            <span className="cargo-conflict-option-icon">
              <Mail size={18} />
            </span>
            <span className="cargo-conflict-option-text">
              <span className="cargo-conflict-option-title">Creo que la empresa se equivocó</span>
              <span className="cargo-conflict-option-detail">
                Le avisamos a tu empresa y a Clarity — en cuanto lo corrijan, esta pantalla se entera sola.
              </span>
            </span>
            <ChevronRight size={18} className="cargo-conflict-option-chevron" />
          </button>
        </div>
      )}

      {stage === "edit" && (
        <form className="cargo-conflict-edit" onSubmit={handleSaveCargo}>
          <Select
            label="Tu cargo"
            placeholder={positionsFailed ? "No se pudieron cargar los cargos" : positions === null ? "Cargando cargos..." : "Seleccionar cargo"}
            value={selectedCargo}
            onChange={setSelectedCargo}
            options={(positions ?? []).map((p) => ({ value: p.name, label: p.name }))}
            fullWidth
          />
          {positionsFailed && (
            <p role="alert" className="cargo-conflict-edit__error">
              No pudimos cargar los cargos de tu empresa.{" "}
              <Button type="button" variant="ghost" onClick={loadPositions}>Reintentar</Button>
            </p>
          )}
          <div className="cargo-conflict-confirm-actions">
            <Button type="button" variant="ghost" onClick={() => setStage("info")} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={isSubmitting}>
              Guardar cargo
            </Button>
          </div>
        </form>
      )}

      {stage === "confirm" && (
        <div className="cargo-conflict-confirm">
          <p>
            Le vamos a avisar a {user?.company ?? "tu empresa"} y al equipo de Clarity sobre esta diferencia, para que la
            revisen. ¿Confirmas?
          </p>
          <div className="cargo-conflict-confirm-actions">
            <Button variant="ghost" onClick={() => setStage("info")} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleNotify} loading={isSubmitting}>
              Sí, avisarles
            </Button>
          </div>
        </div>
      )}

      {stage === "sent" && (
        <div className="cargo-conflict-sent-block">
          <p className="cargo-conflict-sent">Listo — ya les avisamos.</p>
          <p className="cargo-conflict-sent-hint">
            Apenas lo corrijan te dejamos entrar automáticamente, no hace falta que hagas nada más aquí.
          </p>
        </div>
      )}

      <button type="button" className="cargo-conflict-logout" onClick={logout}>
        Cerrar sesión
      </button>
    </div>
  );
};

export default CargoConflict;
