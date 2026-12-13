// Copies the agreement templates into public/templates so the static site can
// fetch a document's Standard Terms when the user picks it, instead of
// embedding every template in the page. Runs before `next dev` and `next build`.
import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "..", "templates");
const target = path.join(root, "public", "templates");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
const files = (await readdir(source)).filter((f) => f.endsWith(".md") && f !== "README.md");
await Promise.all(files.map((f) => copyFile(path.join(source, f), path.join(target, f))));
console.log(`Copied ${files.length} templates to public/templates`);
