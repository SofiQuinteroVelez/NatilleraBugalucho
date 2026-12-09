"use client";

import Link from "next/link";
import { Aviso, Dato, EnVivo, Etiqueta } from "@/components/ui";
import { useAdminData } from "@/hooks/useAdminData";
import { efectivoEnMano, estadoAhorro, totalMultasPendientes } from "@/lib/calculos";
import { cajaRifas } from "@/lib/rifas";
import { formatoFecha, formatoPesos, hoyISO } from "@/lib/fechas";

export default function Resumen() {
  const { config, socios, aportes, multas, prestamos, abonos, rifas, cargando, error } = useAdminData();
  const hoy = hoyISO();

  if (error) return <Aviso>{error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;
  if (!config)
    return (
      <Aviso tono="alerta">
        Primero configura la natillera en <Link href="/admin/config" className="underline">Configuración</Link>.
      </Aviso>
    );

  const totalAhorrado = aportes.reduce((t, a) => t + a.valor, 0);
  const activos = prestamos.filter((p) => p.estado === "activo");
  const carteraPrestada = activos.reduce((t, p) => t + p.saldoCapital, 0);
  const multasPend = totalMultasPendientes(multas);
  const efectivo = efectivoEnMano({ aportes, multas, prestamos, abonos, rifas });
  const enRifas = cajaRifas(rifas);

  const filas = socios
    .filter((s) => s.activo)
    .map((s) => ({
      socio: s,
      estado: estadoAhorro(
        s,
        aportes.filter((a) => a.socioId === s.id),
        config,
        hoy,
      ),
    }))
    .sort((a, b) => b.estado.sabadosAtrasados.length - a.estado.sabadosAtrasados.length);
  const atrasados = filas.filter((f) => !f.estado.alDia);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{config.nombre}</h1>
          <p className="text-sm text-muted">
            {formatoFecha(config.fechaInicio)} – {formatoFecha(config.fechaFin)}
          </p>
        </div>
        <EnVivo />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Dato
          titulo="Efectivo en mano"
          valor={formatoPesos(efectivo)}
          detalle={`Incluye ${formatoPesos(enRifas)} de pollas`}
          tono={efectivo < 0 ? "peligro" : "ok"}
        />
        <Dato titulo="Total ahorrado" valor={formatoPesos(totalAhorrado)} tono="ok" />
        <Dato titulo="Socios activos" valor={filas.length} detalle={`${atrasados.length} atrasado(s)`} />
        <Dato titulo="Capital prestado" valor={formatoPesos(carteraPrestada)} detalle={`${activos.length} préstamo(s) activo(s)`} />
        <Dato titulo="Multas por cobrar" valor={formatoPesos(multasPend)} tono={multasPend ? "alerta" : "neutro"} />
      </div>

      <section className="card overflow-x-auto">
        <h2 className="mb-2 font-semibold">Estado de los socios</h2>
        {filas.length === 0 ? (
          <p className="text-sm text-muted">
            Aún no hay socios. <Link href="/admin/socios" className="underline">Agrega el primero</Link>.
          </p>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th>Socio</th>
                <th className="num">Ahorrado</th>
                <th className="num">Sábados atrasados</th>
                <th className="num">Debe</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.map(({ socio, estado }) => (
                <tr key={socio.id}>
                  <td>
                    <Link href={`/admin/socios/${socio.id}`} className="font-medium hover:underline">
                      {socio.nombre}
                    </Link>
                  </td>
                  <td className="num">{formatoPesos(estado.totalAportado)}</td>
                  <td className="num">{estado.sabadosAtrasados.length}</td>
                  <td className="num">{estado.valorAtrasado ? formatoPesos(estado.valorAtrasado) : "—"}</td>
                  <td>
                    <Etiqueta tono={estado.alDia ? "ok" : "peligro"}>{estado.alDia ? "Al día" : "Atrasado"}</Etiqueta>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
