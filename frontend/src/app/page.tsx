import { DocumentCreator } from "@/components/DocumentCreator";
import { buildCoverPage } from "@/lib/documents/coverPage";
import { loadDocuments } from "@/lib/documents/loadDocuments";
import { NDA_ID } from "@/lib/documents/types";
import { fillCoverPage } from "@/lib/nda/fillCoverPage";
import { loadMutualNdaTemplates } from "@/lib/nda/loadTemplates";
import { defaultFormValues } from "@/lib/nda/types";

export default async function Home() {
  const [documents, ndaTemplates] = await Promise.all([loadDocuments(), loadMutualNdaTemplates()]);
  // Build every cover page once here so a template or document list that no
  // longer matches fails the build, not the user's browser.
  if (documents[0]?.id !== NDA_ID) throw new Error("documents.json must list the Mutual NDA first");
  fillCoverPage(ndaTemplates.coverPage, defaultFormValues);
  for (const doc of documents.slice(1)) buildCoverPage(doc, {});

  return <DocumentCreator documents={documents} ndaTemplates={ndaTemplates} />;
}
