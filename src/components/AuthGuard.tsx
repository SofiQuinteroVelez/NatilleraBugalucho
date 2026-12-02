"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSesion } from "./AuthProvider";

/** Protege una sección: exige sesión, y si `soloAdmin`, que sea la administradora. */
export function AuthGuard({ soloAdmin = false, children }: { soloAdmin?: boolean; children: React.ReactNode }) {
  const { user, esAdmin, cargando } = useSesion();
  const router = useRouter();
  const permitido = !!user && (!soloAdmin || esAdmin);

  useEffect(() => {
    if (cargando) return;
    if (!user) router.replace("/login");
    else if (soloAdmin && !esAdmin) router.replace("/mi-cuenta");
  }, [cargando, user, esAdmin, soloAdmin, router]);

  if (cargando || !permitido) {
    return <div className="flex flex-1 items-center justify-center p-10 text-sm text-muted">Cargando…</div>;
  }
  return <>{children}</>;
}
