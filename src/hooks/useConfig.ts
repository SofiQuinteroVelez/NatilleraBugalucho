"use client";

import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { ConfigNatillera } from "@/lib/tipos";
import { useDocumento } from "./useColeccion";

export const refConfig = () => doc(db, "config", "natillera");

export function useConfig() {
  return useDocumento<ConfigNatillera>(refConfig(), "config");
}
