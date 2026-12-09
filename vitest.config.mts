import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // Los tests de reglas necesitan el emulador; se corren con npm run test:reglas
    exclude: process.env.FIRESTORE_EMULATOR_HOST ? [] : ["tests/reglas.test.ts"],
    testTimeout: 20000,
  },
});
