import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DocumentDef } from "./types";

/**
 * Reads the list of documents from the backend, so the two never disagree on
 * fields. Runs at build time only: the static export embeds the list.
 */
export async function loadDocuments(): Promise<DocumentDef[]> {
  const file = path.join(process.cwd(), "..", "backend", "app", "documents.json");
  const { documents } = JSON.parse(await readFile(file, "utf8")) as { documents: DocumentDef[] };
  return documents;
}
