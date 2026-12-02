"use client";

import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import { useState } from "react";
import { Aviso, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { totalMultasPendientes } from "@/lib/calculos";
import { db } from "@/lib/firebase";
import { formatoFecha, formatoPesos, hoyISO } from "@/lib/fechas";

export default function Multas() {
  const { socios, multas, cargando, error } = useAdminData();
  const [verPagadas, setVerPagadas] = useState(false);

  if (error) return <Aviso>{error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;

  const nombre = new Map(socios.map((s) => [s.id, s.nombre]));
  const lista = multas
    .filter((m) => verPagadas || !m.pagada)
    .sort((a, b) => b.fechaSabado.localeCompare(a.fechaSabado) || (nombre.get(a.socioId) ?? "").localeCompare(nombre.get(b.socioId) ?? ""));

  const marcar = (id: string, pagada: boolean) =>
    updateDoc(doc(db, "multas", id), { pagada, fechaPago: pagada ? hoyISO() : null });

  const eliminar = (id: string) => {
    if (confirm("¿Eliminar (perdonar) esta multa?")) deleteDoc(doc(db, "multas", id));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Multas</h1>
          <p className="text-sm text-muted">
            Por cobrar: <strong>{formatoPesos(totalMultasPendientes(multas))}</strong>. Se generan desde “Aportes del sábado”.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={verPagadas} onChange={(e) => setVerPagadas(e.target.checked)} /> Ver pagadas
        </label>
      </div>
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="tabla">
          <thead>
            <tr>
              <th>Socio</th>
              <th>Sábado</th>
              <th className="num">Valor</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((m) => (
              <tr key={m.id}>
                <td className="font-medium">{nombre.get(m.socioId) ?? "—"}</td>
                <td>{formatoFecha(m.fechaSabado)}</td>
                <td className="num">{formatoPesos(m.valor)}</td>
                <td>
                  <Etiqueta tono={m.pagada ? "ok" : "alerta"}>
                    {m.pagada ? `Pagada${m.fechaPago ? " " + formatoFecha(m.fechaPago) : ""}` : "Pendiente"}
                  </Etiqueta>
                </td>
                <td className="space-x-3 text-right whitespace-nowrap">
                  {m.pagada ? (
                    <button className="text-xs text-muted hover:underline" onClick={() => marcar(m.id, false)}>
                      Deshacer
                    </button>
                  ) : (
                    <>
                      <button className="btn-primary py-1" onClick={() => marcar(m.id, true)}>
                        Marcar pagada
                      </button>
                      <button className="text-xs text-muted hover:text-danger" onClick={() => eliminar(m.id)}>
                        Perdonar
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr>
                <td colSpan={5} className="text-muted">
                  No hay multas {verPagadas ? "" : "pendientes"}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
