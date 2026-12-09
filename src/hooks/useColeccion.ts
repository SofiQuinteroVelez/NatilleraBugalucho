"use client";

import { onSnapshot, type DocumentReference, type Query } from "firebase/firestore";
import { useEffect, useState } from "react";

export interface Suscripcion<T> {
  datos: T;
  cargando: boolean;
  error: string | null;
}

interface Recibido<T> {
  clave: string;
  datos: T;
  error: string | null;
}

/**
 * Escucha en tiempo real una consulta de Firestore. `clave` identifica la
 * consulta (no es comparable por referencia); mientras no llegue el primer
 * resultado para esa clave, `cargando` es true.
 */
export function useConsulta<T>(consulta: Query, clave: string, conPadre = false): Suscripcion<T[]> {
  const [recibido, setRecibido] = useState<Recibido<T[]> | null>(null);

  useEffect(
    () =>
      onSnapshot(
        consulta,
        (snap) =>
          setRecibido({
            clave,
            // conPadre: agrega `padreId`, el id del documento que contiene la subcolección
            // (útil en consultas collectionGroup, p. ej. a qué préstamo pertenece un abono).
            datos: snap.docs.map((d) => ({ id: d.id, ...(conPadre ? { padreId: d.ref.parent.parent?.id } : {}), ...d.data() }) as T),
            error: null,
          }),
        (err) => setRecibido({ clave, datos: [], error: err.message }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clave],
  );

  const vigente = recibido?.clave === clave ? recibido : null;
  return { datos: vigente?.datos ?? [], cargando: !vigente, error: vigente?.error ?? null };
}

export function useDocumento<T>(ref: DocumentReference, clave: string): Suscripcion<T | null> {
  const [recibido, setRecibido] = useState<Recibido<T | null> | null>(null);

  useEffect(
    () =>
      onSnapshot(
        ref,
        (snap) => setRecibido({ clave, datos: snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null, error: null }),
        (err) => setRecibido({ clave, datos: null, error: err.message }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clave],
  );

  const vigente = recibido?.clave === clave ? recibido : null;
  return { datos: vigente?.datos ?? null, cargando: !vigente, error: vigente?.error ?? null };
}
