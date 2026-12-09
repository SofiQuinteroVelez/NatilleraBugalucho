"use client";

import { collection, query, where } from "firebase/firestore";
import { useState } from "react";
import { useSesion } from "@/components/AuthProvider";
import { aParticipantes, EditorAportes, type FilasAportes } from "@/components/EditorAportes";
import { Aviso, Dato, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { useConsulta } from "@/hooks/useColeccion";
import { llamarApi } from "@/lib/api-cliente";
import { esquemaAccionRifa, esquemaGanador, esquemaNuevaRifa, mensajeError } from "@/lib/esquemas";
import { db } from "@/lib/firebase";
import { formatoFecha, formatoPesos, hoyISO, MESES, nombreMes, ultimoSabado } from "@/lib/fechas";
import { idRifa, parametrosRifa, premioYReserva, quienesPagaron, repartoFinDeAnio, resumenAnual } from "@/lib/rifas";
import type { Rifa, RifaParticipante, Socio } from "@/lib/tipos";

type Mensaje = { tono: "ok" | "peligro"; texto: string } | null;

export default function Rifas() {
  const { config, socios, rifas, cargando, error } = useAdminData();
  const hoy = hoyISO();
  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)));
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const participantes = useConsulta<RifaParticipante>(
    query(collection(db, "rifa_participantes"), where("anio", "==", anio)),
    `admin-rifa-part-${anio}`,
  );

  if (error || participantes.error) return <Aviso>{error || participantes.error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;

  const params = parametrosRifa(config);
  const nombre = new Map(socios.map((s) => [s.id, s.nombre]));
  const { filas, totales } = resumenAnual(rifas, anio);
  const partesDe = (rifaId: string) => participantes.datos.filter((p) => p.rifaId === rifaId);
  const rifaSel = filas.find((f) => f.rifa.id === seleccionada)?.rifa ?? null;
  const anios = [...new Set([anio, Number(hoy.slice(0, 4)), ...rifas.map((r) => r.anio)])].sort((a, b) => b - a);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Polla</h1>
          <p className="text-sm text-muted">
            El último sábado de cada mes. Cada participante aporta {formatoPesos(params.valorBoleta)}; el {params.porcentajePremio} % del pozo
            es para el ganador y el resto va a la reserva de fin de año.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          Año
          <select
            className="input py-1.5"
            style={{ width: "7rem" }}
            value={anio}
            onChange={(e) => {
              setAnio(Number(e.target.value));
              setSeleccionada(null);
            }}
          >
            {anios.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
      </div>

      <NuevaRifa socios={socios} rifas={rifas} params={params} hoy={hoy} onCreada={(id, a) => {
        setAnio(a);
        setSeleccionada(id);
      }} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato titulo={`Pozo ${anio}`} valor={formatoPesos(totales.pozo)} detalle={`${filas.length} polla(s)`} />
        <Dato titulo="Premios" valor={formatoPesos(totales.premio)} />
        <Dato titulo="Reserva acumulada" valor={formatoPesos(totales.reserva)} tono="ok" />
        <Dato
          titulo="Premios por pagar"
          valor={formatoPesos(filas.filter((f) => !f.rifa.premioPagado).reduce((t, f) => t + f.premio, 0))}
          tono="alerta"
        />
      </div>

      <section className="card overflow-x-auto">
        <h2 className="mb-2 font-semibold">Mes a mes {anio}</h2>
        {filas.length === 0 ? (
          <p className="text-sm text-muted">Aún no hay pollas en {anio}.</p>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Participantes</th>
                <th className="num">Pozo</th>
                <th className="num">Premio</th>
                <th>Ganador</th>
                <th className="num">Reserva</th>
                <th className="num">Reserva acumulada</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.rifa.id} className={f.rifa.id === seleccionada ? "bg-primary-soft/40" : undefined}>
                  <td>
                    <span className="font-medium capitalize">{nombreMes(f.rifa.mes)}</span>
                    <span className="block text-xs text-muted">{formatoFecha(f.rifa.fecha)}</span>
                  </td>
                  <td className="num">{f.rifa.numParticipantes}</td>
                  <td className="num">{formatoPesos(f.pozo)}</td>
                  <td className="num">{formatoPesos(f.premio)}</td>
                  <td>
                    {f.rifa.ganadorSocioId ? (
                      <>
                        {nombre.get(f.rifa.ganadorSocioId) ?? "—"}{" "}
                        <Etiqueta tono={f.rifa.premioPagado ? "ok" : "alerta"}>{f.rifa.premioPagado ? "Pagado" : "Por pagar"}</Etiqueta>
                      </>
                    ) : (
                      <span className="text-muted">Sin elegir</span>
                    )}
                  </td>
                  <td className="num">{formatoPesos(f.reserva)}</td>
                  <td className="num">{formatoPesos(f.reservaAcumulada)}</td>
                  <td className="text-right">
                    <button className="btn-secondary py-1" onClick={() => setSeleccionada(f.rifa.id === seleccionada ? null : f.rifa.id)}>
                      {f.rifa.id === seleccionada ? "Cerrar" : "Gestionar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td>Total</td>
                <td className="num">{totales.participantes}</td>
                <td className="num">{formatoPesos(totales.pozo)}</td>
                <td className="num">{formatoPesos(totales.premio)}</td>
                <td></td>
                <td className="num">{formatoPesos(totales.reserva)}</td>
                <td className="num">{formatoPesos(totales.reserva)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {rifaSel && (
        <GestionRifa
          key={rifaSel.id}
          rifa={rifaSel}
          participantes={partesDe(rifaSel.id)}
          socios={socios}
          onBorrada={() => setSeleccionada(null)}
        />
      )}

      <RepartoFinDeAnio anio={anio} reserva={totales.reserva} participantes={participantes.datos} nombre={nombre} hoy={hoy} />
    </div>
  );
}

function filasIniciales(socios: Socio[], valor: number): FilasAportes {
  return Object.fromEntries(socios.filter((s) => s.activo).map((s) => [s.id, { marcado: true, valor }]));
}

function NuevaRifa({
  socios,
  rifas,
  params,
  hoy,
  onCreada,
}: {
  socios: Socio[];
  rifas: Rifa[];
  params: { valorBoleta: number; porcentajePremio: number };
  hoy: string;
  onCreada: (id: string, anio: number) => void;
}) {
  const { user } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoy.slice(5, 7)));
  const [fecha, setFecha] = useState(ultimoSabado(anio, mes));
  const [filas, setFilas] = useState<FilasAportes>(() => filasIniciales(socios, params.valorBoleta));
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<Mensaje>(null);

  const activos = socios.filter((s) => s.activo);
  const yaExiste = rifas.some((r) => r.id === idRifa(anio, mes));

  function cambiarMes(a: number, m: number) {
    setAnio(a);
    setMes(m);
    if (a >= 2000 && a <= 2100) setFecha(ultimoSabado(a, m));
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setMsg(null);
    const datos = esquemaNuevaRifa.safeParse({ anio, mes, fecha, participantes: aParticipantes(filas) });
    if (!datos.success) return setMsg({ tono: "peligro", texto: mensajeError(datos.error) });
    setEnviando(true);
    try {
      const { id } = await llamarApi(user, "POST", "/api/rifas", datos.data);
      setMsg({ tono: "ok", texto: `Polla de ${nombreMes(mes)} creada. Ahora puedes elegir el ganador.` });
      setAbierto(false);
      setFilas(filasIniciales(socios, params.valorBoleta));
      onCreada(id, anio);
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button className="btn-primary" onClick={() => setAbierto(!abierto)}>
          {abierto ? "Cancelar" : "+ Nueva polla"}
        </button>
      </div>
      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}
      {abierto && (
        <form onSubmit={crear} noValidate className="card space-y-4">
          <h2 className="font-semibold">Nueva polla</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Mes</label>
              <select className="input capitalize" value={mes} onChange={(e) => cambiarMes(anio, Number(e.target.value))}>
                {MESES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Año</label>
              <input type="number" className="input" value={anio} onChange={(e) => cambiarMes(Number(e.target.value), mes)} />
            </div>
            <div>
              <label className="label">Fecha (último sábado)</label>
              <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
          </div>
          {yaExiste && <Aviso tono="alerta">Ya hay una polla de {nombreMes(mes)} {anio}. Edítala desde la tabla.</Aviso>}
          {activos.length === 0 ? (
            <p className="text-sm text-muted">No hay socios activos.</p>
          ) : (
            <EditorAportes socios={activos} filas={filas} onChange={setFilas} porcentajePremio={params.porcentajePremio} />
          )}
          <button className="btn-primary" disabled={enviando || yaExiste}>
            {enviando ? "Guardando…" : "Crear polla"}
          </button>
        </form>
      )}
    </div>
  );
}

function GestionRifa({
  rifa,
  participantes,
  socios,
  onBorrada,
}: {
  rifa: Rifa;
  participantes: RifaParticipante[];
  socios: Socio[];
  onBorrada: () => void;
}) {
  const { user } = useSesion();
  const [msg, setMsg] = useState<Mensaje>(null);
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [fecha, setFecha] = useState(rifa.fecha);
  const [filas, setFilas] = useState<FilasAportes>({});

  const nombre = new Map(socios.map((s) => [s.id, s.nombre]));
  const pagaron = quienesPagaron(participantes);
  const { premio, reserva } = premioYReserva(rifa.pozo, rifa.porcentajePremio);
  // Para editar: los socios activos más cualquiera que ya participó (aunque esté inactivo).
  const editables = socios.filter((s) => s.activo || participantes.some((p) => p.socioId === s.id));

  async function ejecutar(cuerpo: unknown, ok: string, despues?: () => void) {
    if (!user) return;
    setMsg(null);
    const datos = esquemaAccionRifa.safeParse(cuerpo);
    if (!datos.success) return setMsg({ tono: "peligro", texto: mensajeError(datos.error) });
    setOcupado(true);
    try {
      await llamarApi(user, "PATCH", `/api/rifas/${rifa.id}`, datos.data);
      setMsg({ tono: "ok", texto: ok });
      despues?.();
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  function elegirGanador(id: string) {
    if (id) {
      const ok = esquemaGanador(participantes).safeParse(id);
      if (!ok.success) return setMsg({ tono: "peligro", texto: mensajeError(ok.error) });
    }
    ejecutar({ accion: "ganador", ganadorSocioId: id || null }, id ? `Ganador: ${nombre.get(id)}.` : "Ganador quitado.");
  }

  function abrirEdicion() {
    setFilas(
      Object.fromEntries(
        editables.map((s) => {
          const p = participantes.find((x) => x.socioId === s.id);
          return [s.id, { marcado: !!p, valor: p?.valor ?? rifa.valorBoleta }];
        }),
      ),
    );
    setFecha(rifa.fecha);
    setEditando(true);
  }

  async function borrar() {
    if (!user) return;
    if (!window.confirm(`Última confirmación: se borrará la polla de ${nombreMes(rifa.mes)} ${rifa.anio} y todos sus aportes. No se puede deshacer.`))
      return;
    setOcupado(true);
    try {
      await llamarApi(user, "DELETE", `/api/rifas/${rifa.id}`);
      onBorrada();
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
      setOcupado(false);
    }
  }

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold capitalize">
          Polla de {nombreMes(rifa.mes)} {rifa.anio}
        </h2>
        <p className="text-sm text-muted">
          {formatoFecha(rifa.fecha)} · Pozo {formatoPesos(rifa.pozo)} · Premio {formatoPesos(premio)} · Reserva {formatoPesos(reserva)}
        </p>
      </div>
      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Ganador (solo quienes pagaron)</label>
          <select
            className="input"
            value={rifa.ganadorSocioId ?? ""}
            disabled={ocupado || rifa.premioPagado}
            onChange={(e) => elegirGanador(e.target.value)}
          >
            <option value="">— Sin elegir —</option>
            {pagaron.map((id) => (
              <option key={id} value={id}>
                {nombre.get(id) ?? id}
              </option>
            ))}
          </select>
          {rifa.premioPagado && <p className="mt-1 text-xs text-muted">Desmarca “premio pagado” para cambiar el ganador.</p>}
        </div>
        <div>
          <span className="label">Premio de {formatoPesos(premio)}</span>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rifa.premioPagado}
              disabled={ocupado || !rifa.ganadorSocioId}
              onChange={(e) =>
                ejecutar({ accion: "premioPagado", pagado: e.target.checked }, e.target.checked ? "Premio marcado como pagado." : "Premio marcado como pendiente.")
              }
            />
            Premio pagado{rifa.fechaPagoPremio ? ` el ${formatoFecha(rifa.fechaPagoPremio)}` : ""}
          </label>
          {!rifa.ganadorSocioId && <p className="mt-1 text-xs text-muted">Primero elige el ganador.</p>}
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Aportes ({participantes.length} participantes)</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-3">
          {[...participantes]
            .sort((a, b) => (nombre.get(a.socioId) ?? "").localeCompare(nombre.get(b.socioId) ?? "", "es"))
            .map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <span>{nombre.get(p.socioId) ?? "—"}</span>
                <span className={`tabular-nums ${p.valor === 0 ? "text-danger" : ""}`}>{formatoPesos(p.valor)}</span>
              </li>
            ))}
        </ul>
      </details>

      {editando ? (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <div className="max-w-xs">
            <label className="label">Fecha</label>
            <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </div>
          <EditorAportes socios={editables} filas={filas} onChange={setFilas} porcentajePremio={rifa.porcentajePremio} />
          <div className="flex gap-2">
            <button
              className="btn-primary"
              disabled={ocupado}
              onClick={() =>
                ejecutar({ accion: "aportes", fecha, participantes: aParticipantes(filas) }, "Aportes actualizados.", () => setEditando(false))
              }
            >
              Guardar aportes
            </button>
            <button className="btn-secondary" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-secondary" disabled={ocupado || rifa.premioPagado} onClick={abrirEdicion}>
            Editar aportes
          </button>
          {rifa.premioPagado && <span className="text-xs text-muted">Para editar aportes, desmarca primero el premio pagado.</span>}
          <span className="flex-1" />
          {confirmarBorrado ? (
            <>
              <span className="text-sm text-danger">¿Borrar esta polla y sus aportes?</span>
              <button className="btn-secondary border-danger text-danger" disabled={ocupado} onClick={borrar}>
                Sí, borrar
              </button>
              <button className="btn-secondary" onClick={() => setConfirmarBorrado(false)}>
                No
              </button>
            </>
          ) : (
            <button className="text-sm text-muted hover:text-danger" onClick={() => setConfirmarBorrado(true)}>
              Borrar polla
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function RepartoFinDeAnio({
  anio,
  reserva,
  participantes,
  nombre,
  hoy,
}: {
  anio: number;
  reserva: number;
  participantes: RifaParticipante[];
  nombre: Map<string, string>;
  hoy: string;
}) {
  const partes = repartoFinDeAnio(reserva, participantes).sort((a, b) =>
    (nombre.get(a.socioId) ?? "").localeCompare(nombre.get(b.socioId) ?? "", "es"),
  );
  const totalAportado = partes.reduce((t, p) => t + p.aportado, 0);
  const terminado = hoy > `${anio}-12-31`;

  return (
    <section className="card overflow-x-auto">
      <h2 className="font-semibold">Reparto de fin de año {anio}</h2>
      <p className="mb-3 text-sm text-muted">
        La reserva acumulada ({formatoPesos(reserva)}) se reparte en proporción a lo que cada socio aportó a las pollas del año; si todos pagaron
        siempre, queda en partes iguales.{" "}
        {terminado ? "" : <strong>Es una proyección: cambia con cada polla hasta que termine el año.</strong>}
      </p>
      {partes.length === 0 ? (
        <p className="text-sm text-muted">Aún no hay aportes a la polla en {anio}.</p>
      ) : (
        <table className="tabla">
          <thead>
            <tr>
              <th>Socio</th>
              <th className="num">Aportó a la polla</th>
              <th className="num">% del total</th>
              <th className="num">Parte de la reserva (a entregar)</th>
            </tr>
          </thead>
          <tbody>
            {partes.map((p) => (
              <tr key={p.socioId}>
                <td className="font-medium">{nombre.get(p.socioId) ?? "—"}</td>
                <td className="num">{formatoPesos(p.aportado)}</td>
                <td className="num">{totalAportado ? ((p.aportado / totalAportado) * 100).toFixed(1) : "0"} %</td>
                <td className="num">{formatoPesos(p.parte)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td>Total</td>
              <td className="num">{formatoPesos(totalAportado)}</td>
              <td className="num">100 %</td>
              <td className="num">{formatoPesos(partes.reduce((t, p) => t + p.parte, 0))}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
