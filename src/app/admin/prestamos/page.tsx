"use client";

import Link from "next/link";
import { useState } from "react";
import { useSesion } from "@/components/AuthProvider";
import { CampoDecimal, CampoDinero } from "@/components/CampoDinero";
import { Aviso, Dato, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { llamarApi } from "@/lib/api-cliente";
import { esquemaNuevoPrestamo, esquemaPagoPrestamo, mensajeError } from "@/lib/esquemas";
import { formatoFecha, formatoPesos, hoyISO, nombreMes } from "@/lib/fechas";
import { decimalATexto, leerDecimal } from "@/lib/numeros";
import { estadoPrestamo, interesesPorMes, mesesEntre, mesSiguiente, mesSugerido, normalizarPagos, sumar, type EstadoPrestamo } from "@/lib/prestamos";
import type { PagoPrestamo, Prestamo, TipoPago } from "@/lib/tipos";

type Mensaje = { tono: "ok" | "peligro"; texto: string } | null;

/** "2026-12" → "dic. 2026" */
function etiquetaMes(mes: string): string {
  return `${nombreMes(Number(mes.slice(5, 7))).slice(0, 3)}. ${mes.slice(0, 4)}`;
}

export default function Prestamos() {
  const { config, socios, prestamos, abonos, cargando, error } = useAdminData();
  const hoy = hoyISO();
  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)));
  const [verPagados, setVerPagados] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [msg, setMsg] = useState<Mensaje>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;

  const nombre = new Map(socios.map((s) => [s.id, s.nombre]));
  const pagos = normalizarPagos(abonos);
  const pagosDe = (id: string) => pagos.filter((p) => p.prestamoId === id);
  const estados = new Map(prestamos.map((p) => [p.id, estadoPrestamo(p, pagosDe(p.id), hoy)]));
  const activos = prestamos.filter((p) => p.estado === "activo");

  const capitalPrestado = sumar(activos.map((p) => ({ valor: p.monto })));
  const porCobrar = sumar(activos.map((p) => ({ valor: p.saldoCapital })));
  const interesesPend = sumar([...estados.values()].map((e) => ({ valor: e.interesPendiente })));
  const { filas, total } = interesesPorMes(pagos, anio);
  const anios = [...new Set([anio, Number(hoy.slice(0, 4)), ...pagos.map((p) => Number(p.fecha.slice(0, 4)))])].sort((a, b) => b - a);

  const lista = prestamos
    // Un préstamo con el capital saldado pero con interés pendiente sigue a la vista.
    .filter((p) => verPagados || p.estado === "activo" || estados.get(p.id)!.interesPendiente > 0)
    .sort((a, b) => b.fechaDesembolso.localeCompare(a.fechaDesembolso));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Préstamos</h1>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            Año
            <select className="input py-1.5" style={{ width: "7rem" }} value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
              {anios.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={verPagados} onChange={(e) => setVerPagados(e.target.checked)} /> Ver pagados
          </label>
          <button className="btn-primary" onClick={() => setAbierto(!abierto)}>
            {abierto ? "Cancelar" : "+ Nuevo préstamo"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato titulo="Capital prestado" valor={formatoPesos(capitalPrestado)} detalle={`${activos.length} préstamo(s) activo(s)`} />
        <Dato titulo="Por cobrar (capital)" valor={formatoPesos(porCobrar)} tono="alerta" />
        <Dato titulo={`Intereses cobrados ${anio}`} valor={formatoPesos(total)} detalle="Se reparten a fin de año" tono="ok" />
        <Dato titulo="Intereses pendientes" valor={formatoPesos(interesesPend)} tono={interesesPend ? "peligro" : "neutro"} />
      </div>

      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}
      {abierto && (
        <NuevoPrestamo
          socios={socios.filter((s) => s.activo)}
          tasaDefecto={config ? config.tasaInteresMensual * 100 : 3}
          hoy={hoy}
          onListo={(texto) => {
            setMsg({ tono: "ok", texto });
            setAbierto(false);
          }}
        />
      )}

      <section className="space-y-3">
        {lista.map((p) => (
          <TarjetaAdmin key={p.id} prestamo={p} nombre={nombre.get(p.socioId) ?? "—"} pagos={pagosDe(p.id)} estado={estados.get(p.id)!} hoy={hoy} />
        ))}
        {lista.length === 0 && <p className="text-sm text-muted">No hay préstamos {verPagados ? "" : "activos"}.</p>}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="font-semibold">Intereses cobrados mes a mes · {anio}</h2>
        <p className="mb-2 text-sm text-muted">Por fecha de pago (el dinero que entró cada mes). El acumulado es lo que se repartirá entre los socios a fin de año.</p>
        <table className="tabla">
          <thead>
            <tr>
              <th>Mes</th>
              <th className="num">Cobrado</th>
              <th className="num">Acumulado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.mes} className={f.cobrado ? "" : "text-muted"}>
                <td className="capitalize">{nombreMes(f.mes)}</td>
                <td className="num">{f.cobrado ? formatoPesos(f.cobrado) : "—"}</td>
                <td className="num">{formatoPesos(f.acumulado)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td>Total {anio}</td>
              <td className="num">{formatoPesos(total)}</td>
              <td className="num">{formatoPesos(total)}</td>
            </tr>
          </tfoot>
        </table>
      </section>
    </div>
  );
}

function NuevoPrestamo({
  socios,
  tasaDefecto,
  hoy,
  onListo,
}: {
  socios: { id: string; nombre: string }[];
  tasaDefecto: number;
  hoy: string;
  onListo: (texto: string) => void;
}) {
  const { user } = useSesion();
  // La tasa arranca con el valor real de Configuración (no es un placeholder) y se envía tal cual.
  const [form, setForm] = useState({ socioId: "", monto: null as number | null, tasa: decimalATexto(tasaDefecto), fecha: hoy, nota: "" });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    const datos = esquemaNuevoPrestamo.safeParse({
      socioId: form.socioId,
      monto: form.monto,
      tasaPct: leerDecimal(form.tasa),
      fecha: form.fecha,
      nota: form.nota,
    });
    if (!datos.success) return setError(mensajeError(datos.error));
    setEnviando(true);
    try {
      await llamarApi(user, "POST", "/api/prestamos", datos.data);
      onListo(`Préstamo de ${formatoPesos(datos.data.monto)} registrado a ${socios.find((s) => s.id === form.socioId)?.nombre}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={crear} noValidate className="card grid gap-4 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="p-socio">Socio</label>
        <select id="p-socio" className="input" value={form.socioId} onChange={(e) => setForm({ ...form, socioId: e.target.value })}>
          <option value="">Selecciona…</option>
          {socios.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="p-monto">Monto (COP)</label>
        <CampoDinero id="p-monto" placeholder="Ej. 1.500.000" value={form.monto} onChange={(monto) => setForm({ ...form, monto })} />
      </div>
      <div>
        <label className="label" htmlFor="p-tasa">Interés mensual (%)</label>
        <CampoDecimal id="p-tasa" value={form.tasa} onChange={(tasa) => setForm({ ...form, tasa })} />
        <p className="mt-1 text-xs text-muted">Por defecto el de Configuración. Acepta decimales: 2,5</p>
      </div>
      <div>
        <label className="label" htmlFor="p-fecha">Fecha de desembolso</label>
        <input id="p-fecha" type="date" className="input" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="p-nota">Nota (opcional)</label>
        <input id="p-nota" className="input" value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} />
      </div>
      {error && (
        <div className="sm:col-span-2">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <div className="sm:col-span-2">
        <button className="btn-primary" disabled={enviando}>
          {enviando ? "Guardando…" : "Registrar préstamo"}
        </button>
      </div>
    </form>
  );
}

function TarjetaAdmin({
  prestamo,
  nombre,
  pagos,
  estado: e,
  hoy,
}: {
  prestamo: Prestamo;
  nombre: string;
  pagos: PagoPrestamo[];
  estado: EstadoPrestamo;
  hoy: string;
}) {
  const [abriendo, setAbriendo] = useState(false);
  const pagadoPorMes = new Map<string, number>();
  for (const p of pagos) if (p.tipo === "interes") pagadoPorMes.set(p.mesCubre, (pagadoPorMes.get(p.mesCubre) ?? 0) + p.valor);
  const descuadre = prestamo.saldoCapital !== e.saldoCapital;

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href={`/admin/socios/${prestamo.socioId}`} className="font-medium hover:underline">
            {nombre}
          </Link>
          <p className="text-xs text-muted">
            {formatoPesos(prestamo.monto)} · {formatoFecha(prestamo.fechaDesembolso)} · {decimalATexto(prestamo.tasaMensual * 100)} % mensual
            {prestamo.nota ? ` · ${prestamo.nota}` : ""}
          </p>
        </div>
        <Etiqueta tono={prestamo.estado === "activo" ? "alerta" : "ok"}>{prestamo.estado === "activo" ? "Activo" : "Pagado"}</Etiqueta>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Cifra t="Capital pendiente" v={e.saldoCapital} />
        <Cifra t="Interés del mes" v={e.interesDelMes} detalle={e.saldoCapital ? `Próximo mes: ${formatoPesos(e.interesProximoMes)}` : undefined} />
        <Cifra t="Intereses pagados" v={e.interesPagado} />
        <Cifra t="Interés pendiente" v={e.interesPendiente} detalle={`Para saldar: ${formatoPesos(e.totalAdeudado)}`} />
      </div>

      {descuadre && (
        <Aviso tono="alerta">
          El saldo guardado ({formatoPesos(prestamo.saldoCapital)}) no coincide con la suma de los pagos de capital ({formatoPesos(e.saldoCapital)}).
          Revisa los pagos antes de registrar uno nuevo.
        </Aviso>
      )}

      {abriendo ? (
        <FormPago prestamo={prestamo} pagos={pagos} estado={e} hoy={hoy} onCerrar={() => setAbriendo(false)} />
      ) : (
        <button className="btn-secondary" onClick={() => setAbriendo(true)}>
          Registrar pago
        </button>
      )}

      {e.meses.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Interés por mes ({e.meses.length})</summary>
          <table className="tabla mt-2">
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Saldo al inicio</th>
                <th className="num">Interés</th>
                <th className="num">Pagado (mes que cubre)</th>
              </tr>
            </thead>
            <tbody>
              {[...e.meses].reverse().map((m) => {
                const pagado = pagadoPorMes.get(m.mes) ?? 0;
                return (
                  <tr key={m.mes}>
                    <td>{etiquetaMes(m.mes)}</td>
                    <td className="num">{formatoPesos(m.saldoInicio)}</td>
                    <td className="num">{formatoPesos(m.interes)}</td>
                    <td className={`num ${pagado >= m.interes ? "text-primary" : "text-danger"}`}>{formatoPesos(pagado)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      )}

      {pagos.length > 0 && <ListaPagos prestamo={prestamo} pagos={pagos} />}
    </div>
  );
}

function FormPago({
  prestamo,
  pagos,
  estado,
  hoy,
  onCerrar,
}: {
  prestamo: Prestamo;
  pagos: PagoPrestamo[];
  estado: EstadoPrestamo;
  hoy: string;
  onCerrar: () => void;
}) {
  const { user } = useSesion();
  const sugerido = mesSugerido(estado, pagos, hoy);
  const interesDe = (mes: string) => {
    const causado = estado.meses.find((m) => m.mes === mes)?.interes ?? estado.interesProximoMes;
    const pagado = sumar(pagos.filter((p) => p.tipo === "interes" && p.mesCubre === mes));
    return Math.max(0, causado - pagado) || null;
  };
  const [f, setF] = useState({ tipo: "interes" as TipoPago, valor: interesDe(sugerido), fecha: hoy, mesCubre: sugerido, nota: "" });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const meses = mesesEntre(prestamo.fechaDesembolso.slice(0, 7), mesSiguiente(hoy.slice(0, 7))).reverse();

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!user) return;
    setError(null);
    const datos = esquemaPagoPrestamo.safeParse(f);
    if (!datos.success) return setError(mensajeError(datos.error));
    if (datos.data.tipo === "capital" && datos.data.valor > prestamo.saldoCapital)
      return setError(`El abono a capital no puede superar el saldo (${formatoPesos(prestamo.saldoCapital)}).`);
    setGuardando(true);
    try {
      await llamarApi(user, "POST", `/api/prestamos/${prestamo.id}/pagos`, datos.data);
      onCerrar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="grid gap-3 rounded-lg bg-background p-3 sm:grid-cols-3">
      <div className="sm:col-span-3 flex gap-4 text-sm">
        {(["interes", "capital"] as const).map((t) => (
          <label key={t} className="flex items-center gap-2">
            <input
              type="radio"
              name={`tipo-${prestamo.id}`}
              checked={f.tipo === t}
              onChange={() => setF({ ...f, tipo: t, valor: t === "interes" ? interesDe(f.mesCubre) : null })}
            />
            {t === "interes" ? "Pago de interés" : "Abono a capital"}
          </label>
        ))}
      </div>
      <div>
        <label className="label" htmlFor={`v-${prestamo.id}`}>Valor (COP)</label>
        <CampoDinero id={`v-${prestamo.id}`} value={f.valor} onChange={(valor) => setF({ ...f, valor })} />
      </div>
      <div>
        <label className="label" htmlFor={`f-${prestamo.id}`}>Fecha del pago</label>
        <input id={`f-${prestamo.id}`} type="date" className="input" value={f.fecha} onChange={(ev) => setF({ ...f, fecha: ev.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor={`m-${prestamo.id}`}>Mes que cubre</label>
        <select
          id={`m-${prestamo.id}`}
          className="input"
          value={f.mesCubre}
          onChange={(ev) => setF({ ...f, mesCubre: ev.target.value, valor: f.tipo === "interes" ? interesDe(ev.target.value) : f.valor })}
        >
          {meses.map((m) => (
            <option key={m} value={m}>
              {etiquetaMes(m)}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor={`n-${prestamo.id}`}>Nota (opcional)</label>
        <input id={`n-${prestamo.id}`} className="input" value={f.nota} onChange={(ev) => setF({ ...f, nota: ev.target.value })} />
      </div>
      <p className="text-xs text-muted sm:col-span-3">
        {f.tipo === "interes"
          ? "El pago de interés no cambia el saldo de capital."
          : `El abono baja el saldo de ${formatoPesos(prestamo.saldoCapital)}; el interés baja desde el mes siguiente.`}
      </p>
      {error && (
        <div className="sm:col-span-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <div className="flex gap-2 sm:col-span-3">
        <button className="btn-primary" disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar pago"}
        </button>
        <button type="button" className="btn-secondary" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function ListaPagos({ prestamo, pagos }: { prestamo: Prestamo; pagos: PagoPrestamo[] }) {
  const { user } = useSesion();
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function borrar(p: PagoPrestamo) {
    if (!user) return;
    const partes = pagos.filter((x) => x.abonoId === p.abonoId);
    const detalle = partes.map((x) => `${x.tipo === "capital" ? "capital" : "interés"} ${formatoPesos(x.valor)}`).join(" y ");
    const capital = sumar(partes.filter((x) => x.tipo === "capital"));
    const aviso =
      `Última confirmación: se borrará el pago del ${formatoFecha(p.fecha)} (${detalle}).` +
      (capital ? ` El saldo de capital subirá ${formatoPesos(capital)}.` : "") +
      " No se puede deshacer.";
    if (!window.confirm(aviso)) return;
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(user, "DELETE", `/api/prestamos/${prestamo.id}/pagos/${p.abonoId}`);
      setConfirmando(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted">Pagos ({pagos.length})</summary>
      {error && <Aviso>{error}</Aviso>}
      <div className="overflow-x-auto">
        <table className="tabla mt-2">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Tipo</th>
              <th>Mes que cubre</th>
              <th className="num">Valor</th>
              <th>Nota</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {[...pagos]
              .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.tipo.localeCompare(b.tipo))
              .map((p) => (
                <tr key={p.id}>
                  <td>{formatoFecha(p.fecha)}</td>
                  <td>
                    <Etiqueta tono={p.tipo === "capital" ? "ok" : "neutro"}>{p.tipo === "capital" ? "Capital" : "Interés"}</Etiqueta>
                    {p.legado && <span className="ml-1 text-xs text-muted">(abono antiguo)</span>}
                  </td>
                  <td>{etiquetaMes(p.mesCubre)}</td>
                  <td className="num">{formatoPesos(p.valor)}</td>
                  <td className="text-muted">{p.nota || ""}</td>
                  <td className="text-right whitespace-nowrap">
                    {confirmando === p.id ? (
                      <>
                        <button className="mr-2 text-xs font-medium text-danger hover:underline" disabled={ocupado} onClick={() => borrar(p)}>
                          Sí, borrar
                        </button>
                        <button className="text-xs text-muted hover:underline" onClick={() => setConfirmando(null)}>
                          No
                        </button>
                      </>
                    ) : (
                      <button className="text-xs text-muted hover:text-danger" onClick={() => setConfirmando(p.id)}>
                        Borrar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-muted">
        Los abonos antiguos guardaban capital e interés juntos: se muestran por separado y al borrar uno se borran ambas partes.
      </p>
    </details>
  );
}

function Cifra({ t, v, detalle }: { t: string; v: number; detalle?: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{t}</p>
      <p className="tabular-nums">{formatoPesos(v)}</p>
      {detalle && <p className="text-xs text-muted">{detalle}</p>}
    </div>
  );
}
