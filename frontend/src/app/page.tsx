import { NdaCreator } from "@/components/NdaCreator";
import { fillCoverPage } from "@/lib/nda/fillCoverPage";
import { loadMutualNdaTemplates } from "@/lib/nda/loadTemplates";
import { defaultFormValues } from "@/lib/nda/types";

export default async function Home() {
  const templates = await loadMutualNdaTemplates();
  // Fill once here so a template that no longer matches fails the build,
  // not the user's browser.
  fillCoverPage(templates.coverPage, defaultFormValues);

  return <NdaCreator templates={templates} />;
}
