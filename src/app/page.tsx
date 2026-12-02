"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSesion } from "@/components/AuthProvider";

export default function Inicio() {
  const { user, esAdmin, cargando } = useSesion();
  const router = useRouter();

  useEffect(() => {
    if (cargando) return;
    router.replace(!user ? "/login" : esAdmin ? "/admin" : "/mi-cuenta");
  }, [cargando, user, esAdmin, router]);

  return <div className="flex flex-1 items-center justify-center p-10 text-sm text-muted">Cargando…</div>;
}
