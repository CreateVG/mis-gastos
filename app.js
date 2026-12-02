// ============================================================
// Mis gastos · interfaz (calendario, día, presupuesto)
// ============================================================
import * as store from "./store.js";
import { CATS, MEDS, CFG0, sched, mk } from "./datos.js";

const TYPE = Object.fromEntries(CATS);
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const S = n => "S/ " + (Number(n) || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const S0 = n => "S/ " + Math.round(Number(n) || 0).toLocaleString("es-PE");
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

let today = new Date(); today.setHours(0, 0, 0, 0);
const st = { y: today.getFullYear(), m: today.getMonth(), sel: iso(today), cfg: CFG0, edit: null };
let ALL = [], lastMed = lsGet("mg-med") || "Efectivo";

// ---------- datos
const items = k => ALL.filter(x => x.d && x.d.slice(0, 7) === k);
const monthOf = d => d.slice(0, 7);
const sum = (a, f) => a.filter(f).reduce((t, x) => t + (+x.amt || 0), 0);
function lunchBudget(y, m) { let n = 0, s = 0; const D = new Date(y, m + 1, 0).getDate(); for (let i = 1; i <= D; i++) (new Date(y, m, i).getDay() === 0 ? s++ : n++); return n * st.cfg.lw + s * st.cfg.ls; }
const budgets = (y, m) => Object.assign({ "Almuerzo": lunchBudget(y, m) }, st.cfg.b);
function reload() {
  ALL = store.all();
  const c = store.getConfig();
  st.cfg = c ? { lw: +c.lw || CFG0.lw, ls: +c.ls || CFG0.ls, b: { ...CFG0.b, ...(c.b || {}) } } : CFG0;
  render(); renderSync();
}
const addItem = it => store.put({ ...it, id: it.id || uuid() });
function delItem(id) {
  const it = ALL.find(x => x.id === id); if (!it) return;
  store.remove(id);
  toast("Eliminado: " + it.cat + " " + S(it.amt), () => store.put(it));
}

// ---------- render
function render() {
  if ($("app").classList.contains("hide")) return;
  const { y, m } = st, k = mk(y, m), its = items(k), B = budgets(y, m);
  $("mlabel").textContent = MESES[m][0].toUpperCase() + MESES[m].slice(1) + " " + y;
  const cons = sum(its, x => TYPE[x.cat] === "Consumo"), bud = Object.values(B).reduce((a, b) => a + (+b || 0), 0), left = bud - cons;
  const night = its.filter(x => x.cat === "Cena fuera" || x.cat === "Delivery (Rappi)"), nightS = sum(night, () => 1);
  const inc = sum(its, x => TYPE[x.cat] === "Ingreso"), debt = sum(its, x => TYPE[x.cat] === "Deuda");
  const isCur = y === today.getFullYear() && m === today.getMonth(), dl = new Date(y, m + 1, 0).getDate() - today.getDate() + 1;
  $("title").textContent = its.length ? `Llevas ${S0(cons)} de ${S0(bud)} este mes` : "Aún no hay gastos anotados este mes";
  $("subt").textContent = isCur ? (left >= 0 ? `Te quedan ${S(left)} de presupuesto: ${S(left / dl)} por día hasta fin de mes.` : `Te pasaste ${S(-left)} del presupuesto del mes.`) : "Toca un día para ver y anotar lo que gastaste.";
  $("stats").innerHTML = [
    ["key" + (left < 0 ? " over" : ""), "Queda del presupuesto", S(left)],
    ["", "Consumo del mes", S(cons)],
    ["", "Cenas fuera + delivery", `${S(nightS)} · ${night.length} ${night.length === 1 ? "vez" : "veces"}`],
    ["", "Ingresos / pagos de deuda", `${S0(inc)} / ${S0(debt)}`],
  ].map(([c, a, b]) => `<div class="st ${c}"><small>${a}</small><strong>${esc(b)}</strong></div>`).join("");

  const first = new Date(y, m, 1), off = (first.getDay() + 6) % 7, D = new Date(y, m + 1, 0).getDate(), sc = sched(y, m);
  const per = {}; its.forEach(x => { if (TYPE[x.cat] === "Consumo") per[x.d] = (per[x.d] || 0) + (+x.amt || 0); });
  const max = Math.max(40, ...Object.values(per).filter(v => v < 200));
  let h = ["L","M","M","J","V","S","D"].map(d => `<div class="dow">${d}</div>`).join("");
  for (let i = 0; i < off; i++) h += `<div class="day out" aria-hidden="true"></div>`;
  for (let d = 1; d <= D; d++) {
    const ds = k + "-" + pad(d), v = per[ds] || 0, pc = Math.min(100, Math.round(v / max * 85)), tg = sc.filter(s => s.day === d);
    const nn = its.some(x => x.d === ds && (x.cat === "Cena fuera" || x.cat === "Delivery (Rappi)"));
    const done = s => its.some(x => x.sched === s.key);
    h += `<button class="day${ds === iso(today) ? " today" : ""}${ds === st.sel ? " sel" : ""}" data-d="${ds}" style="background:color-mix(in srgb,var(--hl) ${pc}%,var(--bg))" aria-label="${d} de ${MESES[m]}, gastado ${S(v)}">
      <span class="n">${d}</span>${nn ? '<span class="moon"></span>' : ""}
      ${tg.map(s => `<span class="tag${s.kind === "ingreso" ? " in" : ""}${done(s) ? " ok" : ""}">${esc(s.label)}</span>`).join("")}
      <span class="dots">${tg.map(s => `<i class="dot${s.kind === "ingreso" ? " in" : ""}"></i>`).join("")}</span>
      <span class="amt">${v ? S0(v) : ""}</span></button>`;
  }
  $("cal").innerHTML = h;
  renderPanel();

  const cats = CATS.filter(([, t]) => t === "Consumo").map(([c]) => c).filter(c => (+B[c] || 0) > 0 || its.some(x => x.cat === c));
  $("bars").innerHTML = cats.map(c => {
    const sp = sum(its, x => x.cat === c), b = +B[c] || 0, p = b ? Math.min(100, sp / b * 100) : (sp ? 100 : 0);
    return `<div class="bar"><span>${esc(c)}</span><div class="track"><div class="fill${sp > b ? " red" : ""}" style="width:${p}%"></div></div><span class="v">${S0(sp)} / ${S0(b)}</span></div>`;
  }).join("");

  const tot = [...Array(12)].map((_, i) => sum(items(mk(y, i)), x => TYPE[x.cat] === "Consumo")), mx = Math.max(1, ...tot);
  $("yrt").textContent = "Consumo por mes en " + y;
  $("yr").innerHTML = tot.map((t, i) => `<button class="${i === m ? "on" : ""}" data-m="${i}" aria-label="${MESES[i]}: ${S(t)}"><span>${t ? S0(t).replace("S/ ", "") : ""}</span><div class="col" style="height:${Math.round(t / mx * 100)}px"></div><span>${MESES[i].slice(0, 3)}</span></button>`).join("");
}

function renderPanel() {
  const ds = st.sel, dt = new Date(ds + "T00:00:00"), k = monthOf(ds), all = items(k), its = all.filter(x => x.d === ds);
  const sc = sched(dt.getFullYear(), dt.getMonth()).filter(s => s.day === dt.getDate());
  const e = st.edit ? its.find(x => x.id === st.edit) : null, sun = dt.getDay() === 0;
  const day = sum(its, x => TYPE[x.cat] === "Consumo"), free = its.filter(x => !x.sched);
  $("panel").innerHTML = `<h2>${DIAS[dt.getDay()]} ${dt.getDate()} de ${MESES[dt.getMonth()]}</h2>
   <div class="note">Gastado este día: <b>${S(day)}</b></div>
   ${sc.length ? `<div style="margin-top:12px"><b style="font-size:14px">Programado para este día</b>${sc.map((s, i) => {
     const done = all.find(x => x.sched === s.key);
     return `<div class="sch"><span>${esc(s.label)}</span>${done ? `<span class="m">${S(done.amt)}</span><button class="ic" data-undo="${esc(done.id)}" aria-label="Desmarcar">↺</button>` : `<input type="number" step="0.01" inputmode="decimal" id="sa${i}" value="${s.amt ?? ""}" placeholder="Monto" aria-label="Monto ${esc(s.label)}"><button data-mark="${i}">${s.kind === "ingreso" ? "Recibido" : "Pagado"}</button>`}</div>`;
   }).join("")}</div>` : ""}
   ${free.length ? `<ul class="list">${free.map(x => `<li><div><div>${esc(x.desc || x.cat)}</div><div class="d">${esc(x.cat)} · ${esc(x.med)}</div></div><span class="m">${S(x.amt)}</span><span><button class="ic" data-edit="${esc(x.id)}" aria-label="Editar">✎</button> <button class="ic" data-del="${esc(x.id)}" aria-label="Eliminar">×</button></span></li>`).join("")}</ul>` : `<p class="empty">Nada anotado este día todavía.</p>`}
   <div class="quick" aria-label="Atajos">
     <button data-q="Almuerzo|${sun ? st.cfg.ls : st.cfg.lw}|Menú">Almuerzo ${S0(sun ? st.cfg.ls : st.cfg.lw)}</button>
     <button data-q="Cena fuera||">Cena fuera</button><button data-q="Delivery (Rappi)||Rappi">Rappi</button>
     <button data-q="Snacks / antojos||">Antojo</button><button data-q="Viajes (provincia)|25|Pasaje">Pasaje S/ 25</button>
     <button data-q="Viajes (provincia)||Taxi terminal">Taxi</button>
   </div>
   <form id="f">
     <label>Categoría<select id="fc">${CATS.map(([c]) => `<option${(e ? e.cat : "Almuerzo") === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
     <label>Monto (S/)<input id="fa" type="number" step="0.01" min="0" inputmode="decimal" required value="${e ? e.amt : ""}"></label>
     <label class="full">Descripción<input id="fd" maxlength="80" value="${esc(e ? e.desc : "")}" placeholder="Ej.: hamburguesa, menú, Rappi pollo"></label>
     <label>Medio de pago<select id="fm">${MEDS.map(x => `<option${(e ? e.med : lastMed) === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
     <label>Fecha<input id="fdt" type="date" value="${ds}"></label>
     <button class="pri full" type="submit">${e ? "Guardar cambios" : "Agregar gasto"}</button>
     ${e ? '<button type="button" class="full" id="cancel">Cancelar edición</button>' : ""}
   </form>
   <div class="tools" style="margin-top:12px"><button id="wk">Completar almuerzos de esta semana</button></div>
   <p class="note">Si pagas con tarjeta, anota el consumo con su medio (Visa Light o Qore). Cuando pagues la tarjeta el 22, márcalo arriba: cuenta como pago de deuda, no como gasto nuevo.</p>`;
  $("f").onsubmit = ev => {
    ev.preventDefault();
    const amt = parseFloat($("fa").value); if (!(amt > 0)) { $("fa").focus(); return; }
    const it = { d: $("fdt").value || ds, cat: $("fc").value, desc: $("fd").value.trim(), med: $("fm").value, amt: Math.round(amt * 100) / 100 };
    lastMed = it.med; lsSet("mg-med", lastMed);
    if (e) { st.edit = null; it.id = e.id; }
    st.sel = it.d; addItem(it);
    toast("Guardado: " + it.cat + " " + S(it.amt));
  };
  if ($("cancel")) $("cancel").onclick = () => { st.edit = null; renderPanel(); };
}

function renderSync() {
  const s = store.status(), el = $("sync");
  let t, warn = false;
  if (s.mode === "demo") { t = "Modo demo · solo este navegador"; warn = true; }
  else if (s.lastErr) { t = "⚠ " + s.lastErr; warn = true; }
  else if (s.pending) { t = `${s.pending} por subir${s.online ? "…" : " · sin conexión"}`; warn = !s.online; }
  else if (!s.online) t = "Sin conexión · todo guardado";
  else t = s.lastSync ? "Sincronizado " + s.lastSync.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }) : "Conectando…";
  el.textContent = t; el.classList.toggle("warn", warn);
  $("banner").innerHTML = s.mode === "demo" ? `<div class="banner">Modo demo: aún no pegaste los datos de Supabase en config.js. Lo que anotes se queda solo en este navegador.</div>` : "";
}

// ---------- eventos
document.addEventListener("click", ev => {
  const t = ev.target.closest("button"); if (!t || t.closest("#login")) return;
  if (t.dataset.d) { st.sel = t.dataset.d; st.edit = null; render(); if (innerWidth < 900) $("panel").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (t.dataset.m) { st.m = +t.dataset.m; render(); return; }
  if (t.dataset.del) { delItem(t.dataset.del); return; }
  if (t.dataset.edit) { st.edit = t.dataset.edit; renderPanel(); $("fa").focus(); return; }
  if (t.dataset.undo) { store.remove(t.dataset.undo); return; }
  if (t.dataset.mark !== undefined) {
    const dt = new Date(st.sel + "T00:00:00"), s = sched(dt.getFullYear(), dt.getMonth()).filter(x => x.day === dt.getDate())[+t.dataset.mark];
    const inp = $("sa" + t.dataset.mark), a = parseFloat(inp.value); if (!(a > 0)) { inp.focus(); return; }
    addItem({ d: st.sel, cat: s.cat, desc: s.label, med: "Débito", amt: Math.round(a * 100) / 100, sched: s.key }); return;
  }
  if (t.dataset.q !== undefined) {
    const [c, a, d] = t.dataset.q.split("|"); $("fc").value = c; $("fd").value = d || ""; $("fa").value = a || "";
    if (a) $("f").requestSubmit(); else $("fa").focus(); return;
  }
  if (t.id === "wk") {
    const d0 = new Date(st.sel + "T00:00:00"); d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7)); let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(d0); d.setDate(d0.getDate() + i); if (d > today) break; const ds = iso(d);
      if (!ALL.some(x => x.d === ds && x.cat === "Almuerzo")) { addItem({ d: ds, cat: "Almuerzo", desc: "Menú", med: lastMed, amt: d.getDay() === 0 ? st.cfg.ls : st.cfg.lw }); n++; }
    }
    toast(n ? `Agregué ${n} almuerzo${n > 1 ? "s" : ""}. Borra los días que no almorzaste fuera.` : "Esa semana ya tiene todos los almuerzos.");
  }
});
$("prev").onclick = () => { st.m--; if (st.m < 0) { st.m = 11; st.y--; } render(); };
$("next").onclick = () => { st.m++; if (st.m > 11) { st.m = 0; st.y++; } render(); };
$("todayb").onclick = () => { today = new Date(); today.setHours(0, 0, 0, 0); st.y = today.getFullYear(); st.m = today.getMonth(); st.sel = iso(today); render(); };
document.addEventListener("keydown", e => { if (e.target.closest("input,select,textarea,dialog") || $("app").classList.contains("hide")) return; if (e.key === "ArrowLeft") $("prev").click(); if (e.key === "ArrowRight") $("next").click(); });

const rowsTSV = list => [...list].sort((a, b) => a.d < b.d ? -1 : 1).map(x => [x.d.split("-").reverse().join("/"), x.cat, (x.desc || "").replace(/[\t\n]/g, " "), x.med, String(x.amt)].join("\t")).join("\n");
$("copy").onclick = async () => {
  const rows = rowsTSV(items(mk(st.y, st.m)));
  if (!rows) { toast("Este mes no tiene movimientos."); return; }
  try { await navigator.clipboard.writeText(rows); toast("Copiado. Pégalo en la hoja Registro del Excel."); } catch (e) { toast("Tu navegador no permitió copiar."); }
};
$("csv").onclick = () => {
  const q = v => /[",;\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v;
  const body = "Fecha,Categoría,Descripción,Medio,Monto\n" + [...ALL].sort((a, b) => a.d < b.d ? -1 : 1).map(x => [x.d, x.cat, x.desc || "", x.med, x.amt].map(q).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" }));
  a.download = `mis-gastos-${iso(today)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$("cfgb").onclick = () => {
  const c = st.cfg;
  $("cfgf").innerHTML = `<h2 style="margin:0 0 6px">Presupuesto mensual</h2><p class="note">El almuerzo se calcula solo con los precios de abajo y los días del mes.</p>
  <div class="grid2"><label>Almuerzo lun–sáb<input type="number" step="0.5" id="c_lw" value="${c.lw}"></label><label>Almuerzo domingo<input type="number" step="0.5" id="c_ls" value="${c.ls}"></label>
  ${Object.keys(CFG0.b).map((n, i) => `<label>${esc(n)}<input type="number" step="0.01" id="c_b${i}" value="${c.b[n] ?? 0}"></label>`).join("")}</div>
  <div class="tools"><button class="pri" value="ok" id="c_ok">Guardar</button><button value="no">Cancelar</button></div>`;
  $("dlg").showModal();
  $("c_ok").onclick = () => {
    const b = {}; Object.keys(CFG0.b).forEach((n, i) => b[n] = Math.max(0, parseFloat($("c_b" + i).value) || 0));
    store.saveConfig({ lw: parseFloat($("c_lw").value) || CFG0.lw, ls: parseFloat($("c_ls").value) || CFG0.ls, b });
  };
};
$("out").onclick = async () => {
  const p = store.status().pending;
  if (p && !confirmBox) { confirmBox = true; toast(`Tienes ${p} cambio(s) sin subir. Conéctate antes de salir, o toca "Cerrar sesión" otra vez para salir igual.`); setTimeout(() => confirmBox = false, 6000); return; }
  await store.signOut(); showLogin();
};
let confirmBox = false;

let tt;
function toast(msg, undo) {
  document.querySelector(".toast")?.remove(); clearTimeout(tt);
  const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status");
  const s = document.createElement("span"); s.textContent = msg; d.append(s);
  if (undo) { const b = document.createElement("button"); b.textContent = "Deshacer"; b.onclick = () => { undo(); d.remove(); }; d.append(b); }
  document.body.append(d); tt = setTimeout(() => d.remove(), 5000);
}

// ---------- login
function showLogin() { $("app").classList.add("hide"); $("login").classList.remove("hide"); }
function showApp() { $("login").classList.add("hide"); $("app").classList.remove("hide"); reload(); }
async function doAuth(fn) {
  const email = $("le").value.trim(), pw = $("lp").value;
  if (!email || pw.length < 6) { $("lm").textContent = "Escribe tu correo y una contraseña de al menos 6 caracteres."; return; }
  $("lm").textContent = "Un momento…";
  const err = await fn(email, pw);
  $("lm").textContent = err || "";
}
$("lf").onsubmit = e => { e.preventDefault(); doAuth(store.signIn); };
$("lsu").onclick = () => doAuth(store.signUp);

// ---------- arranque
store.onChange(() => { if (!$("app").classList.contains("hide")) reload(); });
store.onAuth(session => session ? showApp() : showLogin());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { const t = new Date(); t.setHours(0, 0, 0, 0); if (+t !== +today) { today = t; render(); } } });

(async () => {
  const r = await store.init();
  if (r.mode === "demo" || r.session) showApp(); else showLogin();
})();

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
