// Uso: npm run comparar-intereses [-- AAAA-MM-DD]
// SOLO LECTURA: no escribe nada en Firestore.
// Compara, préstamo por préstamo, el interés pendiente con el cálculo anterior
// (diario, mes = 30 días) y con el nuevo (mes o fracción), y revisa que el saldo
// de capital guardado coincida con la suma de los pagos de capital.
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { formatoPesos, hoyISO } from "../src/lib/fechas";
import { estadoPrestamo, normalizarPagos } from "../src/lib/prestamos";
import { estadoPrestamoDiario } from "../src/lib/prestamos-legado";
import type { Abono, Prestamo } from "../src/lib/tipos";

const hoy = process.argv[2] ?? hoyISO();
const projectId = process.env.FIREBASE_PROJECT_ID;
initializeApp(
  process.env.FIRESTORE_EMULATOR_HOST
    ? { projectId }
    : {
        credential: cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
        }),
      },
);
const db = getFirestore();

async function main() {
  const [prestamos, socios] = await Promise.all([db.collection("prestamos").get(), db.collection("socios").get()]);
  const nombre = new Map(socios.docs.map((d) => [d.id, String(d.get("nombre") ?? d.id)]));
  console.log(`Proyecto ${projectId} · fecha de cálculo ${hoy} · ${prestamos.size} préstamo(s)\n`);

  const filas = [];
  let totalAntes = 0;
  let totalAhora = 0;
  for (const doc of prestamos.docs) {
    const p = { id: doc.id, ...doc.data() } as Prestamo;
    const abonos = (await doc.ref.collection("abonos").get()).docs.map((d) => ({ id: d.id, ...d.data() }) as Abono);
    const antes = estadoPrestamoDiario(p, abonos, hoy);
    const ahora = estadoPrestamo(p, normalizarPagos(abonos), hoy);
    totalAntes += antes.interesPendiente;
    totalAhora += ahora.interesPendiente;
    filas.push({
      socio: nombre.get(p.socioId) ?? p.socioId,
      desembolso: p.fechaDesembolso,
      monto: formatoPesos(p.monto),
      tasa: `${+(p.tasaMensual * 100).toFixed(4)} %`,
      abonos: abonos.length,
      "saldo guardado": formatoPesos(p.saldoCapital),
      "saldo por pagos": formatoPesos(ahora.saldoCapital),
      "¿cuadra?": p.saldoCapital === ahora.saldoCapital ? "sí" : "NO",
      "pendiente antes": formatoPesos(antes.interesPendiente),
      "pendiente nuevo": formatoPesos(ahora.interesPendiente),
      diferencia: formatoPesos(ahora.interesPendiente - antes.interesPendiente),
    });
  }
  console.table(filas);
  console.log(`\nInterés pendiente total: antes ${formatoPesos(totalAntes)} → nuevo ${formatoPesos(totalAhora)}`);
  const descuadres = filas.filter((f) => f["¿cuadra?"] === "NO").length;
  console.log(descuadres ? `⚠ ${descuadres} préstamo(s) con saldo que no cuadra: revísalos.` : "✔ Todos los saldos de capital cuadran.");
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
