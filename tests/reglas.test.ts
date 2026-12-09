// Se ejecuta con el emulador: npm run test:reglas
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-natillera-reglas",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "config/natillera"), { nombre: "Natillera" });
    await setDoc(doc(db, "socios/ana"), { nombre: "Ana", cuotaSemanal: 20000 });
    await setDoc(doc(db, "socios/beto"), { nombre: "Beto", cuotaSemanal: 10000 });
    await setDoc(doc(db, "aportes/ana_2027-01-02"), { socioId: "ana", fechaSabado: "2027-01-02", valor: 20000 });
    await setDoc(doc(db, "aportes/beto_2027-01-02"), { socioId: "beto", fechaSabado: "2027-01-02", valor: 10000 });
    await setDoc(doc(db, "multas/beto_2027-01-09"), { socioId: "beto", valor: 2000, pagada: false });
    await setDoc(doc(db, "prestamos/p1"), { socioId: "beto", monto: 500000, saldoCapital: 500000 });
    await setDoc(doc(db, "prestamos/p1/abonos/a1"), { fecha: "2027-02-01", abonoCapital: 100000, abonoInteres: 15000 });
    await setDoc(doc(db, "rifas/2027-01"), {
      anio: 2027, mes: 1, fecha: "2027-01-30", valorBoleta: 10000, porcentajePremio: 50,
      pozo: 20000, numParticipantes: 2, ganadorSocioId: null, premioPagado: false,
    });
    await setDoc(doc(db, "rifa_participantes/2027-01_ana"), { rifaId: "2027-01", socioId: "ana", anio: 2027, mes: 1, valor: 10000 });
    await setDoc(doc(db, "rifa_participantes/2027-01_beto"), { rifaId: "2027-01", socioId: "beto", anio: 2027, mes: 1, valor: 10000 });
  });
});

const ana = () => env.authenticatedContext("ana").firestore();
const admin = () => env.authenticatedContext("admin", { admin: true }).firestore();
const anonimo = () => env.unauthenticatedContext().firestore();

describe("socio", () => {
  it("lee sus propios datos", async () => {
    await assertSucceeds(getDoc(doc(ana(), "socios/ana")));
    await assertSucceeds(getDoc(doc(ana(), "config/natillera")));
    await assertSucceeds(getDocs(query(collection(ana(), "aportes"), where("socioId", "==", "ana"))));
    await assertSucceeds(getDocs(query(collection(ana(), "prestamos"), where("socioId", "==", "ana"))));
    await assertSucceeds(getDocs(query(collection(ana(), "multas"), where("socioId", "==", "ana"))));
  });

  it("NO lee datos de otro socio", async () => {
    await assertFails(getDoc(doc(ana(), "socios/beto")));
    await assertFails(getDoc(doc(ana(), "aportes/beto_2027-01-02")));
    await assertFails(getDoc(doc(ana(), "multas/beto_2027-01-09")));
    await assertFails(getDoc(doc(ana(), "prestamos/p1")));
    await assertFails(getDocs(collection(ana(), "prestamos/p1/abonos")));
    await assertFails(getDocs(query(collection(ana(), "aportes"), where("socioId", "==", "beto"))));
    // Listar todo sin filtrar por su id también se rechaza.
    await assertFails(getDocs(collection(ana(), "aportes")));
    await assertFails(getDocs(collection(ana(), "socios")));
  });

  it("puede leer los abonos de su préstamo", async () => {
    const beto = env.authenticatedContext("beto").firestore();
    await assertSucceeds(getDocs(collection(beto, "prestamos/p1/abonos")));
  });

  it("NO puede escribir nada, ni siquiera lo suyo", async () => {
    await assertFails(setDoc(doc(ana(), "aportes/ana_2027-01-09"), { socioId: "ana", valor: 20000 }));
    await assertFails(setDoc(doc(ana(), "socios/ana"), { nombre: "Ana", cuotaSemanal: 1 }));
    await assertFails(setDoc(doc(ana(), "config/natillera"), { nombre: "X" }));
  });
});

describe("rifas", () => {
  it("el socio ve los totales de la rifa y solo SU aporte", async () => {
    await assertSucceeds(getDoc(doc(ana(), "rifas/2027-01")));
    await assertSucceeds(getDocs(query(collection(ana(), "rifas"), where("anio", "==", 2027))));
    await assertSucceeds(getDoc(doc(ana(), "rifa_participantes/2027-01_ana")));
    await assertSucceeds(
      getDocs(query(collection(ana(), "rifa_participantes"), where("socioId", "==", "ana"), where("anio", "==", 2027))),
    );
  });

  it("el socio NO ve los aportes de otro a la rifa", async () => {
    await assertFails(getDoc(doc(ana(), "rifa_participantes/2027-01_beto")));
    await assertFails(getDocs(query(collection(ana(), "rifa_participantes"), where("socioId", "==", "beto"))));
    await assertFails(getDocs(query(collection(ana(), "rifa_participantes"), where("rifaId", "==", "2027-01"))));
    await assertFails(getDocs(collection(ana(), "rifa_participantes")));
  });

  it("el socio NO escribe rifas ni aportes, ni siquiera los suyos", async () => {
    await assertFails(setDoc(doc(ana(), "rifas/2027-02"), { anio: 2027, mes: 2, pozo: 0 }));
    await assertFails(updateDoc(doc(ana(), "rifas/2027-01"), { ganadorSocioId: "ana" }));
    await assertFails(deleteDoc(doc(ana(), "rifas/2027-01")));
    await assertFails(updateDoc(doc(ana(), "rifa_participantes/2027-01_ana"), { valor: 999999 }));
    await assertFails(setDoc(doc(ana(), "rifa_participantes/2027-01_ana2"), { socioId: "ana", valor: 1 }));
  });

  it("la administradora lee todo, pero también escribe solo por el servidor", async () => {
    await assertSucceeds(getDocs(collection(admin(), "rifa_participantes")));
    await assertFails(updateDoc(doc(admin(), "rifas/2027-01"), { pozo: 1 }));
    await assertFails(setDoc(doc(admin(), "rifa_participantes/2027-01_ana"), { socioId: "ana", valor: 1 }));
  });

  it("solo la administradora consulta todos los abonos", async () => {
    await assertSucceeds(getDocs(collectionGroup(admin(), "abonos")));
    await assertFails(getDocs(collectionGroup(ana(), "abonos")));
  });

  it("sin sesión no se ven rifas", async () => {
    await assertFails(getDoc(doc(anonimo(), "rifas/2027-01")));
  });
});

describe("préstamos y pagos", () => {
  it("el socio ve sus préstamos y pagos, no los de otro", async () => {
    const beto = env.authenticatedContext("beto").firestore();
    await assertSucceeds(getDoc(doc(beto, "prestamos/p1")));
    await assertSucceeds(getDocs(collection(beto, "prestamos/p1/abonos")));
    await assertFails(getDoc(doc(ana(), "prestamos/p1")));
    await assertFails(getDocs(collection(ana(), "prestamos/p1/abonos")));
  });

  it("nadie escribe préstamos ni pagos desde el navegador (solo el servidor)", async () => {
    const beto = env.authenticatedContext("beto").firestore();
    await assertFails(updateDoc(doc(beto, "prestamos/p1"), { saldoCapital: 0 }));
    await assertFails(setDoc(doc(beto, "prestamos/p1/abonos/x"), { tipo: "capital", valor: 500000 }));
    await assertFails(setDoc(doc(admin(), "prestamos/p2"), { socioId: "ana", monto: 1 }));
    await assertFails(setDoc(doc(admin(), "prestamos/p1/abonos/x"), { tipo: "interes", valor: 1 }));
    await assertFails(deleteDoc(doc(admin(), "prestamos/p1/abonos/a1")));
  });
});

describe("administradora", () => {
  it("lee y escribe todo", async () => {
    await assertSucceeds(getDocs(collection(admin(), "aportes")));
    await assertSucceeds(getDocs(collection(admin(), "socios")));
    await assertSucceeds(getDocs(collection(admin(), "prestamos/p1/abonos")));
    await assertSucceeds(setDoc(doc(admin(), "aportes/ana_2027-01-09"), { socioId: "ana", valor: 20000 }));
    await assertSucceeds(setDoc(doc(admin(), "config/natillera"), { nombre: "Natillera 2027" }));
  });
});

describe("sin sesión", () => {
  it("no lee nada", async () => {
    await assertFails(getDoc(doc(anonimo(), "config/natillera")));
    await assertFails(getDoc(doc(anonimo(), "socios/ana")));
  });
});
