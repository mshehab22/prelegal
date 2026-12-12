import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import type { NdaTemplates } from "./types";

/** The repo root, which holds catalog.json and the templates folder. */
const DATASET_ROOT = path.join(process.cwd(), "..");

interface Catalog {
  directory: string;
  templates: {
    id: string;
    files?: { standard_terms?: string; cover_page?: string };
  }[];
}

/**
 * Reads the Mutual NDA from the templates dataset, finding its files through
 * catalog.json so the dataset stays the single source of the agreement text.
 */
export async function loadMutualNdaTemplates(): Promise<NdaTemplates> {
  "use cache";
  cacheLife("max");

  const catalog: Catalog = JSON.parse(
    await readFile(path.join(DATASET_ROOT, "catalog.json"), "utf8"),
  );
  const files = catalog.templates.find((t) => t.id === "mutual-nda")?.files;
  if (!files?.cover_page || !files.standard_terms) {
    throw new Error("catalog.json has no Mutual NDA cover page and standard terms");
  }

  const read = (file: string) =>
    readFile(path.join(DATASET_ROOT, catalog.directory, file), "utf8");
  const [coverPage, standardTerms] = await Promise.all([
    read(files.cover_page),
    read(files.standard_terms),
  ]);
  return { coverPage, standardTerms };
}
