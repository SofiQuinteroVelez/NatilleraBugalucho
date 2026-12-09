import type { NextRequest } from "next/server";
import { ErrorHttp, requireAdmin, respuestaError } from "@/lib/auth-servidor";
import { esquemaId, mensajeError } from "@/lib/esquemas";
import { adminDb } from "@/lib/firebase-admin";

/**
 * Borra un pago y devuelve al saldo el capital que tenía. En un abono antiguo
 * (capital + interés en un mismo documento) se borran ambas partes.
 */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/prestamos/[id]/pagos/[pagoId]">) {
  try {
    await requireAdmin(request);
    const params = await ctx.params;
    const id = esquemaId.safeParse(params.id);
    const pagoId = esquemaId.safeParse(params.pagoId);
    if (!id.success) throw new ErrorHttp(400, mensajeError(id.error));
    if (!pagoId.success) throw new ErrorHttp(400, mensajeError(pagoId.error));

    const db = adminDb();
    const ref = db.doc(`prestamos/${id.data}`);
    const pagoRef = ref.collection("abonos").doc(pagoId.data);
    await db.runTransaction(async (tx) => {
      const [prestamo, pago] = await Promise.all([tx.get(ref), tx.get(pagoRef)]);
      if (!prestamo.exists) throw new ErrorHttp(404, "El préstamo no existe");
      if (!pago.exists) throw new ErrorHttp(404, "El pago no existe");
      const a = pago.data()!;
      const capital = a.tipo ? (a.tipo === "capital" ? a.valor : 0) : (a.abonoCapital ?? 0);
      if (capital > 0) {
        const p = prestamo.data()!;
        const saldo = Math.min(p.monto, p.saldoCapital + capital);
        tx.update(ref, { saldoCapital: saldo, estado: saldo === 0 ? "pagado" : "activo" });
      }
      tx.delete(pagoRef);
    });
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
