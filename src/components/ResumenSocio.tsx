"use client";

import { collection, doc, query, where } from "firebase/firestore";
import { useMemo } from "react";
import { useConsulta, useDocumento } from "@/hooks/useColeccion";
import { useConfig } from "@/hooks/useConfig";
import { estadoAhorro, sabadosEsperados, totalMultasPendientes } from "@/lib/calculos";
import { db } from "@/lib/firebase";
import { formatoFecha, formatoPesos, hoyISO, nombreMes } from "@/lib/fechas";
import { decimalATexto } from "@/lib/numeros";
import { estadoPrestamo, normalizarPagos } from "@/lib/prestamos";
import type { Abono, Aporte, Multa, Prestamo, Socio } from "@/lib/tipos";
import { TarjetaRifas } from "./TarjetaRifas";
import { Aviso, Dato, EnVivo, Etiqueta } from "./ui";

/**
 * Todo lo que ve un socio de sí mismo. Las consultas siempre filtran por
 * socioId: es lo que exigen las reglas de seguridad de Firestore.
 */
export function ResumenSocio({ socioId }: { socioId: string }) {
  const hoy = hoyISO();
  const config = useConfig();
  const socio = useDocumento<Socio>(doc(db, "socios", socioId), `socio-${socioId}`);
  const aportes = useConsulta<Aporte>(query(collection(db, "aportes"), where("socioId", "==", socioId)), `ap-${socioId}`);
  const multas = useConsulta<Multa>(query(collection(db, "multas"), where("socioId", "==", socioId)), `mu-${socioId}`);
  const prestamos = useConsulta<Prestamo>(
    query(collection(db, "prestamos"), where("socioId", "==", socioId)),
    `pr-${socioId}`,
  );

  const error = config.error || socio.error || aportes.error || multas.error || prestamos.error;
  const cargando = config.cargando || socio.cargando || aportes.cargando || multas.cargando || prestamos.cargando;

  const estado = useMemo(
    () => (socio.datos && config.datos ? estadoAhorro(socio.datos, aportes.datos, config.datos, hoy) : null),
    [socio.datos, config.datos, aportes.datos, hoy],
  );

  if (error) return <Aviso>No se pudo cargar la información: {error}</Aviso>;
  if (cargando) return <p className="text-sm text-muted">Cargando…</p>;
  if (!socio.datos) return <Aviso tono="alerta">Tu cuenta aún no está registrada como socio. Habla con la administradora.</Aviso>;
  if (!config.datos || !estado) return <Aviso tono="alerta">La natillera aún no está configurada.</Aviso>;

  const multasPend = multas.datos.filter((m) => !m.pagada).sort((a, b) => a.fechaSabado.localeCompare(b.fechaSabado));
  const valorMultas = totalMultasPendientes(multas.datos);
  const pagosPorSabado = new Map(aportes.datos.map((a) => [a.fechaSabado, a]));
  const sabados = sabadosEsperados(config.datos, hoy).reverse();
  const activos = prestamos.datos.filter((p) => p.estado === "activo");
  const pagados = prestamos.datos.filter((p) => p.estado !== "activo");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Hola, {socio.datos.nombre.split(" ")[0]}</h1>
          <p className="text-sm text-muted">
            {config.datos.nombre} · Cuota semanal {formatoPesos(socio.datos.cuotaSemanal)}
          </p>
        </div>
        <EnVivo />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Dato
          titulo="Total ahorrado"
          valor={formatoPesos(estado.totalAportado)}
          detalle={`${estado.sabadosPagados.length} de ${sabados.length} sábados pagados`}
          tono="ok"
        />
        <Dato
          titulo="Estado"
          valor={estado.alDia ? "Al día" : `Atrasado ${estado.sabadosAtrasados.length} sem.`}
          detalle={
            estado.alDia
              ? estado.pendienteHoy
                ? "Hoy es sábado: recuerda tu aporte"
                : "No debes ningún sábado"
              : `Debes ${formatoPesos(estado.valorAtrasado)} en aportes`
          }
          tono={estado.alDia ? "ok" : "peligro"}
        />
        <Dato
          titulo="Multas pendientes"
          valor={formatoPesos(valorMultas)}
          detalle={multasPend.length ? `${multasPend.length} multa(s) por atraso` : "Sin multas"}
          tono={valorMultas > 0 ? "alerta" : "neutro"}
        />
      </div>

      <TarjetaRifas socioId={socioId} anio={Number(hoy.slice(0, 4))} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Préstamos</h2>
        {activos.length === 0 && <p className="text-sm text-muted">No tienes préstamos activos.</p>}
        {activos.map((p) => (
          <TarjetaPrestamo key={p.id} prestamo={p} hoy={hoy} />
        ))}
        {pagados.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Préstamos pagados ({pagados.length})</summary>
            <div className="mt-3 space-y-3">
              {pagados.map((p) => (
                <TarjetaPrestamo key={p.id} prestamo={p} hoy={hoy} />
              ))}
            </div>
          </details>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-semibold">Aportes por sábado</h2>
          {sabados.length === 0 ? (
            <p className="text-sm text-muted">La natillera empieza el {formatoFecha(config.datos.fechaInicio)}.</p>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>Sábado</th>
                  <th className="num">Valor</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {sabados.map((s) => {
                  const ap = pagosPorSabado.get(s);
                  return (
                    <tr key={s}>
                      <td>{formatoFecha(s)}</td>
                      <td className="num">{ap ? formatoPesos(ap.valor) : "—"}</td>
                      <td>
                        {ap ? (
                          <Etiqueta tono="ok">Pagado</Etiqueta>
                        ) : s === hoy ? (
                          <Etiqueta tono="alerta">Hoy</Etiqueta>
                        ) : (
                          <Etiqueta tono="peligro">Pendiente</Etiqueta>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-semibold">Multas</h2>
          {multas.datos.length === 0 ? (
            <p className="text-sm text-muted">No tienes multas.</p>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>Sábado</th>
                  <th className="num">Valor</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {[...multas.datos]
                  .sort((a, b) => b.fechaSabado.localeCompare(a.fechaSabado))
                  .map((m) => (
                    <tr key={m.id}>
                      <td>{formatoFecha(m.fechaSabado)}</td>
                      <td className="num">{formatoPesos(m.valor)}</td>
                      <td>
                        <Etiqueta tono={m.pagada ? "ok" : "alerta"}>{m.pagada ? "Pagada" : "Pendiente"}</Etiqueta>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}

function TarjetaPrestamo({ prestamo, hoy }: { prestamo: Prestamo; hoy: string }) {
  const abonos = useConsulta<Abono>(collection(db, "prestamos", prestamo.id, "abonos"), `ab-${prestamo.id}`);
  // Solo los pagos de SU préstamo: las reglas no le dejan leer otros.
  const pagos = normalizarPagos(abonos.datos);
  const e = estadoPrestamo(prestamo, pagos, hoy);
  const avance = prestamo.monto ? (e.capitalPagado / prestamo.monto) * 100 : 0;

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">Préstamo de {formatoPesos(prestamo.monto)}</p>
          <p className="text-xs text-muted">
            Desembolsado el {formatoFecha(prestamo.fechaDesembolso)} · {decimalATexto(prestamo.tasaMensual * 100)} % mensual
          </p>
        </div>
        <Etiqueta tono={prestamo.estado === "activo" ? "alerta" : "ok"}>
          {prestamo.estado === "activo" ? "Activo" : "Pagado"}
        </Etiqueta>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Cifra titulo="Capital pendiente" valor={formatoPesos(e.saldoCapital)} />
        <Cifra titulo="Interés del mes" valor={formatoPesos(e.interesDelMes)} />
        <Cifra titulo="Intereses pagados" valor={formatoPesos(e.interesPagado)} />
        <Cifra titulo="Interés pendiente" valor={formatoPesos(e.interesPendiente)} fuerte />
      </div>
      <div>
        <div className="h-2 overflow-hidden rounded-full bg-background">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, avance)}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted">
          {Math.round(avance)}% del capital pagado · Total para saldar hoy: {formatoPesos(e.totalAdeudado)}
        </p>
      </div>
      {pagos.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Pagos ({pagos.length})</summary>
          <table className="tabla mt-2">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Mes que cubre</th>
                <th className="num">Valor</th>
              </tr>
            </thead>
            <tbody>
              {[...pagos]
                .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.tipo.localeCompare(b.tipo))
                .map((p) => (
                  <tr key={p.id}>
                    <td>{formatoFecha(p.fecha)}</td>
                    <td>{p.tipo === "capital" ? "Capital" : "Interés"}</td>
                    <td className="capitalize">
                      {nombreMes(Number(p.mesCubre.slice(5, 7)))} {p.mesCubre.slice(0, 4)}
                    </td>
                    <td className="num">{formatoPesos(p.valor)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

function Cifra({ titulo, valor, fuerte }: { titulo: string; valor: string; fuerte?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted">{titulo}</p>
      <p className={`tabular-nums ${fuerte ? "font-semibold" : ""}`}>{valor}</p>
    </div>
  );
}
