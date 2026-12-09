"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSesion } from "./AuthProvider";

type Tono = "neutro" | "ok" | "alerta" | "peligro";

const tonos: Record<Tono, string> = {
  neutro: "bg-background text-muted",
  ok: "bg-primary-soft text-primary",
  alerta: "bg-warning-soft text-warning",
  peligro: "bg-danger-soft text-danger",
};

export function Etiqueta({ tono = "neutro", children }: { tono?: Tono; children: React.ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${tonos[tono]}`}>{children}</span>;
}

export function Dato({
  titulo,
  valor,
  detalle,
  tono = "neutro",
}: {
  titulo: string;
  valor: React.ReactNode;
  detalle?: React.ReactNode;
  tono?: Tono;
}) {
  const color = { neutro: "", ok: "text-primary", alerta: "text-warning", peligro: "text-danger" }[tono];
  return (
    <div className="card">
      <p className="text-xs font-medium text-muted">{titulo}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-muted">{detalle}</p>}
    </div>
  );
}

export function Aviso({ tono = "peligro", children }: { tono?: Tono; children: React.ReactNode }) {
  return <div className={`rounded-lg px-3 py-2 text-sm ${tonos[tono]}`}>{children}</div>;
}

export function EnVivo() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
      </span>
      En vivo
    </span>
  );
}

export function Encabezado({ enlaces }: { enlaces?: { href: string; texto: string }[] }) {
  const { user, salir } = useSesion();
  const ruta = usePathname();
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center" aria-label="Natillera — inicio">
          <Image src="/logo.png" alt="Natillera" width={850} height={524} loading="eager" className="h-11 w-auto" />
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-muted sm:inline">{user?.email}</span>
          <button className="btn-secondary py-1.5" onClick={salir}>
            Salir
          </button>
        </div>
      </div>
      {enlaces && (
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2 text-sm">
          {enlaces.map((e) => {
            const activo = e.href === "/admin" ? ruta === e.href : ruta.startsWith(e.href);
            return (
              <Link
                key={e.href}
                href={e.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 ${activo ? "bg-primary-soft font-medium text-primary" : "text-muted hover:bg-background"}`}
              >
                {e.texto}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
