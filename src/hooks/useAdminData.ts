"use client";

import { collection, collectionGroup } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Abono, Aporte, Multa, Prestamo, Rifa, Socio } from "@/lib/tipos";
import { useConsulta } from "./useColeccion";
import { useConfig } from "./useConfig";

/** Datos completos para la administradora (las reglas solo se lo permiten a ella). */
export function useAdminData() {
  const config = useConfig();
  const socios = useConsulta<Socio>(collection(db, "socios"), "admin-socios");
  const aportes = useConsulta<Aporte>(collection(db, "aportes"), "admin-aportes");
  const multas = useConsulta<Multa>(collection(db, "multas"), "admin-multas");
  const prestamos = useConsulta<Prestamo>(collection(db, "prestamos"), "admin-prestamos");
  const abonosCrudos = useConsulta<Abono & { padreId?: string }>(collectionGroup(db, "abonos"), "admin-abonos", true);
  const abonos = { ...abonosCrudos, datos: abonosCrudos.datos.map((a) => ({ ...a, prestamoId: a.prestamoId ?? a.padreId })) };
  const rifas = useConsulta<Rifa>(collection(db, "rifas"), "admin-rifas");

  const sociosOrdenados = [...socios.datos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return {
    config: config.datos,
    socios: sociosOrdenados,
    aportes: aportes.datos,
    multas: multas.datos,
    prestamos: prestamos.datos,
    abonos: abonos.datos,
    rifas: rifas.datos,
    cargando:
      config.cargando || socios.cargando || aportes.cargando || multas.cargando || prestamos.cargando || abonos.cargando || rifas.cargando,
    error: config.error || socios.error || aportes.error || multas.error || prestamos.error || abonos.error || rifas.error,
  };
}
