import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, Sparkles } from "lucide-react";
import { Avatar, Button } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import OnboardingShell from "./components/OnboardingShell";
import OnboardingStep from "./components/OnboardingStep";
import { apiFetch } from "@/lib/apiClient";
import { useInFlight } from "@/hooks/useInFlight";


// El responsable (Admin) de una empresa no elige cargo de la lista de empleados:
// después de su nombre sigue el cuestionario de la empresa (/company-onboarding).
const STEPS_FOR_ADMIN = 2;
const STEPS_FOR_EMPLOYEE = 3;

/**
 * Paso a paso de una sola vez para cuentas nuevas — no un modal. Lo dispara
 * `ProtectedRoute` (`user.onboardingCompleted === false`) para cualquiera
 * que acaba de aceptar una invitación.
 *
 * Tres pasos: bienvenida, nombre (con vista previa de avatar en vivo, estilo
 * Slack/Notion), y cargo — este último elegido de la lista de cargos de su
 * propia empresa (no texto libre), para poder compararlo contra el que puso
 * el admin al invitarla. Si no coincide, `ProtectedRoute` la manda a
 * `/cargo-conflict` en vez de a su panel (ver ese componente).
 */
const Onboarding = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, refresh } = useAuth();
  const isAdmin = user?.role === "Admin";
  const totalSteps = isAdmin ? STEPS_FOR_ADMIN : STEPS_FOR_EMPLOYEE;
  const [step, setStep] = useState(1);

  // Paso 2: nombre. Si el nombre actual es el correo (el respaldo cuando no
  // había nada), no tiene sentido pre-cargarlo — mejor un campo vacío.
  const hasRealName = user?.full_name && user.full_name !== user.email;
  const [firstName, setFirstName] = useState(hasRealName ? user.full_name.split(/\s+/)[0] : "");
  const [lastName, setLastName] = useState(hasRealName ? user.full_name.split(/\s+/).slice(1).join(" ") : "");
  const previewName = [firstName, lastName].filter(Boolean).join(" ");

  // Paso 3: cargo, de la lista de la propia empresa.
  const [positions, setPositions] = useState(null);
  const [cargo, setCargo] = useState("");

  const { run: lock, busy: isSubmitting } = useInFlight();

  useEffect(() => {
    apiFetch("/auth/onboarding/positions")
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => setPositions(Array.isArray(list) ? list : []))
      .catch(() => setPositions([]));
  }, []);

  const handleNameStep = (e) => {
    e.preventDefault();
    if (!firstName.trim()) {
      toast.error("Ingresa tu nombre para continuar.");
      return;
    }
    if (isAdmin) {
      save();
      return;
    }
    setStep(3);
  };

  const handleFinish = (e) => {
    e.preventDefault();
    if (!cargo) {
      toast.error("Elige tu cargo para continuar.");
      return;
    }
    save();
  };

  // Guarda el nombre y, si no es el responsable de la empresa, también el cargo.
  const save = () => {
    return lock(async () => {
      try {
        const nameRes = await apiFetch("/auth/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim() }),
        });
        const nameData = await nameRes.json().catch(() => ({}));
        if (!nameRes.ok) throw new Error(nameData.error || "No pudimos guardar tu nombre.");

        let cargoData = {};
        if (!isAdmin) {
          const cargoRes = await apiFetch("/auth/onboarding/cargo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cargo }),
          });
          cargoData = await cargoRes.json().catch(() => ({}));
          if (!cargoRes.ok) throw new Error(cargoData.error || "No pudimos guardar tu cargo.");
        }

        const identity = await refresh();
        if (cargoData.cargoStatus === "mismatch") {
          navigate("/cargo-conflict", { replace: true });
          return;
        }
        navigate(identity?.route || "/", { replace: true });
      } catch (err) {
        toast.error(err.message || "No pudimos completar tu perfil. Inténtalo nuevamente.");
      }
    }, "submit");
  };

  return (
    <OnboardingShell step={step} totalSteps={totalSteps}>
      {step === 1 && (
        <OnboardingStep
          key="welcome"
          icon={Sparkles}
          title={user?.company ? `Bienvenido a ${user.company}` : "¡Bienvenido a Clarity Learning!"}
          description="Ya tienes acceso a la plataforma. Antes de entrar a tu panel, confirma algunos datos."
        >
          <Button variant="primary" size="lg" fullWidth onClick={() => setStep(2)}>
            Comenzar
          </Button>
        </OnboardingStep>
      )}

      {step === 2 && (
        <OnboardingStep
          key="name"
          visual={<Avatar name={previewName || "?"} size="xl" className="onboarding-avatar" />}
          title="¿Cómo te llamas?"
          description="Así vas a aparecer para el resto de tu equipo dentro de la plataforma."
          onBack={() => setStep(1)}
          onSubmit={handleNameStep}
        >
          <div className="onboarding-fields">
            <Input
              label="Nombre"
              placeholder="Ana"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              maxLength={100}
              required
              fullWidth
              autoFocus
            />
            <Input label="Apellido" placeholder="Gómez" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={100} fullWidth />
          </div>

          <Button type="submit" variant="primary" size="lg" fullWidth loading={isAdmin && isSubmitting}>
            Continuar
          </Button>
        </OnboardingStep>
      )}

      {step === 3 && (
        <OnboardingStep
          key="cargo"
          icon={Briefcase}
          title="¿Cuál es tu cargo?"
          description={`Elígelo de la lista de ${user?.company ?? "tu empresa"} — lo usamos para asignarte las evaluaciones que te corresponden.`}
          onBack={() => setStep(2)}
          onSubmit={handleFinish}
        >
          <Select
            label="Cargo"
            placeholder={positions === null ? "Cargando cargos..." : "Seleccionar cargo"}
            value={cargo}
            onChange={setCargo}
            options={(positions ?? []).map((p) => ({ value: p.name, label: p.name }))}
            fullWidth
          />

          <Button type="submit" variant="primary" size="lg" fullWidth loading={isSubmitting}>
            Ingresar a mi panel
          </Button>
        </OnboardingStep>
      )}
    </OnboardingShell>
  );
};

export default Onboarding;
