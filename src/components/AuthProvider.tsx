"use client";

import { onIdTokenChanged, signOut, type User } from "firebase/auth";
import { createContext, useContext, useEffect, useState } from "react";
import { auth } from "@/lib/firebase";

interface Sesion {
  user: User | null;
  esAdmin: boolean;
  cargando: boolean;
  salir: () => Promise<void>;
}

const SesionContext = createContext<Sesion>({
  user: null,
  esAdmin: false,
  cargando: true,
  salir: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState({ user: null as User | null, esAdmin: false, cargando: true });

  useEffect(
    () =>
      onIdTokenChanged(auth, async (user) => {
        const esAdmin = user ? (await user.getIdTokenResult()).claims.admin === true : false;
        setEstado({ user, esAdmin, cargando: false });
      }),
    [],
  );

  return (
    <SesionContext.Provider value={{ ...estado, salir: () => signOut(auth) }}>{children}</SesionContext.Provider>
  );
}

export const useSesion = () => useContext(SesionContext);
