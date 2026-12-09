"use client";

import { CampoDinero } from "@/components/CampoDinero";
import { dinero, mensajeError } from "@/lib/esquemas";
import { deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import Link from "next/link";
import { useState } from "react";
import { useSesion } from "@/components/AuthProvider";
import { Aviso, EnVivo, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { sabadosEsperados, sociosParaMultar } from "@/lib/calculos";
import { db } from "@/lib/firebase";
import { formatoFecha, formatoPesos, hoyISO, sabadoAnterior, sumarDias } from "@/lib/fechas";

export default function AportesDelSabado() {
  const { user } = useSesion();
  const { config, socios, aportes, multas, cargando, error } = useAdminData();
  const hoy = hoyISO();
  const [fechaElegida, setFecha] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, number | null>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tono: "ok" | "peligro"; texto: string } | null>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;
  if (!config)
    return (
      <Aviso tono="alerta">
        Primero configura la natillera en <Link href="/admin/config" className="underline">Configuración</Link>.
      </Aviso>
    );

  // Todos los sábados hasta hoy (y el próximo, por si pagan por adelantado).
  const opciones = sabadosEsperados(config, sumarDias(hoy, 7)).reverse();
  const actual = sabadoAnterior(hoy);
  const fecha = fechaElegida ?? (opciones.includes(actual) ? actual : opciones.at(-1) ?? config.fechaInicio);

  const activos = socios.filter((s) => s.activo);
  const delDia = aportes.filter((a) => a.fechaSabado === fecha);
  const multasDelDia = multas.filter((m) => m.fechaSabado === fecha);
  const pagoDe = new Map(delDia.map((a) => [a.socioId, a]));
  const recaudado = delDia.reduce((t, a) => t + a.valor, 0);
  const paraMultar = sociosParaMultar(activos, delDia, multasDelDia);
  const vencido = fecha < hoy;

  async function registrar(socioId: string, cuota: number) {
    const leido = dinero.safeParse(socioId in valores ? valores[socioId] : cuota);
    if (!leido.success) return setMsg({ tono: "peligro", texto: mensajeError(leido.error) });
    const valor = leido.data;
    setOcupado(socioId);
    setMsg(null);
    try {
      // id = socio_fecha: un solo aporte por socio por sábado.
      await setDoc(doc(db, "aportes", `${socioId}_${fecha}`), {
        socioId,
        fechaSabado: fecha,
        valor,
        registradoPor: user?.uid ?? null,
        creadoEn: serverTimestamp(),
      });
    } catch (e) {
      setMsg({ tono: "peligro", texto: (e as Error).message });
    } finally {
      setOcupado(null);
    }
  }

  async function anular(socioId: string, nombre: string) {
    if (!confirm(`¿Anular el aporte de ${nombre} del ${formatoFecha(fecha)}?`)) return;
    setOcupado(socioId);
    try {
      await deleteDoc(doc(db, "aportes", `${socioId}_${fecha}`));
    } finally {
      setOcupado(null);
    }
  }

  async function generarMultas() {
    if (!config || !confirm(`Se crearán ${paraMultar.length} multa(s) de ${formatoPesos(config.multaPorSemana)} para el ${formatoFecha(fecha)}. ¿Continuar?`)) return;
    setOcupado("multas");
    try {
      const batch = writeBatch(db);
      for (const socioId of paraMultar) {
        batch.set(doc(db, "multas", `${socioId}_${fecha}`), {
          socioId,
          fechaSabado: fecha,
          valor: config.multaPorSemana,
          pagada: false,
          fechaPago: null,
          creadoEn: serverTimestamp(),
        });
      }
      await batch.commit();
      setMsg({ tono: "ok", texto: `${paraMultar.length} multa(s) generadas.` });
    } catch (e) {
      setMsg({ tono: "peligro", texto: (e as Error).message });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Aportes del sábado</h1>
          <p className="text-sm text-muted">Registra el efectivo recibido. El socio lo ve al instante.</p>
        </div>
        <EnVivo />
      </div>

      <div className="card flex flex-wrap items-end gap-4">
        <div className="min-w-48">
          <label className="label">Sábado</label>
          <select className="input" value={fecha} onChange={(e) => setFecha(e.target.value)}>
            {opciones.map((s) => (
              <option key={s} value={s}>
                {formatoFecha(s)}
                {s === actual ? " (este sábado)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="text-sm">
          <p className="text-muted">Recaudado</p>
          <p className="text-lg font-semibold tabular-nums">{formatoPesos(recaudado)}</p>
        </div>
        <div className="text-sm">
          <p className="text-muted">Pagaron</p>
          <p className="text-lg font-semibold tabular-nums">
            {delDia.length} / {activos.length}
          </p>
        </div>
        {vencido && paraMultar.length > 0 && config.multaPorSemana > 0 && (
          <button className="btn-secondary ml-auto" onClick={generarMultas} disabled={ocupado === "multas"}>
            Generar multas ({paraMultar.length})
          </button>
        )}
      </div>

      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}

      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="tabla">
          <thead>
            <tr>
              <th>Socio</th>
              <th className="num">Cuota</th>
              <th className="w-40">Valor recibido</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {activos.map((s) => {
              const pago = pagoDe.get(s.id);
              const multado = multasDelDia.some((m) => m.socioId === s.id);
              return (
                <tr key={s.id}>
                  <td>
                    <span className="font-medium">{s.nombre}</span>
                    {multado && (
                      <span className="ml-2">
                        <Etiqueta tono="alerta">Multa</Etiqueta>
                      </span>
                    )}
                  </td>
                  <td className="num">{formatoPesos(s.cuotaSemanal)}</td>
                  <td>
                    {pago ? (
                      <span className="tabular-nums">{formatoPesos(pago.valor)}</span>
                    ) : (
                      <CampoDinero
                        className="input py-1"
                        aria-label={`Aporte de ${s.nombre}`}
                        value={s.id in valores ? valores[s.id] : s.cuotaSemanal}
                        onChange={(n) => setValores({ ...valores, [s.id]: n })}
                      />
                    )}
                  </td>
                  <td className="text-right">
                    {pago ? (
                      <div className="flex items-center justify-end gap-2">
                        <Etiqueta tono="ok">Pagado</Etiqueta>
                        <button className="text-xs text-muted hover:text-danger" disabled={ocupado === s.id} onClick={() => anular(s.id, s.nombre)}>
                          Anular
                        </button>
                      </div>
                    ) : (
                      <button className="btn-primary py-1.5" disabled={ocupado === s.id} onClick={() => registrar(s.id, s.cuotaSemanal)}>
                        Registrar
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {activos.length === 0 && (
              <tr>
                <td colSpan={4} className="text-muted">
                  No hay socios activos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
