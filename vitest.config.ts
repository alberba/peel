import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    globals: true,
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      enabled: true,
      include: ["src/lib/**/*.ts"],
      exclude: ["**/*.d.ts", "src/lib/server/github-api.ts", "src/lib/server/github-oauth.ts"],
      reporter: ["text", "html"],
      all: true,
    },
  },
});
