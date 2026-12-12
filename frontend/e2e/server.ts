import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

/** Starts the production build on a spare port for the browser tests. */
export const PORT = 3210;

let server: ChildProcess | undefined;

export async function setup() {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    stdio: "ignore",
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://localhost:${PORT}`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`next start did not answer on port ${PORT}. Run "npm run build" first.`);
}

export async function teardown() {
  server?.kill();
}
