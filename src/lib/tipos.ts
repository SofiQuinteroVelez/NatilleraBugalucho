// Todas las fechas se guardan como texto "YYYY-MM-DD" (hora de Colombia)
// para evitar problemas de zona horaria.

export interface ConfigNatillera {
  nombre: string;
  anio: number;
  fechaInicio: string; // primer sábado de la natillera
  fechaFin: string; // último sábado
  multaPorSemana: number;
  tasaInteresMensual: number; // 0.03 = 3% mensual
}

export interface Socio {
  id: string; // uid de Firebase Auth
  nombre: string;
  documento: string;
  telefono: string;
  email: string;
  cuotaSemanal: number;
  activo: boolean;
}

export interface Aporte {
  id: string;
  socioId: string;
  fechaSabado: string;
  valor: number;
  nota?: string;
  registradoPor?: string;
}

export interface Multa {
  id: string;
  socioId: string;
  fechaSabado: string;
  valor: number;
  pagada: boolean;
  fechaPago?: string | null;
}

export interface Prestamo {
  id: string;
  socioId: string;
  monto: number;
  tasaMensual: number;
  fechaDesembolso: string;
  saldoCapital: number;
  estado: "activo" | "pagado";
  nota?: string;
}

export interface Abono {
  id: string;
  fecha: string;
  abonoCapital: number;
  abonoInteres: number;
  registradoPor?: string;
}
