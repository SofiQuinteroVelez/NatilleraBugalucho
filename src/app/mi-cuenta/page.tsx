"use client";

import { AuthGuard } from "@/components/AuthGuard";
import { useSesion } from "@/components/AuthProvider";
import { ResumenSocio } from "@/components/ResumenSocio";
import { Encabezado } from "@/components/ui";

export default function MiCuenta() {
  return (
    <AuthGuard>
      <Contenido />
    </AuthGuard>
  );
}

function Contenido() {
  const { user, esAdmin } = useSesion();
  return (
    <>
      <Encabezado enlaces={esAdmin ? [{ href: "/admin", texto: "← Panel de administración" }] : undefined} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{user && <ResumenSocio socioId={user.uid} />}</main>
    </>
  );
}
