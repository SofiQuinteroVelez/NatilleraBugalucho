"use client";

import { AuthGuard } from "./AuthGuard";
import { Encabezado } from "./ui";

const enlaces = [
  { href: "/admin", texto: "Resumen" },
  { href: "/admin/aportes", texto: "Aportes del sábado" },
  { href: "/admin/socios", texto: "Socios" },
  { href: "/admin/prestamos", texto: "Préstamos" },
  { href: "/admin/multas", texto: "Multas" },
  { href: "/admin/pollas", texto: "Polla" },
  { href: "/admin/config", texto: "Configuración" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard soloAdmin>
      <Encabezado enlaces={enlaces} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </AuthGuard>
  );
}
