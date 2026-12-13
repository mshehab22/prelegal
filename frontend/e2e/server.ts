import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import os from "node:os";
import path from "node:path";

/**
 * Serves the static export (out/) through the real FastAPI backend on a spare
 * port, so the browser tests cover the same server the Docker image runs.
 */
export const PORT = 3210;

let server: ChildProcess | undefined;

export async function setup() {
  const backendDir = path.join(process.cwd(), "..", "backend");
  server = spawn(
    process.env.UV ?? "uv",
    ["run", "uvicorn", "app.main:app", "--port", String(PORT)],
    {
      cwd: backendDir,
      stdio: "ignore",
      env: {
        ...process.env,
        PRELEGAL_STATIC_DIR: path.join(process.cwd(), "out"),
        PRELEGAL_DB_PATH: path.join(os.tmpdir(), "prelegal-e2e.db"),
      },
    },
  );

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await teardown();
  throw new Error(
    `The backend did not serve the site on port ${PORT}. Run "npm run build" first, ` +
      `and check that uv is on PATH (or set UV to its full path).`,
  );
}

export async function teardown() {
  if (!server?.pid) return;
  if (process.platform === "win32") {
    // Kill only the process tree we started (uv and its uvicorn child).
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    server.kill();
  }
  server = undefined;
}
