"use client";

import type { ReactNode } from "react";
import { fieldId, type FieldKey, type NdaFormValues, type Party } from "@/lib/nda/types";

interface NdaFormProps {
  values: NdaFormValues;
  onChange: (values: NdaFormValues) => void;
}

const inputClass =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-[0.9375rem] text-stone-900 " +
  "shadow-xs placeholder:text-stone-400 transition-colors " +
  "hover:border-stone-400 focus:border-indigo-600 focus:outline-none focus:ring-3 focus:ring-indigo-600/15";

const PARTY_FIELDS: { field: keyof Party; label: string; placeholder: string; hint?: string }[] = [
  { field: "company", label: "Company", placeholder: "Acme, Inc." },
  { field: "name", label: "Signer name", placeholder: "Jane Smith" },
  { field: "title", label: "Signer title", placeholder: "CEO" },
  {
    field: "noticeAddress",
    label: "Notice address",
    placeholder: "legal@acme.com",
    hint: "Email or postal address for formal notices",
  },
];

/** Today as yyyy-mm-dd in the user's own time zone. */
function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The key terms of the Mutual NDA, as numbered steps in cover-page order. */
export function NdaForm({ values, onChange }: NdaFormProps) {
  const set = <K extends keyof NdaFormValues>(key: K, value: NdaFormValues[K]) =>
    onChange({ ...values, [key]: value });

  const { mndaTerm, confidentialityTerm } = values;

  return (
    <form className="space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
      <Step number={1} title="The agreement" description="Why the parties are sharing information, and from when.">
        <Field field="purpose" label="Purpose" hint="How Confidential Information may be used">
          <textarea
            id={fieldId("purpose")}
            aria-describedby={`${fieldId("purpose")}-hint`}
            className={`${inputClass} min-h-20 resize-y`}
            rows={3}
            value={values.purpose}
            onChange={(e) => set("purpose", e.target.value)}
          />
        </Field>

        <Field
          field="effectiveDate"
          label="Effective date"
          action={
            <button
              type="button"
              onClick={() => set("effectiveDate", todayIso())}
              className="text-xs font-medium text-indigo-700 hover:text-indigo-900 hover:underline"
            >
              Use today
            </button>
          }
        >
          <input
            id={fieldId("effectiveDate")}
            type="date"
            className={inputClass}
            value={values.effectiveDate}
            onChange={(e) => set("effectiveDate", e.target.value)}
          />
        </Field>
      </Step>

      <Step number={2} title="Duration" description="How long the NDA lasts, and how long secrets stay secret.">
        <OptionGroup label="MNDA term">
          <Option
            name="mndaTerm"
            checked={mndaTerm.kind === "expires"}
            onSelect={() => set("mndaTerm", { ...mndaTerm, kind: "expires" })}
            title={
              <>
                Expires after{" "}
                <YearsSelect
                  label="MNDA term in years"
                  value={mndaTerm.years}
                  onChange={(years) => set("mndaTerm", { kind: "expires", years })}
                />
              </>
            }
            description="Counted from the effective date"
          />
          <Option
            name="mndaTerm"
            checked={mndaTerm.kind === "untilTerminated"}
            onSelect={() => set("mndaTerm", { ...mndaTerm, kind: "untilTerminated" })}
            title="Until terminated"
            description="Either party may end it with written notice"
          />
        </OptionGroup>

        <OptionGroup label="Confidentiality lasts">
          <Option
            name="confidentialityTerm"
            checked={confidentialityTerm.kind === "years"}
            onSelect={() => set("confidentialityTerm", { ...confidentialityTerm, kind: "years" })}
            title={
              <>
                For{" "}
                <YearsSelect
                  label="Term of confidentiality in years"
                  value={confidentialityTerm.years}
                  onChange={(years) => set("confidentialityTerm", { kind: "years", years })}
                />
              </>
            }
            description="Trade secrets stay protected while they remain trade secrets"
          />
          <Option
            name="confidentialityTerm"
            checked={confidentialityTerm.kind === "perpetual"}
            onSelect={() =>
              set("confidentialityTerm", { ...confidentialityTerm, kind: "perpetual" })
            }
            title="In perpetuity"
            description="Protected with no end date"
          />
        </OptionGroup>
      </Step>

      <Step number={3} title="Governing law" description="Which state's law applies, and where disputes are heard.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <TextField
            field="governingLaw"
            label="State"
            placeholder="Delaware"
            value={values.governingLaw}
            onChange={(v) => set("governingLaw", v)}
          />
          <TextField
            field="jurisdiction"
            label="Courts"
            placeholder="New Castle, DE"
            value={values.jurisdiction}
            onChange={(v) => set("jurisdiction", v)}
          />
        </div>
      </Step>

      {(["party1", "party2"] as const).map((party, i) => (
        <Step
          key={party}
          number={4 + i}
          title={`Party ${i + 1}`}
          description={i === 0 ? "The first company signing the NDA." : "The other company signing the NDA."}
        >
          {PARTY_FIELDS.map(({ field, label, placeholder, hint }) => (
            <TextField
              key={field}
              field={`${party}.${field}`}
              label={label}
              hint={hint}
              placeholder={placeholder}
              value={values[party][field]}
              onChange={(v) => set(party, { ...values[party], [field]: v })}
            />
          ))}
        </Step>
      ))}

      <Step number={6} title="Modifications" description="Optional changes to the Standard Terms." optional>
        <Field field="modifications" label="Modifications" srOnlyLabel>
          <textarea
            id={fieldId("modifications")}
            className={`${inputClass} min-h-20 resize-y`}
            rows={3}
            placeholder="None"
            value={values.modifications}
            onChange={(e) => set("modifications", e.target.value)}
          />
        </Field>
      </Step>
    </form>
  );
}

function Step({
  number,
  title,
  description,
  optional = false,
  children,
}: {
  number: number;
  title: string;
  description: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
      <legend className="sr-only">{title}</legend>
      <div className="mb-4 flex items-start gap-3" aria-hidden="true">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-semibold text-white tabular-nums">
          {number}
        </span>
        <div>
          <p className="text-[0.9375rem] font-semibold text-stone-900">
            {title}
            {optional && <span className="ml-2 text-xs font-normal text-stone-500">Optional</span>}
          </p>
          <p className="text-sm text-stone-500">{description}</p>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </fieldset>
  );
}

/** A labelled row holding one control, with an optional hint and action. */
function Field({
  field,
  label,
  hint,
  action,
  srOnlyLabel = false,
  children,
}: {
  field: FieldKey;
  label: string;
  hint?: string;
  action?: ReactNode;
  srOnlyLabel?: boolean;
  children: ReactNode;
}) {
  const hintId = hint ? `${fieldId(field)}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <div className={srOnlyLabel ? "sr-only" : "flex items-baseline justify-between gap-2"}>
        <label htmlFor={fieldId(field)} className="text-sm font-medium text-stone-800">
          {label}
        </label>
        {action}
      </div>
      {children}
      {hint && (
        <p id={hintId} className="text-xs text-stone-500">
          {hint}
        </p>
      )}
    </div>
  );
}

function TextField({
  field,
  label,
  hint,
  placeholder,
  value,
  onChange,
}: {
  field: FieldKey;
  label: string;
  hint?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field field={field} label={label} hint={hint}>
      <input
        id={fieldId(field)}
        className={inputClass}
        placeholder={placeholder}
        aria-describedby={hint ? `${fieldId(field)}-hint` : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** A set of radio choices shown as selectable cards. */
function OptionGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-stone-800">{label}</legend>
      <div className="grid gap-2">{children}</div>
    </fieldset>
  );
}

function Option({
  name,
  checked,
  onSelect,
  title,
  description,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  title: ReactNode;
  description: string;
}) {
  return (
    <label
      className={
        "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors " +
        (checked
          ? "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600"
          : "border-stone-300 bg-white hover:border-stone-400")
      }
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="mt-1 size-4 accent-indigo-700"
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-stone-900">{title}</span>
        <span className="block text-xs text-stone-600">{description}</span>
      </span>
    </label>
  );
}

const YEAR_OPTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

/**
 * A 1–10 year picker inside an option's title. Picking a value also selects
 * the option, so it is never disabled.
 */
function YearsSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (years: number) => void;
}) {
  return (
    <select
      aria-label={label}
      className="mx-0.5 rounded-md border border-stone-300 bg-white py-0.5 pl-2 pr-1 text-sm font-medium text-stone-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {YEAR_OPTIONS.map((n) => (
        <option key={n} value={n}>
          {n} {n === 1 ? "year" : "years"}
        </option>
      ))}
    </select>
  );
}
