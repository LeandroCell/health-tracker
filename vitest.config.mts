import { defineConfig } from "vitest/config";

export default defineConfig({
  // „server-only“ löst sonst nur Next.js auf. Tests laufen ohnehin auf dem Server.
  resolve: { alias: { "server-only": "next/dist/compiled/server-only/empty.js" } },
  test: { include: ["**/*.test.ts"], exclude: ["node_modules/**", ".next/**"] },
});
