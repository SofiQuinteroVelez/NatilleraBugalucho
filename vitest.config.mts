import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Los tests de reglas necesitan el emulador; se corren con npm run test:reglas
    exclude: process.env.FIRESTORE_EMULATOR_HOST ? [] : ["tests/reglas.test.ts"],
    testTimeout: 20000,
  },
});
