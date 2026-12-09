"use client";

import { formatoPesos } from "@/lib/fechas";
import { CampoDinero } from "./CampoDinero";
import { calcularPozo, premioYReserva } from "@/lib/rifas";

export type FilasAportes = Record<string, { marcado: boolean; valor: number | null }>;

/** Convierte las casillas marcadas en la lista que espera el servidor. */
export function aParticipantes(filas: FilasAportes) {
  return Object.entries(filas)
    .filter(([, f]) => f.marcado)
    // Vacío → NaN: zod lo rechaza con "El valor debe ser un número entero de pesos".
    .map(([socioId, f]) => ({ socioId, valor: f.valor ?? Number.NaN }));
}

/**
 * Casillas con los socios y el valor que aportó cada uno. Muestra en vivo
 * el pozo, el premio y la reserva con las mismas funciones que usa el servidor.
 */
export function EditorAportes({
  socios,
  filas,
  onChange,
  porcentajePremio,
}: {
  socios: { id: string; nombre: string }[];
  filas: FilasAportes;
  onChange: (f: FilasAportes) => void;
  porcentajePremio: number;
}) {
  const participantes = aParticipantes(filas).map((p) => ({ ...p, valor: Number.isFinite(p.valor) && p.valor > 0 ? p.valor : 0 }));
  const { pozo, premio, reserva } = premioYReserva(calcularPozo(participantes), porcentajePremio);
  const marcados = participantes.length;
  const cambiar = (id: string, cambio: Partial<FilasAportes[string]>) =>
    onChange({ ...filas, [id]: { ...(filas[id] ?? { marcado: false, valor: 0 }), ...cambio } });
  const todos = socios.length > 0 && socios.every((s) => filas[s.id]?.marcado);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            checked={todos}
            onChange={(e) => onChange(Object.fromEntries(socios.map((s) => [s.id, { ...(filas[s.id] ?? { valor: 0 }), marcado: e.target.checked }])))}
          />
          Participantes ({marcados})
        </label>
        <span className="text-xs text-muted">Pon 0 si participó pero no pagó este mes.</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {socios.map((s) => {
          const f = filas[s.id] ?? { marcado: false, valor: 0 };
          return (
            <li key={s.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5">
              <input type="checkbox" checked={f.marcado} onChange={(e) => cambiar(s.id, { marcado: e.target.checked })} aria-label={`Participa ${s.nombre}`} />
              <span className={`flex-1 truncate text-sm ${f.marcado ? "" : "text-muted line-through"}`}>{s.nombre}</span>
              <div className="w-28 shrink-0">
                <CampoDinero
                  className="input py-1 text-right"
                  value={f.valor}
                  disabled={!f.marcado}
                  onChange={(valor) => cambiar(s.id, { valor })}
                  aria-label={`Aporte de ${s.nombre}`}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-3 gap-2 rounded-lg bg-background p-3 text-center text-sm">
        <div>
          <p className="text-xs text-muted">Pozo</p>
          <p className="font-semibold tabular-nums">{formatoPesos(pozo)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Premio ({porcentajePremio} %)</p>
          <p className="font-semibold tabular-nums text-primary">{formatoPesos(premio)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Reserva</p>
          <p className="font-semibold tabular-nums">{formatoPesos(reserva)}</p>
        </div>
      </div>
    </div>
  );
}
