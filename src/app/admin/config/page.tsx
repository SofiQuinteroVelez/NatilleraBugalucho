"use client";

import { setDoc } from "firebase/firestore";
import { useState } from "react";
import { Aviso } from "@/components/ui";
import { refConfig, useConfig } from "@/hooks/useConfig";
import { esSabado, formatoFecha, hoyISO, sabadosDelAnio } from "@/lib/fechas";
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
          multaPorSemana: inicial.multaPorSemana,
          tasaPct: +(inicial.tasaInteresMensual * 100).toFixed(4),
        }
      : {
          nombre: "Natillera",
          anio,
          fechaInicio: sabadosDelAnio(anio)[0],
          fechaFin: sabadosDelAnio(anio).at(-1)!,
          multaPorSemana: 2000,
          tasaPct: 3,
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
    try {
      await setDoc(refConfig(), {
        nombre: form.nombre.trim() || "Natillera",
        anio: form.anio,
        fechaInicio: form.fechaInicio,
        fechaFin: form.fechaFin,
        multaPorSemana: Number(form.multaPorSemana) || 0,
        tasaInteresMensual: (Number(form.tasaPct) || 0) / 100,
      });
      setMsg({ tono: "ok", texto: "Configuración guardada." });
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
    }
  }

  return (
    <form onSubmit={guardar} className="card max-w-xl space-y-4">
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
          <input type="number" min={0} step={100} className="input" value={form.multaPorSemana} onChange={(e) => setForm({ ...form, multaPorSemana: Number(e.target.value) })} />
        </div>
        <div>
          <label className="label">Interés mensual de préstamos (%)</label>
          <input type="number" min={0} step={0.1} className="input" value={form.tasaPct} onChange={(e) => setForm({ ...form, tasaPct: Number(e.target.value) })} />
        </div>
      </div>
      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}
      <button className="btn-primary">Guardar</button>
    </form>
  );
}
