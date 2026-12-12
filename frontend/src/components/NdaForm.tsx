"use client";

import type { ReactNode } from "react";
import type { NdaFormValues, Party } from "@/lib/nda/types";

interface NdaFormProps {
  values: NdaFormValues;
  onChange: (values: NdaFormValues) => void;
}

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 " +
  "focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900";

const PARTY_FIELDS: { field: keyof Party; label: string; hint?: string }[] = [
  { field: "name", label: "Print Name" },
  { field: "title", label: "Title" },
  { field: "company", label: "Company" },
  { field: "noticeAddress", label: "Notice Address", hint: "Use either email or postal address" },
];

/** The key terms of the Mutual NDA, laid out in cover-page order. */
export function NdaForm({ values, onChange }: NdaFormProps) {
  const set = <K extends keyof NdaFormValues>(key: K, value: NdaFormValues[K]) =>
    onChange({ ...values, [key]: value });

  const { mndaTerm, confidentialityTerm } = values;

  return (
    <form className="space-y-8" onSubmit={(e) => e.preventDefault()}>
      <Section title="Agreement">
        <Field label="Purpose" hint="How Confidential Information may be used">
          <textarea
            className={inputClass}
            rows={3}
            value={values.purpose}
            onChange={(e) => set("purpose", e.target.value)}
          />
        </Field>

        <Field label="Effective Date">
          <input
            type="date"
            className={inputClass}
            value={values.effectiveDate}
            onChange={(e) => set("effectiveDate", e.target.value)}
          />
        </Field>

        <ChoiceGroup label="MNDA Term" hint="The length of this MNDA">
          <Choice
            name="mndaTerm"
            checked={mndaTerm.kind === "expires"}
            onSelect={() => set("mndaTerm", { ...mndaTerm, kind: "expires" })}
          >
            Expires after{" "}
            <YearsInput
              label="MNDA term in years"
              value={mndaTerm.years}
              disabled={mndaTerm.kind !== "expires"}
              onChange={(years) => set("mndaTerm", { ...mndaTerm, years })}
            />{" "}
            year(s)
          </Choice>
          <Choice
            name="mndaTerm"
            checked={mndaTerm.kind === "untilTerminated"}
            onSelect={() => set("mndaTerm", { ...mndaTerm, kind: "untilTerminated" })}
          >
            Continues until terminated
          </Choice>
        </ChoiceGroup>

        <ChoiceGroup
          label="Term of Confidentiality"
          hint="How long Confidential Information is protected"
        >
          <Choice
            name="confidentialityTerm"
            checked={confidentialityTerm.kind === "years"}
            onSelect={() => set("confidentialityTerm", { ...confidentialityTerm, kind: "years" })}
          >
            <YearsInput
              label="Term of confidentiality in years"
              value={confidentialityTerm.years}
              disabled={confidentialityTerm.kind !== "years"}
              onChange={(years) => set("confidentialityTerm", { ...confidentialityTerm, years })}
            />{" "}
            year(s), and trade secrets for as long as they remain trade secrets
          </Choice>
          <Choice
            name="confidentialityTerm"
            checked={confidentialityTerm.kind === "perpetual"}
            onSelect={() =>
              set("confidentialityTerm", { ...confidentialityTerm, kind: "perpetual" })
            }
          >
            In perpetuity
          </Choice>
        </ChoiceGroup>

        <TextField
          label="Governing Law"
          hint="The state whose laws govern the MNDA"
          placeholder="e.g. Delaware"
          value={values.governingLaw}
          onChange={(v) => set("governingLaw", v)}
        />
        <TextField
          label="Jurisdiction"
          hint="Where any dispute is heard"
          placeholder="e.g. courts located in New Castle, DE"
          value={values.jurisdiction}
          onChange={(v) => set("jurisdiction", v)}
        />

        <Field label="MNDA Modifications" hint="Optional changes to the Standard Terms">
          <textarea
            className={inputClass}
            rows={2}
            placeholder="None"
            value={values.modifications}
            onChange={(e) => set("modifications", e.target.value)}
          />
        </Field>
      </Section>

      {(["party1", "party2"] as const).map((key, i) => (
        <Section key={key} title={`Party ${i + 1}`}>
          {PARTY_FIELDS.map(({ field, label, hint }) => (
            <TextField
              key={field}
              label={label}
              hint={hint}
              value={values[key][field]}
              onChange={(v) => set(key, { ...values[key], [field]: v })}
            />
          ))}
        </Section>
      ))}
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-2 text-base font-semibold text-zinc-900">{title}</legend>
      {children}
    </fieldset>
  );
}

function FieldHeading({ label, hint }: { label: string; hint?: string }) {
  return (
    <>
      <span className="block text-sm font-medium text-zinc-800">{label}</span>
      {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
    </>
  );
}

/** A labelled row holding one control. */
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <FieldHeading label={label} hint={hint} />
      {children}
    </label>
  );
}

function TextField({
  label,
  hint,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        className={inputClass}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** A set of radio choices, named by its legend. */
function ChoiceGroup({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend>
        <FieldHeading label={label} hint={hint} />
      </legend>
      <div className="space-y-2 pt-1">{children}</div>
    </fieldset>
  );
}

function Choice({
  name,
  checked,
  onSelect,
  children,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-zinc-800">
      <input type="radio" name={name} checked={checked} onChange={onSelect} />
      <span>{children}</span>
    </label>
  );
}

const YEAR_OPTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

/** A 1–10 year picker; a select keeps the value always valid. */
function YearsInput({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (years: number) => void;
}) {
  return (
    <select
      aria-label={label}
      className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm disabled:bg-zinc-100 disabled:text-zinc-400"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {YEAR_OPTIONS.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}
