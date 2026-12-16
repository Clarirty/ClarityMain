import React from "react";
import { Checkbox, Input, Select, Textarea, ToggleChip } from "@/components";
import { COMPANY_FIELDS, COMPANY_SIZES, COUNTRIES, INTERESTS, PERSON_FIELDS, PRIVACY_POLICY_URL } from "../../constants/accessRequest";

/** Campos de texto a partir de su definición en constants. */
const TextFields = ({ fields, values, errors, setField }) =>
  fields.map(({ name, icon: Icon, type = "text", ...field }) => (
    <Input
      key={name}
      size="lg"
      type={type}
      iconLeft={<Icon size={18} />}
      value={values[name]}
      onChange={(event) => setField(name, event.target.value)}
      error={errors[name]}
      fullWidth
      {...field}
    />
  ));

/** Select con su mensaje de error debajo (el componente Select no lo trae). */
const SelectField = ({ error, ...props }) => (
  <div>
    <Select {...props} />
    {error && <p className="input-error">{error}</p>}
  </div>
);

export const PersonStep = (props) => (
  <div className="access-form__grid">
    <TextFields fields={PERSON_FIELDS} {...props} />
  </div>
);

export const CompanyStep = ({ values, errors, setField }) => (
  <div className="access-form__grid">
    <TextFields fields={COMPANY_FIELDS} values={values} errors={errors} setField={setField} />
    <SelectField label="Número de colaboradores" placeholder="Seleccione" options={COMPANY_SIZES} value={values.size} onChange={(value) => setField("size", value)} error={errors.size} />
    <SelectField label="País" options={COUNTRIES} value={values.country} onChange={(value) => setField("country", value)} error={errors.country} />
  </div>
);

export const InterestStep = ({ values, errors, setField, toggleInterest }) => (
  <div className="access-form__stack">
    <fieldset className="access-form__fieldset">
      <legend className="input-label">¿Qué le interesa resolver?</legend>
      <div className="access-form__chips">
        {INTERESTS.map((interest) => (
          <ToggleChip key={interest} selected={values.interests.includes(interest)} onToggle={() => toggleInterest(interest)}>
            {interest}
          </ToggleChip>
        ))}
      </div>
      {errors.interests && <p className="input-error">{errors.interests}</p>}
    </fieldset>
    <Textarea id="access-message" label="Mensaje (opcional)" rows={3} placeholder="Cuéntenos su reto de formación" value={values.message} onChange={(event) => setField("message", event.target.value)} error={errors.message} fullWidth />
    <Checkbox
      checked={values.consent}
      onChange={(event) => setField("consent", event.target.checked)}
      error={errors.consent}
      label={<>Autorizo a Clarity Learning a usar mis datos solo para responder esta solicitud, según su <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer">política de privacidad</a>.</>}
    />
  </div>
);
