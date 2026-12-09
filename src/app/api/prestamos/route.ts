import { FieldValue } from "firebase-admin/firestore";
import { ErrorHttp, requireAdmin, respuestaError } from "@/lib/auth-servidor";
import { esquemaNuevoPrestamo, mensajeError } from "@/lib/esquemas";
import { adminDb } from "@/lib/firebase-admin";

/** Registra un préstamo. Solo la administradora; las reglas no dejan escribir préstamos desde el navegador. */
export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const datos = esquemaNuevoPrestamo.safeParse(await request.json().catch(() => null));
    if (!datos.success) throw new ErrorHttp(400, mensajeError(datos.error));
    const { socioId, monto, tasaPct, fecha, nota } = datos.data;

    const db = adminDb();
    const socio = await db.doc(`socios/${socioId}`).get();
    if (!socio.exists) throw new ErrorHttp(400, "El socio no existe");

    const ref = await db.collection("prestamos").add({
      socioId,
      monto,
      // 2,5 % → 0.025, sin errores de coma flotante.
      tasaMensual: Math.round(tasaPct * 10_000) / 1_000_000,
      fechaDesembolso: fecha,
      saldoCapital: monto,
      estado: "activo",
      nota,
      creadoEn: FieldValue.serverTimestamp(),
      creadoPor: admin.uid,
    });
    return Response.json({ id: ref.id });
  } catch (e) {
    return respuestaError(e);
  }
}
