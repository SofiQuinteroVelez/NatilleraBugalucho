// Se ejecuta con el emulador: npm run test:reglas
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";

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
