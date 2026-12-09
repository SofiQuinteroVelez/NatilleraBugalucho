// Números escritos a mano en campos de texto (formato colombiano: 1.500.000 y 2,5).

/** 1500000 → "1.500.000". null → "". */
export function formatearMiles(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "";
  return Math.trunc(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Lee un entero de pesos ignorando puntos, espacios y "$": "1.500.000" → 1500000. Vacío → null. */
export function leerEntero(texto: string): number | null {
  const digitos = texto.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 15);
  return digitos === "" ? null : Number(digitos);
}

/**
 * Lee un número con decimales escrito con coma o punto: "2,5" o "2.5" → 2.5.
 * Vacío o inválido → null.
 */
export function leerDecimal(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

/** Deja solo dígitos y un separador decimal (coma o punto) mientras se escribe. */
export function filtrarDecimal(texto: string): string {
  const s = texto.replace(/[^\d.,]/g, "");
  const i = s.search(/[.,]/);
  if (i === -1) return s;
  return s.slice(0, i + 1) + s.slice(i + 1).replace(/[.,]/g, "");
}

/** 2.5 → "2,5" para mostrar un decimal guardado. */
export function decimalATexto(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "";
  return String(+n.toFixed(4)).replace(".", ",");
}
