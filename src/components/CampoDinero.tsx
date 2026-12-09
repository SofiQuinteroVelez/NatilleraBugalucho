"use client";

import { useLayoutEffect, useRef } from "react";
import { filtrarDecimal, formatearMiles, leerEntero } from "@/lib/numeros";

type PropsInput = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode">;

/**
 * Campo de pesos. Es de texto (no type="number") para evitar la validación
 * nativa del navegador con min/step, que rechazaba montos como 100000.
 * Muestra miles con punto (1.500.000) mientras se escribe y entrega el número limpio.
 */
export function CampoDinero({
  value,
  onChange,
  className = "input",
  ...props
}: PropsInput & { value: number | null; onChange: (n: number | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  // Cuántos dígitos había antes del cursor: tras reformatear, el cursor vuelve después del mismo dígito.
  const digitosAntes = useRef<number | null>(null);
  const texto = formatearMiles(value);

  useLayoutEffect(() => {
    const el = ref.current;
    const n = digitosAntes.current;
    if (!el || n === null || document.activeElement !== el) return;
    let pos = 0;
    for (let vistos = 0; pos < texto.length && vistos < n; pos++) if (/\d/.test(texto[pos])) vistos++;
    el.setSelectionRange(pos, pos);
    digitosAntes.current = null;
  }, [texto]);

  return (
    <input
      {...props}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={`${className} tabular-nums`}
      value={texto}
      onChange={(e) => {
        const crudo = e.target.value;
        const cursor = e.target.selectionStart ?? crudo.length;
        digitosAntes.current = crudo.slice(0, cursor).replace(/\D/g, "").replace(/^0+/, "").length;
        onChange(leerEntero(crudo));
      }}
    />
  );
}

/** Campo para porcentajes con decimales (2,5). Guarda el texto; se lee con leerDecimal al enviar. */
export function CampoDecimal({
  value,
  onChange,
  className = "input",
  ...props
}: PropsInput & { value: string; onChange: (texto: string) => void }) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className={`${className} tabular-nums`}
      value={value}
      onChange={(e) => onChange(filtrarDecimal(e.target.value))}
    />
  );
}
