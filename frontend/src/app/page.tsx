import { NdaCreator } from "@/components/NdaCreator";
import { fillCoverPage } from "@/lib/nda/fillCoverPage";
import { loadMutualNdaTemplates } from "@/lib/nda/loadTemplates";
import { defaultFormValues } from "@/lib/nda/types";

export default async function Home() {
  const templates = await loadMutualNdaTemplates();
  // Fill once here so a template that no longer matches fails the build,
  // not the user's browser.
  fillCoverPage(templates.coverPage, defaultFormValues);

  return (
    <>
      <header className="border-b border-zinc-200 bg-white print:hidden">
        <div className="mx-auto max-w-7xl px-6 py-4">
          <p className="text-sm font-semibold tracking-tight text-zinc-900">Prelegal</p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Mutual NDA Creator
          </h1>
        </div>
      </header>
      <main className="flex-1">
        <NdaCreator templates={templates} />
      </main>
    </>
  );
}
