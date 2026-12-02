import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // firebase-admin está en la lista de paquetes externos de Next; en Vercel su
  // dependencia jose (solo ESM) falla con require(). Empaquetarlo lo evita.
  transpilePackages: ["firebase-admin"],
  cacheComponents: true,
  partialPrefetching: true,
  // Las pantallas se autentican y cargan datos en el navegador (Firebase en
  // tiempo real), así que solo se validan los segmentos que declaren `instant`.
  experimental: {
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
