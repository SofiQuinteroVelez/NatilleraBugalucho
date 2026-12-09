"use client";

import { CampoDinero } from "@/components/CampoDinero";
import { dinero, mensajeError } from "@/lib/esquemas";
import { doc, updateDoc } from "firebase/firestore";
import Link from "next/link";
import { useState } from "react";
import { useSesion } from "@/components/AuthProvider";
import { Aviso, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { db } from "@/lib/firebase";
import { formatoPesos } from "@/lib/fechas";
import type { Socio } from "@/lib/tipos";

const vacio = { nombre: "", documento: "", telefono: "", email: "", password: "" };

export default function Socios() {
  const { user } = useSesion();
  const { socios, cargando, error } = useAdminData();
  const [form, setForm] = useState(vacio);
  const [cuota, setCuota] = useState<number | null>(20_000);
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ tono: "ok" | "peligro"; texto: string } | null>(null);
  const [editando, setEditando] = useState<string | null>(null);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setMsg(null);
    const cuotaOk = dinero.safeParse(cuota);
    if (!cuotaOk.success) return setMsg({ tono: "peligro", texto: `Cuota semanal: ${mensajeError(cuotaOk.error).toLowerCase()}` });
    setEnviando(true);
    try {
      const res = await fetch("/api/socios", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ ...form, cuotaSemanal: cuotaOk.data }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error");
      setMsg({
        tono: "ok",
        texto: `Socio creado. Entrégale su usuario (${form.email}) y la contraseña inicial; puede cambiarla con "¿Olvidaste tu contraseña?".`,
      });
      setForm(vacio);
      setCuota(20_000);
      setAbierto(false);
    } catch (err) {
      setMsg({ tono: "peligro", texto: (err as Error).message });
    } finally {
      setEnviando(false);
    }
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;

  const campo = (k: keyof typeof vacio, etiqueta: string, tipo = "text", requerido = false) => (
    <div>
      <label className="label">{etiqueta}</label>
      <input className="input" type={tipo} required={requerido} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Socios ({socios.length})</h1>
        <button className="btn-primary" onClick={() => setAbierto(!abierto)}>
          {abierto ? "Cancelar" : "+ Nuevo socio"}
        </button>
      </div>

      {msg && <Aviso tono={msg.tono}>{msg.texto}</Aviso>}

      {abierto && (
        <form onSubmit={crear} noValidate className="card grid gap-4 sm:grid-cols-2">
          {campo("nombre", "Nombre completo", "text", true)}
          {campo("documento", "Documento")}
          {campo("telefono", "Teléfono", "tel")}
          <div>
            <label className="label" htmlFor="s-cuota">Cuota semanal (COP)</label>
            <CampoDinero id="s-cuota" value={cuota} onChange={setCuota} />
          </div>
          {campo("email", "Correo (será su usuario)", "email", true)}
          {campo("password", "Contraseña inicial (mín. 6)", "text", true)}
          <div className="sm:col-span-2">
            <button className="btn-primary" disabled={enviando}>
              {enviando ? "Creando…" : "Crear socio"}
            </button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="tabla">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Contacto</th>
              <th className="num">Cuota semanal</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {socios.map((s) =>
              editando === s.id ? (
                <FilaEdicion key={s.id} socio={s} alTerminar={() => setEditando(null)} />
              ) : (
                <tr key={s.id}>
                  <td>
                    <Link href={`/admin/socios/${s.id}`} className="font-medium hover:underline">
                      {s.nombre}
                    </Link>
                    {s.documento && <p className="text-xs text-muted">CC {s.documento}</p>}
                  </td>
                  <td className="text-xs text-muted">
                    {s.email}
                    {s.telefono && <p>{s.telefono}</p>}
                  </td>
                  <td className="num">{formatoPesos(s.cuotaSemanal)}</td>
                  <td>
                    <Etiqueta tono={s.activo ? "ok" : "neutro"}>{s.activo ? "Activo" : "Retirado"}</Etiqueta>
                  </td>
                  <td className="text-right">
                    <button className="text-xs text-muted hover:underline" onClick={() => setEditando(s.id)}>
                      Editar
                    </button>
                  </td>
                </tr>
              ),
            )}
            {socios.length === 0 && (
              <tr>
                <td colSpan={5} className="text-muted">
                  Aún no hay socios.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilaEdicion({ socio, alTerminar }: { socio: Socio; alTerminar: () => void }) {
  const [f, setF] = useState({
    nombre: socio.nombre,
    documento: socio.documento ?? "",
    telefono: socio.telefono ?? "",
    cuotaSemanal: socio.cuotaSemanal as number | null,
    activo: socio.activo,
  });
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    const cuota = dinero.safeParse(f.cuotaSemanal);
    if (!cuota.success) return setError(`Cuota: ${mensajeError(cuota.error).toLowerCase()}`);
    try {
      await updateDoc(doc(db, "socios", socio.id), { ...f, cuotaSemanal: cuota.data });
      alTerminar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <tr>
      <td>
        <input className="input py-1" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        <input className="input mt-1 py-1" placeholder="Documento" value={f.documento} onChange={(e) => setF({ ...f, documento: e.target.value })} />
      </td>
      <td>
        <input className="input py-1" placeholder="Teléfono" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} />
      </td>
      <td>
        <CampoDinero className="input py-1" aria-label="Cuota semanal" value={f.cuotaSemanal} onChange={(n) => setF({ ...f, cuotaSemanal: n })} />
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      </td>
      <td>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo
        </label>
      </td>
      <td className="space-x-2 text-right whitespace-nowrap">
        <button className="btn-primary py-1" onClick={guardar}>
          Guardar
        </button>
        <button className="text-xs text-muted" onClick={alTerminar}>
          Cancelar
        </button>
      </td>
    </tr>
  );
}
