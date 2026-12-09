import { FieldValue } from "firebase-admin/firestore";
import { ErrorHttp, requireAdmin, respuestaError } from "@/lib/auth-servidor";
import { esquemaNuevaRifa, mensajeError } from "@/lib/esquemas";
import { adminDb } from "@/lib/firebase-admin";
import { calcularPozo, idParticipante, idRifa, parametrosRifa } from "@/lib/rifas";

/**
 * Crea la rifa de un mes con sus participantes. Solo la administradora.
 * Las reglas de Firestore no dejan escribir rifas desde el navegador: todo pasa por aquí.
 */
export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const datos = esquemaNuevaRifa.safeParse(await request.json().catch(() => null));
    if (!datos.success) throw new ErrorHttp(400, mensajeError(datos.error));
    const { anio, mes, fecha, participantes } = datos.data;

    const db = adminDb();
    const id = idRifa(anio, mes);
    await db.runTransaction(async (tx) => {
      const ref = db.doc(`rifas/${id}`);
      const [existente, config, ...socios] = await tx.getAll(
        ref,
        db.doc("config/natillera"),
        ...participantes.map((p) => db.doc(`socios/${p.socioId}`)),
      );
      if (existente.exists) throw new ErrorHttp(409, "Ya existe una polla para ese mes");
      if (socios.some((s) => !s.exists)) throw new ErrorHttp(400, "Uno de los participantes no es socio");

      const { valorBoleta, porcentajePremio } = parametrosRifa(config.data());
      tx.create(ref, {
        anio,
        mes,
        fecha,
        valorBoleta,
        porcentajePremio,
        pozo: calcularPozo(participantes),
        numParticipantes: participantes.length,
        ganadorSocioId: null,
        premioPagado: false,
        fechaPagoPremio: null,
        creadoEn: FieldValue.serverTimestamp(),
        creadoPor: admin.uid,
      });
      for (const p of participantes) {
        tx.create(db.doc(`rifa_participantes/${idParticipante(id, p.socioId)}`), {
          rifaId: id,
          socioId: p.socioId,
          anio,
          mes,
          valor: p.valor,
        });
      }
    });
    return Response.json({ id });
  } catch (e) {
    return respuestaError(e);
  }
}
