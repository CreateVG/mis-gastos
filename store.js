// ============================================================
// Guardado: Supabase en la nube + copia local para usar sin señal.
// Cada cambio se guarda primero en el teléfono/laptop y se sube
// cuando hay conexión (cola "outbox"). No necesitas tocar este archivo.
// ============================================================
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

export const SB_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm";

let sb = null, uid = null, mode = "demo";
let cache = { items: {}, cfg: null }, outbox = [];
let flushing = false, lastErr = "", lastSync = null, wired = false;
const changeL = new Set(), authL = new Set();

const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const key = n => `mg-${n}-${uid || "demo"}`;
function loadLocal() { cache = lsGet(key("cache")) || { items: {}, cfg: null }; outbox = lsGet(key("outbox")) || []; }
function saveLocal() { lsSet(key("cache"), cache); lsSet(key("outbox"), outbox); }
const emit = () => changeL.forEach(f => { try { f(); } catch (e) { console.error(e); } });

export const onChange = f => changeL.add(f);
export const onAuth = f => authL.add(f);
export const all = () => Object.values(cache.items);
export const getConfig = () => cache.cfg;
export const status = () => ({ mode, pending: outbox.length, online: navigator.onLine, lastSync, lastErr, cloud: !!sb });

const toRow = it => ({
  id: it.id, user_id: uid, fecha: it.d, categoria: it.cat, descripcion: it.desc || "",
  medio: it.med, monto: it.amt, programado: it.sched || null, actualizado: new Date().toISOString(),
});
const fromRow = r => {
  const it = { id: r.id, d: r.fecha, cat: r.categoria, desc: r.descripcion || "", med: r.medio, amt: Number(r.monto) };
  if (r.programado) it.sched = r.programado;
  return it;
};
const isNet = e => !e || !e.code || /fetch|network|load failed|timeout/i.test(e.message || "");

function setUser(session) {
  uid = session?.user?.id || null;
  if (uid) { loadLocal(); lsSet("mg-last-uid", uid); } else { cache = { items: {}, cfg: null }; outbox = []; }
}

export async function init() {
  const ok = SUPABASE_URL && !SUPABASE_URL.includes("TU-PROYECTO") && SUPABASE_KEY && !SUPABASE_KEY.includes("TU-CLAVE");
  if (!ok) { mode = "demo"; uid = null; loadLocal(); return { mode }; }
  mode = "cloud";
  try {
    const { createClient } = await import(SB_URL);
    sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  } catch (e) {
    // Sin señal y sin la librería en caché: seguimos con la última cuenta usada.
    uid = lsGet("mg-last-uid");
    if (uid) loadLocal();
    wire();
    return { mode, session: uid ? { offline: true } : null };
  }
  const { data } = await sb.auth.getSession();
  setUser(data.session);
  sb.auth.onAuthStateChange((ev, session) => {
    const prev = uid;
    setUser(session);
    if (uid !== prev) authL.forEach(f => f(session));
    if (uid) setTimeout(sync, 0);
  });
  wire();
  if (uid) setTimeout(sync, 0);
  return { mode, session: data.session };
}

function wire() {
  if (wired) return; wired = true;
  addEventListener("online", () => { emit(); sync(); });
  addEventListener("offline", emit);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sync(); });
  setInterval(() => { if (outbox.length) flush(); }, 60000);
}

// ---------- escribir (siempre local primero)
function queue(op) { outbox.push(op); saveLocal(); emit(); flush(); }
export function put(item) { cache.items[item.id] = item; queue({ t: "put", item }); }
export function remove(id) { delete cache.items[id]; queue({ t: "del", id }); }
export function saveConfig(cfg) { cache.cfg = cfg; queue({ t: "cfg", cfg }); }

async function flush() {
  if (!sb || !uid || flushing || !navigator.onLine) return;
  flushing = true;
  try {
    while (outbox.length) {
      const op = outbox[0];
      let res;
      if (op.t === "put") res = await sb.from("movimientos").upsert(toRow(op.item));
      else if (op.t === "del") res = await sb.from("movimientos").delete().eq("id", op.id);
      else res = await sb.from("configuracion").upsert({ user_id: uid, datos: op.cfg, actualizado: new Date().toISOString() });
      const e = res && res.error;
      if (e) {
        // Sin conexión o sesión vencida: lo dejamos en cola y reintentamos luego.
        if (isNet(e) || e.code === "PGRST301" || e.code === "42501" || /jwt/i.test(e.message || "")) { lastErr = isNet(e) ? "" : e.message; break; }
        // Error del dato (no se arreglará reintentando): lo sacamos de la cola y avisamos.
        lastErr = "No se pudo guardar un movimiento: " + e.message;
        console.warn(e, op);
      } else lastErr = "";
      outbox.shift(); saveLocal();
    }
  } finally { flushing = false; emit(); }
}

async function pull() {
  if (!sb || !uid || !navigator.onLine || outbox.length) return;
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("movimientos")
      .select("id,fecha,categoria,descripcion,medio,monto,programado")
      .eq("user_id", uid).order("fecha").order("id").range(from, from + 999);
    if (error) { if (!isNet(error)) lastErr = error.message; return; }
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const { data: c, error: ce } = await sb.from("configuracion").select("datos").eq("user_id", uid).maybeSingle();
  if (outbox.length) return; // anotaste algo mientras bajaba: se reintenta en el próximo sync
  cache.items = Object.fromEntries(rows.map(r => [r.id, fromRow(r)]));
  if (!ce && c) cache.cfg = c.datos;
  lastSync = new Date();
  saveLocal();
}

export async function sync() { await flush(); await pull(); emit(); }

// ---------- cuenta
const tr = m => /invalid login/i.test(m) ? "Correo o contraseña incorrectos."
  : /not confirmed/i.test(m) ? "Aún no confirmas tu correo. Revisa tu bandeja (y spam)."
  : /already registered/i.test(m) ? "Ese correo ya tiene cuenta. Usa Entrar."
  : /password/i.test(m) && /6|characters/i.test(m) ? "La contraseña debe tener al menos 6 caracteres."
  : /signups? not allowed|disabled/i.test(m) ? "El registro de cuentas nuevas está desactivado."
  : m;

export async function signIn(email, password) {
  if (!sb) return "Sin conexión. Inténtalo cuando tengas señal.";
  const { error } = await sb.auth.signInWithPassword({ email, password });
  return error ? tr(error.message) : null;
}
export async function signUp(email, password) {
  if (!sb) return "Sin conexión. Inténtalo cuando tengas señal.";
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) return tr(error.message);
  return data.session ? null : "Te enviamos un correo para confirmar tu cuenta. Ábrelo desde este mismo dispositivo y luego entra.";
}
export async function signOut() { if (sb) await sb.auth.signOut(); }
