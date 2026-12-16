import { useState } from "react";
import { ACCESS_STEPS, EMPTY_ACCESS_REQUEST, validateAccessRequest } from "../constants/accessRequest";
import { submitAccessRequest } from "../services/accessRequestService";

const SEND_ERROR = "No pudimos enviar la solicitud. Intente de nuevo en unos minutos.";

const stepOfField = (field) => ACCESS_STEPS.findIndex((step) => step.fields.includes(field));

/**
 * Estado del formulario de acceso por pasos. Los errores de un paso solo se muestran
 * después de intentar avanzar desde él, para no regañar mientras la persona escribe.
 * Si el servidor rechaza un dato, su error se muestra en el campo y se vuelve a ese paso.
 */
export const useAccessRequestForm = () => {
  const [values, setValues] = useState(EMPTY_ACCESS_REQUEST);
  const [step, setStep] = useState(0);
  const [triedSteps, setTriedSteps] = useState([]);
  const [serverErrors, setServerErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [sendError, setSendError] = useState("");

  const allErrors = validateAccessRequest(values);
  const visibleFields = triedSteps.flatMap((index) => ACCESS_STEPS[index].fields);
  const errors = {
    ...Object.fromEntries(Object.entries(allErrors).filter(([field]) => visibleFields.includes(field))),
    ...serverErrors,
  };
  const isLastStep = step === ACCESS_STEPS.length - 1;

  const setField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors(({ [field]: _fixed, ...rest }) => rest);
  };

  const toggleInterest = (interest) =>
    setField("interests", values.interests.includes(interest)
      ? values.interests.filter((item) => item !== interest)
      : [...values.interests, interest]);

  const send = async () => {
    setStatus("sending");
    try {
      await submitAccessRequest(values);
      setStatus("sent");
    } catch (error) {
      const fieldErrors = error?.fieldErrors ?? {};
      const fields = Object.keys(fieldErrors).filter((field) => stepOfField(field) >= 0);
      if (fields.length) {
        setServerErrors(fieldErrors);
        setStep(Math.min(...fields.map(stepOfField)));
        setStatus("idle");
        return;
      }
      // 429: el servidor ya explica cuándo volver a intentar.
      setSendError(error?.status === 429 ? error.message : SEND_ERROR);
      setStatus("error");
    }
  };

  const next = async () => {
    setTriedSteps((current) => (current.includes(step) ? current : [...current, step]));
    if (ACCESS_STEPS[step].fields.some((field) => allErrors[field])) return;
    if (isLastStep) await send();
    else setStep(step + 1);
  };

  const back = () => setStep((current) => Math.max(0, current - 1));

  return { values, errors, step, isLastStep, status, sendError, setField, toggleInterest, next, back };
};
