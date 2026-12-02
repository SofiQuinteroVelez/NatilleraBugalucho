"use client";

import Link from "next/link";
import { use } from "react";
import { ResumenSocio } from "@/components/ResumenSocio";

/** La administradora ve exactamente lo mismo que ve el socio. */
export default function DetalleSocio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="space-y-4">
      <Link href="/admin/socios" className="text-sm text-muted hover:underline">
        ← Socios
      </Link>
      <p className="text-xs text-muted">Vista tal como la ve el socio.</p>
      <ResumenSocio socioId={id} />
    </div>
  );
}
