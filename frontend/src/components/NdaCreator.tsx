"use client";

import { useMemo, useState } from "react";
import { buildNdaMarkdown, fillCoverPage, ndaFileName } from "@/lib/nda/fillCoverPage";
import { defaultFormValues, type NdaTemplates } from "@/lib/nda/types";
import { NdaForm } from "./NdaForm";
import { NdaPreview } from "./NdaPreview";

/**
 * The Mutual NDA creator: the form on the left, the live document on the
 * right. The preview and the download both come from fillCoverPage, so what
 * the user sees is what they get.
 */
export function NdaCreator({ templates }: { templates: NdaTemplates }) {
  const [values, setValues] = useState(defaultFormValues);
  const coverPage = useMemo(
    () => fillCoverPage(templates.coverPage, values),
    [templates.coverPage, values],
  );

  const download = () => {
    const markdown = buildNdaMarkdown(templates, values);
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = ndaFileName(values);
    document.body.append(link);
    link.click();
    link.remove();
    // Some browsers start the download after click() returns.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] print:block print:p-0">
      <section aria-labelledby="key-terms-heading" className="print:hidden">
        <h2 id="key-terms-heading" className="mb-1 text-lg font-semibold text-zinc-900">
          Key terms
        </h2>
        <p className="mb-6 text-sm text-zinc-500">
          Fill in the details. The agreement updates as you type; anything left blank keeps its
          [bracketed] placeholder.
        </p>
        <NdaForm values={values} onChange={setValues} />
      </section>

      <section aria-label="Mutual NDA preview" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-end gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          >
            Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={download}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Download (.md)
          </button>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white px-8 py-10 shadow-sm print:border-0 print:p-0 print:shadow-none">
          <NdaPreview coverPage={coverPage} standardTerms={templates.standardTerms} />
        </div>
      </section>
    </div>
  );
}
