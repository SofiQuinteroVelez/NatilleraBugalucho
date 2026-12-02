"use client";

import { collection } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Aporte, Multa, Prestamo, Socio } from "@/lib/tipos";
import { useConsulta } from "./useColeccion";
import { useConfig } from "./useConfig";

/** Datos completos para la administradora (las reglas solo se lo permiten a ella). */
export function useAdminData() {
  const config = useConfig();
  const socios = useConsulta<Socio>(collection(db, "socios"), "admin-socios");
  const aportes = useConsulta<Aporte>(collection(db, "aportes"), "admin-aportes");
  const multas = useConsulta<Multa>(collection(db, "multas"), "admin-multas");
  const prestamos = useConsulta<Prestamo>(collection(db, "prestamos"), "admin-prestamos");

  const sociosOrdenados = [...socios.datos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return {
    config: config.datos,
    socios: sociosOrdenados,
    aportes: aportes.datos,
    multas: multas.datos,
    prestamos: prestamos.datos,
    cargando: config.cargando || socios.cargando || aportes.cargando || multas.cargando || prestamos.cargando,
    error: config.error || socios.error || aportes.error || multas.error || prestamos.error,
  };
}
