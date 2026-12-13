import { defineConfig } from "vitest/config";

// Unit tests only; the browser tests in e2e/ have their own config.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});
