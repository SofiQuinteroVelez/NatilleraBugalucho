"use client";

import { setDoc } from "firebase/firestore";
import { useState } from "react";
import { Aviso } from "@/components/ui";
import { refConfig, useConfig } from "@/hooks/useConfig";
import { esSabado, formatoFecha, hoyISO, sabadosDelAnio } from "@/lib/fechas";
import { CampoDecimal, CampoDinero } from "@/components/CampoDinero";
import { esquemaConfigValores, mensajeError } from "@/lib/esquemas";
import { decimalATexto, leerDecimal } from "@/lib/numeros";
import { parametrosRifa } from "@/lib/rifas";
import type { ConfigNatillera } from "@/lib/tipos";

function anioSugerido() {
  const hoy = hoyISO();
  const anio = Number(hoy.slice(0, 4));
  return hoy.slice(5, 7) === "12" ? anio + 1 : anio;
}

export default function Configuracion() {
  const { datos, cargando } = useConfig();
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;
  return <Formulario inicial={datos} />;
}

function Formulario({ inicial }: { inicial: ConfigNatillera | null }) {
  const anio = anioSugerido();
  const [form, setForm] = useState(
    inicial
      ? {
          nombre: inicial.nombre,
          anio: inicial.anio,
          fechaInicio: inicial.fechaInicio,
          fechaFin: inicial.fechaFin,
          multaPorSemana: inicial.multaPorSemana as number | null,
          tasaPct: decimalATexto(inicial.tasaInteresMensual * 100),
          ...(parametrosRifa(inicial) as { valorBoleta: number | null; porcentajePremio: number | null }),
        }
      : {
          nombre: "Natillera",
          anio,
          fechaInicio: sabadosDelAnio(anio)[0],
          fechaFin: sabadosDelAnio(anio).at(-1)!,
          multaPorSemana: 2000 as number | null,
          tasaPct: "3",
          ...(parametrosRifa(null) as { valorBoleta: number | null; porcentajePremio: number | null }),
        },
  );
  const [msg, setMsg] = useState<{ tono: "ok" | "peligro"; texto: string } | null>(null);

  function cambiarAnio(anio: number) {
    const sabados = sabadosDelAnio(anio);
    setForm((f) => ({ ...f, anio, fechaInicio: sabados[0] ?? f.fechaInicio, fechaFin: sabados.at(-1) ?? f.fechaFin }));
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!esSabado(form.fechaInicio) || !esSabado(form.fechaFin))
      return setMsg({ tono: "peligro", texto: "Las fechas de inicio y fin deben ser sábados." });
    if (form.fechaFin < form.fechaInicio)
      return setMsg({ tono: "peligro", texto: "La fecha de fin debe ser posterior a la de inicio." });
    const valores = esquemaConfigValores.safeParse({
      multaPorSemana: form.multaPorSemana,
      tasaPct: leerDecimal(form.tasaPct),
      valorBoleta: form.valorBoleta,
      porcentajePremio: form.porcentajePremio,
    });
    if (!valores.success) return setMsg({ tono: "peligro", texto: mensajeError(valores.error) });
    const { multaPorSemana, tasaPct, valorBoleta, porcentajePremio } = valores.data;
    try {
      await setDoc(refConfig(), {
        nombre: form.nombre.trim() || "Natillera",
        anio: form.anio,
        fechaInicio: form.fechaInicio,
        fechaFin: form.fechaFin,
        multaPorSemana,
        // 2,5 % → 0.025, sin errores de coma flotante.
        tasaInteresMensual: Math.round(tasaPct * 10_000) / 1_000_000,
        valorBoleta,
        porcentajePremio,
      });
      setMsg({ tono: "ok", texto: "Configuración guardada." });
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="card max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Configuración de la natillera</h1>
      <div>
        <label className="label">Nombre</label>
        <input className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label">Año</label>
          <input type="number" className="input" value={form.anio} onChange={(e) => cambiarAnio(Number(e.target.value))} />
        </div>
        <div>
          <label className="label">Primer sábado</label>
          <input type="date" className="input" value={form.fechaInicio} onChange={(e) => setForm({ ...form, fechaInicio: e.target.value })} />
        </div>
        <div>
          <label className="label">Último sábado</label>
          <input type="date" className="input" value={form.fechaFin} onChange={(e) => setForm({ ...form, fechaFin: e.target.value })} />
        </div>
      </div>
      <p className="text-xs text-muted">
        {formatoFecha(form.fechaInicio)} → {formatoFecha(form.fechaFin)}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Multa por sábado atrasado (COP)</label>
          <CampoDinero value={form.multaPorSemana} onChange={(multaPorSemana) => setForm({ ...form, multaPorSemana })} />
        </div>
        <div>
          <label className="label">Interés mensual de préstamos (%)</label>
          <CampoDecimal value={form.tasaPct} onChange={(tasaPct) => setForm({ ...form, tasaPct })} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Aporte a la polla mensual (COP)</label>
          <CampoDinero value={form.valorBoleta} onChange={(valorBoleta) => setForm({ ...form, valorBoleta })} />
        </div>
        <div>
          <label className="label">Premio de la polla (% del pozo)</label>
          <CampoDinero value={form.porcentajePremio} onChange={(porcentajePremio) => setForm({ ...form, porcentajePremio })} />
        </div>
      </div>
      <p className="text-xs text-muted">
        El resto del pozo ({100 - Math.min(100, form.porcentajePremio ?? 0)} %) va a la reserva que se reparte a fin de año. Los cambios aplican a las rifas nuevas.
      </p>
      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}
      <button className="btn-primary">Guardar</button>
    </form>
  );
}
