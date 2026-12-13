import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["e2e/**/*.e2e.ts"],
    globalSetup: ["e2e/server.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // One browser, one server: run the files in order.
    fileParallelism: false,
  },
});
