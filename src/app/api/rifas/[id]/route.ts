import type { NextRequest } from "next/server";
import { FieldValue, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import { ErrorHttp, requireAdmin, respuestaError } from "@/lib/auth-servidor";
import { esquemaAccionRifa, esquemaGanador, esquemaIdRifa, fechaEnElMes, mensajeError } from "@/lib/esquemas";
import { adminDb } from "@/lib/firebase-admin";
import { hoyISO } from "@/lib/fechas";
import { calcularPozo, esGanadorValido, idParticipante } from "@/lib/rifas";

type Participante = { id: string; socioId: string; valor: number };

async function leerRifa(db: Firestore, tx: Transaction, id: string) {
  const ref = db.doc(`rifas/${id}`);
  const [rifa, parts] = await Promise.all([tx.get(ref), tx.get(db.collection("rifa_participantes").where("rifaId", "==", id))]);
  if (!rifa.exists) throw new ErrorHttp(404, "La polla no existe");
  const participantes: Participante[] = parts.docs.map((d) => ({ id: d.id, socioId: d.get("socioId"), valor: d.get("valor") }));
  return { ref, datos: rifa.data() as DocumentData, participantes };
}

/** Acciones de la administradora sobre una rifa: ganador, premio pagado y aportes. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/rifas/[id]">) {
  try {
    const admin = await requireAdmin(request);
    const id = esquemaIdRifa.safeParse((await ctx.params).id);
    if (!id.success) throw new ErrorHttp(400, mensajeError(id.error));
    const accion = esquemaAccionRifa.safeParse(await request.json().catch(() => null));
    if (!accion.success) throw new ErrorHttp(400, mensajeError(accion.error));
    const a = accion.data;

    const db = adminDb();
    await db.runTransaction(async (tx) => {
      const { ref, datos, participantes } = await leerRifa(db, tx, id.data);
      const auditoria = { actualizadoEn: FieldValue.serverTimestamp(), actualizadoPor: admin.uid };

      if (a.accion === "ganador") {
        if (datos.premioPagado) throw new ErrorHttp(409, "El premio ya se pagó: desmárcalo antes de cambiar el ganador");
        if (a.ganadorSocioId !== null) {
          const ok = esquemaGanador(participantes).safeParse(a.ganadorSocioId);
          if (!ok.success) throw new ErrorHttp(400, mensajeError(ok.error));
        }
        tx.update(ref, { ganadorSocioId: a.ganadorSocioId, ...auditoria });
        return;
      }

      if (a.accion === "premioPagado") {
        if (a.pagado && !datos.ganadorSocioId) throw new ErrorHttp(400, "Primero elige el ganador");
        tx.update(ref, { premioPagado: a.pagado, fechaPagoPremio: a.pagado ? hoyISO() : null, ...auditoria });
        return;
      }

      // a.accion === "aportes"
      if (datos.premioPagado) throw new ErrorHttp(409, "El premio ya se pagó: desmárcalo antes de editar los aportes");
      if (!fechaEnElMes(datos.anio, datos.mes, a.fecha))
        throw new ErrorHttp(400, "La fecha debe estar dentro del mes de la polla");
      if (datos.ganadorSocioId && !esGanadorValido(datos.ganadorSocioId, a.participantes))
        throw new ErrorHttp(400, "El ganador debe seguir entre quienes pagaron: quítalo primero o deja su aporte");

      const actuales = new Set(participantes.map((p) => p.socioId));
      const nuevos = a.participantes.filter((p) => !actuales.has(p.socioId));
      if (nuevos.length) {
        const socios = await tx.getAll(...nuevos.map((p) => db.doc(`socios/${p.socioId}`)));
        if (socios.some((s) => !s.exists)) throw new ErrorHttp(400, "Uno de los participantes no es socio");
      }

      const quedan = new Set(a.participantes.map((p) => p.socioId));
      for (const p of participantes) if (!quedan.has(p.socioId)) tx.delete(db.doc(`rifa_participantes/${p.id}`));
      for (const p of a.participantes) {
        tx.set(db.doc(`rifa_participantes/${idParticipante(id.data, p.socioId)}`), {
          rifaId: id.data,
          socioId: p.socioId,
          anio: datos.anio,
          mes: datos.mes,
          valor: p.valor,
        });
      }
      tx.update(ref, {
        fecha: a.fecha,
        pozo: calcularPozo(a.participantes),
        numParticipantes: a.participantes.length,
        ...auditoria,
      });
    });
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}

/** Borra la rifa y todos sus aportes. */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/rifas/[id]">) {
  try {
    await requireAdmin(request);
    const id = esquemaIdRifa.safeParse((await ctx.params).id);
    if (!id.success) throw new ErrorHttp(400, mensajeError(id.error));

    const db = adminDb();
    await db.runTransaction(async (tx) => {
      const { ref, participantes } = await leerRifa(db, tx, id.data);
      for (const p of participantes) tx.delete(db.doc(`rifa_participantes/${p.id}`));
      tx.delete(ref);
    });
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
