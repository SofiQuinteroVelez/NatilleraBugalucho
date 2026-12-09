"use client";

import { collection, query, where } from "firebase/firestore";
import { useConsulta } from "@/hooks/useColeccion";
import { db } from "@/lib/firebase";
import { formatoFecha, formatoPesos, nombreMes } from "@/lib/fechas";
import { parteEstimada, premioYReserva, resumenAnual } from "@/lib/rifas";
import type { Rifa, RifaParticipante } from "@/lib/tipos";
import { Aviso, Etiqueta } from "./ui";

/**
 * Rifas del año vistas por un socio. Lee los totales de cada rifa (pozo del
 * grupo) y SOLO sus propios aportes: la consulta filtra por su socioId, que es
 * lo que exigen las reglas de Firestore. Nunca ve lo que aportaron los demás.
 */
export function TarjetaRifas({ socioId, anio }: { socioId: string; anio: number }) {
  const rifas = useConsulta<Rifa>(query(collection(db, "rifas"), where("anio", "==", anio)), `rifas-${anio}`);
  const mios = useConsulta<RifaParticipante>(
    query(collection(db, "rifa_participantes"), where("socioId", "==", socioId), where("anio", "==", anio)),
    `rifa-mia-${socioId}-${anio}`,
  );

  if (rifas.error || mios.error) return <Aviso>No se pudo cargar la polla: {rifas.error || mios.error}</Aviso>;
  if (rifas.cargando || mios.cargando) return null;

  const { filas, totales } = resumenAnual(rifas.datos, anio);
  const miAporte = new Map(mios.datos.map((p) => [p.rifaId, p.valor]));
  const aportado = mios.datos.reduce((t, p) => t + p.valor, 0);
  const miParte = parteEstimada(totales.reserva, aportado, totales.pozo);
  const ganadas = filas.filter((f) => f.rifa.ganadorSocioId === socioId);

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Polla {anio}</h2>
        <p className="text-xs text-muted">El último sábado de cada mes</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium text-muted">Has aportado a la polla</p>
          <p className="text-xl font-semibold tabular-nums">{formatoPesos(aportado)}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted">Tu parte estimada de la reserva</p>
          <p className="text-xl font-semibold tabular-nums text-primary">{formatoPesos(miParte)}</p>
          <p className="text-xs text-muted">De {formatoPesos(totales.reserva)} acumulados. Proyección hasta fin de año.</p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted">Pollas ganadas</p>
          {ganadas.length === 0 ? (
            <p className="text-xl font-semibold">Ninguna aún</p>
          ) : (
            <ul className="space-y-1">
              {ganadas.map((f) => (
                <li key={f.rifa.id} className="text-sm">
                  <span className="font-semibold capitalize">{nombreMes(f.rifa.mes)}</span>: {formatoPesos(f.premio)}{" "}
                  <Etiqueta tono={f.rifa.premioPagado ? "ok" : "alerta"}>{f.rifa.premioPagado ? "Premio pagado" : "Premio por pagar"}</Etiqueta>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {filas.length === 0 ? (
        <p className="text-sm text-muted">Aún no hay pollas este año.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Pozo del grupo</th>
                <th className="num">Tu aporte</th>
                <th>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {[...filas].reverse().map((f) => {
                const valor = miAporte.get(f.rifa.id);
                const gano = f.rifa.ganadorSocioId === socioId;
                return (
                  <tr key={f.rifa.id}>
                    <td>
                      <span className="capitalize">{nombreMes(f.rifa.mes)}</span>
                      <span className="block text-xs text-muted">{formatoFecha(f.rifa.fecha)}</span>
                    </td>
                    <td className="num">{formatoPesos(f.rifa.pozo)}</td>
                    <td className="num">{valor === undefined ? "—" : formatoPesos(valor)}</td>
                    <td>
                      {gano ? (
                        <Etiqueta tono="ok">¡Ganaste {formatoPesos(premioYReserva(f.rifa.pozo, f.rifa.porcentajePremio).premio)}!</Etiqueta>
                      ) : valor === undefined ? (
                        <Etiqueta>No participaste</Etiqueta>
                      ) : valor === 0 ? (
                        <Etiqueta tono="alerta">Participaste sin pagar</Etiqueta>
                      ) : (
                        <Etiqueta>Participaste</Etiqueta>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
