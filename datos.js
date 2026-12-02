// ============================================================
// Datos fijos de la app. Puedes editarlos desde GitHub.
// ============================================================

// Categorías y su tipo (Consumo, Ingreso, Deuda, Ahorro). Mismas que tu Excel.
export const CATS = [
  ["Almuerzo", "Consumo"], ["Cena fuera", "Consumo"], ["Delivery (Rappi)", "Consumo"],
  ["Snacks / antojos", "Consumo"], ["Transporte", "Consumo"], ["Viajes (provincia)", "Consumo"],
  ["Entretenimiento", "Consumo"], ["Suscripciones", "Consumo"], ["Celular", "Consumo"],
  ["Compras ocasionales", "Consumo"], ["Salud / cuidado", "Consumo"], ["Alquiler", "Consumo"],
  ["Otros", "Consumo"], ["Ingreso", "Ingreso"], ["Cuota préstamo", "Deuda"],
  ["Pago tarjeta", "Deuda"], ["Ahorro", "Ahorro"],
];

export const MEDS = ["Efectivo", "Yape / Plin", "Débito", "Visa Light", "BCP Qore"];

// Presupuesto inicial (se cambia desde la app con "Ajustar presupuesto").
// El almuerzo se calcula solo: días lun–sáb × lw + domingos × ls.
export const CFG0 = {
  lw: 12, ls: 13,
  b: {
    "Alquiler": 280, "Cena fuera": 80, "Delivery (Rappi)": 60, "Snacks / antojos": 30,
    "Transporte": 0, "Viajes (provincia)": 50, "Entretenimiento": 50, "Suscripciones": 9.18,
    "Celular": 35.9, "Compras ocasionales": 50, "Salud / cuidado": 0, "Otros": 30,
  },
};

const pad = n => String(n).padStart(2, "0");
export const mk = (y, m) => y + "-" + pad(m + 1);

// Último viernes del mes (día aproximado de tu sueldo)
function lastFri(y, m) { const d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() + 2) % 7)); return d.getDate(); }

// Pagos e ingresos programados, según tu situación a diciembre 2026.
// amt: null = el monto lo escribes tú al marcarlo.
export function sched(y, m) {
  const k = mk(y, m), L = [];
  if (k < "2026-12") return L;
  const add = (day, label, cat, amt, kind = "pago") => L.push({ key: k + "|" + label, day, label, cat, amt, kind });

  if (k <= "2028-11") add(2, "Cuota préstamo laptop", "Cuota préstamo", 250.66);
  if (k === "2026-12") add(3, "Alquiler de noviembre", "Alquiler", 280);
  add(20, "Celular", "Celular", k === "2026-12" ? 56.9 : 35.9);
  const qore = { "2026-12": 498.66, "2027-01": 307.48, "2027-02": 307.48, "2027-03": 307.48, "2027-04": 66.65 }[k];
  add(22, "BCP Qore", "Pago tarjeta", qore ?? null);
  add(22, "Visa Light", "Pago tarjeta", k === "2026-12" ? 405.26 : null);
  add(28, "Alquiler", "Alquiler", 280);
  if (m === 11 || m === 6) add(15, "Gratificación (estimada)", "Ingreso", 1744, "ingreso");
  add(k === "2026-12" ? 24 : lastFri(y, m), "Sueldo", "Ingreso", 2836.16, "ingreso");
  return L;
}
