import type { NextRequest } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { ErrorHttp, requireAdmin, respuestaError } from "@/lib/auth-servidor";
import { esquemaId, esquemaPagoPrestamo, mensajeError } from "@/lib/esquemas";
import { adminDb } from "@/lib/firebase-admin";
import { formatoPesos } from "@/lib/fechas";

/**
 * Registra un pago de un préstamo: interés (no cambia el saldo) o capital
 * (baja el saldo). Pago y saldo se guardan juntos en una transacción.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/prestamos/[id]/pagos">) {
  try {
    const admin = await requireAdmin(request);
    const id = esquemaId.safeParse((await ctx.params).id);
    if (!id.success) throw new ErrorHttp(400, mensajeError(id.error));
    const datos = esquemaPagoPrestamo.safeParse(await request.json().catch(() => null));
    if (!datos.success) throw new ErrorHttp(400, mensajeError(datos.error));
    const { tipo, valor, fecha, mesCubre, nota } = datos.data;

    const db = adminDb();
    const ref = db.doc(`prestamos/${id.data}`);
    const pagoId = await db.runTransaction(async (tx) => {
      const prestamo = await tx.get(ref);
      if (!prestamo.exists) throw new ErrorHttp(404, "El préstamo no existe");
      const p = prestamo.data()!;
      if (fecha < p.fechaDesembolso) throw new ErrorHttp(400, "La fecha del pago no puede ser anterior al desembolso");
      if (mesCubre < String(p.fechaDesembolso).slice(0, 7))
        throw new ErrorHttp(400, "El mes que cubre no puede ser anterior al mes del desembolso");

      const pagoRef = ref.collection("abonos").doc();
      tx.create(pagoRef, {
        prestamoId: id.data,
        socioId: p.socioId,
        tipo,
        valor,
        fecha,
        mesCubre,
        nota,
        registradoPor: admin.uid,
        creadoEn: FieldValue.serverTimestamp(),
      });
      if (tipo === "capital") {
        if (valor > p.saldoCapital) throw new ErrorHttp(400, `El abono a capital no puede superar el saldo (${formatoPesos(p.saldoCapital)})`);
        const saldo = p.saldoCapital - valor;
        tx.update(ref, { saldoCapital: saldo, estado: saldo === 0 ? "pagado" : "activo" });
      }
      return pagoRef.id;
    });
    return Response.json({ id: pagoId });
  } catch (e) {
    return respuestaError(e);
  }
}
