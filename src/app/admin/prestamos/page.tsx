"use client";

import { addDoc, collection, doc, runTransaction, serverTimestamp } from "firebase/firestore";
import Link from "next/link";
import { useState } from "react";
import { useSesion } from "@/components/AuthProvider";
import { Aviso, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { useConsulta } from "@/hooks/useColeccion";
import { estadoPrestamo } from "@/lib/calculos";
import { db } from "@/lib/firebase";
import { formatoFecha, formatoPesos, hoyISO } from "@/lib/fechas";
import type { Abono, Prestamo } from "@/lib/tipos";

export default function Prestamos() {
  const { config, socios, prestamos, cargando, error } = useAdminData();
  const [abierto, setAbierto] = useState(false);
  const [verPagados, setVerPagados] = useState(false);
  const [form, setForm] = useState({ socioId: "", monto: "", tasaPct: "", fecha: hoyISO(), nota: "" });
  const [msg, setMsg] = useState<{ tono: "ok" | "peligro"; texto: string } | null>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;

  const tasaDefecto = config ? +(config.tasaInteresMensual * 100).toFixed(4) : 3;
  const nombre = new Map(socios.map((s) => [s.id, s.nombre]));
  const lista = prestamos
    .filter((p) => verPagados || p.estado === "activo")
    .sort((a, b) => b.fechaDesembolso.localeCompare(a.fechaDesembolso));

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const monto = Number(form.monto);
    const tasa = Number(form.tasaPct || tasaDefecto) / 100;
    if (!form.socioId || !(monto > 0)) return setMsg({ tono: "peligro", texto: "Elige el socio y un monto válido." });
    try {
      await addDoc(collection(db, "prestamos"), {
        socioId: form.socioId,
        monto,
        tasaMensual: tasa,
        fechaDesembolso: form.fecha,
        saldoCapital: monto,
        estado: "activo",
        nota: form.nota.trim(),
        creadoEn: serverTimestamp(),
      });
      setMsg({ tono: "ok", texto: `Préstamo registrado a ${nombre.get(form.socioId)}.` });
      setForm({ socioId: "", monto: "", tasaPct: "", fecha: hoyISO(), nota: "" });
      setAbierto(false);
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Préstamos</h1>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={verPagados} onChange={(e) => setVerPagados(e.target.checked)} /> Ver pagados
          </label>
          <button className="btn-primary" onClick={() => setAbierto(!abierto)}>
            {abierto ? "Cancelar" : "+ Nuevo préstamo"}
          </button>
        </div>
      </div>

      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}

      {abierto && (
        <form onSubmit={crear} className="card grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Socio</label>
            <select className="input" required value={form.socioId} onChange={(e) => setForm({ ...form, socioId: e.target.value })}>
              <option value="">Selecciona…</option>
              {socios
                .filter((s) => s.activo)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="label">Monto (COP)</label>
            <input type="number" min={1} step={1000} required className="input" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
          </div>
          <div>
            <label className="label">Interés mensual (%)</label>
            <input type="number" min={0} step={0.1} className="input" placeholder={String(tasaDefecto)} value={form.tasaPct} onChange={(e) => setForm({ ...form, tasaPct: e.target.value })} />
          </div>
          <div>
            <label className="label">Fecha de desembolso</label>
            <input type="date" required className="input" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Nota (opcional)</label>
            <input className="input" value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <button className="btn-primary">Registrar préstamo</button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {lista.map((p) => (
          <TarjetaAdmin key={p.id} prestamo={p} nombre={nombre.get(p.socioId) ?? "—"} />
        ))}
        {lista.length === 0 && <p className="text-sm text-muted">No hay préstamos {verPagados ? "" : "activos"}.</p>}
      </div>
    </div>
  );
}

function TarjetaAdmin({ prestamo, nombre }: { prestamo: Prestamo; nombre: string }) {
  const { user } = useSesion();
  const hoy = hoyISO();
  const abonos = useConsulta<Abono>(collection(db, "prestamos", prestamo.id, "abonos"), `ab-${prestamo.id}`);
  const e = estadoPrestamo(prestamo, abonos.datos, hoy);
  const [abriendo, setAbriendo] = useState(false);
  const [f, setF] = useState({ fecha: hoy, capital: "", interes: "" });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function abonar(ev: React.FormEvent) {
    ev.preventDefault();
    const capital = Number(f.capital) || 0;
    const interes = f.interes === "" ? e.interesPendiente : Number(f.interes) || 0;
    if (capital <= 0 && interes <= 0) return setError("Ingresa un valor de capital o de interés.");
    if (capital > prestamo.saldoCapital) return setError(`El capital no puede superar el saldo (${formatoPesos(prestamo.saldoCapital)}).`);
    setGuardando(true);
    setError(null);
    try {
      // Transacción: el abono y el nuevo saldo se guardan juntos o no se guarda nada.
      await runTransaction(db, async (tx) => {
        const ref = doc(db, "prestamos", prestamo.id);
        const actual = await tx.get(ref);
        const saldo = Math.max(0, (actual.data()?.saldoCapital ?? 0) - capital);
        tx.set(doc(collection(ref, "abonos")), {
          socioId: prestamo.socioId,
          fecha: f.fecha,
          abonoCapital: capital,
          abonoInteres: interes,
          registradoPor: user?.uid ?? null,
          creadoEn: serverTimestamp(),
        });
        tx.update(ref, { saldoCapital: saldo, estado: saldo === 0 ? "pagado" : "activo" });
      });
      setF({ fecha: hoy, capital: "", interes: "" });
      setAbriendo(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href={`/admin/socios/${prestamo.socioId}`} className="font-medium hover:underline">
            {nombre}
          </Link>
          <p className="text-xs text-muted">
            {formatoPesos(prestamo.monto)} · {formatoFecha(prestamo.fechaDesembolso)} · {(prestamo.tasaMensual * 100).toLocaleString("es-CO")}% mensual
            {prestamo.nota ? ` · ${prestamo.nota}` : ""}
          </p>
        </div>
        <Etiqueta tono={prestamo.estado === "activo" ? "alerta" : "ok"}>{prestamo.estado === "activo" ? "Activo" : "Pagado"}</Etiqueta>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Cifra t="Saldo capital" v={e.saldoCapital} />
        <Cifra t="Interés pendiente" v={e.interesPendiente} />
        <Cifra t="Total para saldar" v={e.totalAdeudado} />
        <Cifra t="Intereses cobrados" v={e.interesPagado} />
      </div>

      {prestamo.estado === "activo" &&
        (abriendo ? (
          <form onSubmit={abonar} className="grid gap-3 rounded-lg bg-background p-3 sm:grid-cols-4">
            <div>
              <label className="label">Fecha</label>
              <input type="date" className="input" value={f.fecha} onChange={(ev) => setF({ ...f, fecha: ev.target.value })} />
            </div>
            <div>
              <label className="label">Abono a capital</label>
              <input type="number" min={0} step={1000} className="input" value={f.capital} onChange={(ev) => setF({ ...f, capital: ev.target.value })} />
            </div>
            <div>
              <label className="label">Abono a interés</label>
              <input type="number" min={0} step={100} className="input" placeholder={String(e.interesPendiente)} value={f.interes} onChange={(ev) => setF({ ...f, interes: ev.target.value })} />
            </div>
            <div className="flex items-end gap-2">
              <button className="btn-primary" disabled={guardando}>
                Guardar
              </button>
              <button type="button" className="btn-secondary" onClick={() => setAbriendo(false)}>
                Cancelar
              </button>
            </div>
            <p className="text-xs text-muted sm:col-span-4">
              Si dejas el interés vacío se registra el interés causado a hoy ({formatoPesos(e.interesPendiente)}).
            </p>
            {error && (
              <div className="sm:col-span-4">
                <Aviso>{error}</Aviso>
              </div>
            )}
          </form>
        ) : (
          <button className="btn-secondary" onClick={() => setAbriendo(true)}>
            Registrar abono
          </button>
        ))}

      {abonos.datos.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Abonos ({abonos.datos.length})</summary>
          <table className="tabla mt-2">
            <thead>
              <tr>
                <th>Fecha</th>
                <th className="num">Capital</th>
                <th className="num">Interés</th>
              </tr>
            </thead>
            <tbody>
              {[...abonos.datos]
                .sort((a, b) => b.fecha.localeCompare(a.fecha))
                .map((a) => (
                  <tr key={a.id}>
                    <td>{formatoFecha(a.fecha)}</td>
                    <td className="num">{formatoPesos(a.abonoCapital)}</td>
                    <td className="num">{formatoPesos(a.abonoInteres)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

function Cifra({ t, v }: { t: string; v: number }) {
  return (
    <div>
      <p className="text-xs text-muted">{t}</p>
      <p className="tabular-nums">{formatoPesos(v)}</p>
    </div>
  );
}
