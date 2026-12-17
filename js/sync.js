// Sincronización entre dispositivos sin cuentas ni servidores propios:
// tus datos viajan CIFRADOS (AES-GCM) a un gist privado de tu GitHub.
// Cada dispositivo solo necesita tu "código de sincronización" (un token de
// GitHub con permiso "gist"). La misma clave cifra los datos.
import { S, replace, onChange, STAMPED } from './store.js';

const CFG_KEY = 'napo-daily:sync';
const API = 'https://api.github.com';
const DESC = 'Napo Daily · sincronización (cifrado)';
const FILE = 'napo-daily.json';

let cfg = loadCfg();
let status = cfg.token ? 'idle' : 'off';
let lastError = '';
let pushTimer = null;
let running = null;
let dirty = false;
const listeners = new Set();

function loadCfg() {
  try { return JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch { return {}; }
}
function saveCfg() { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); }
function setStatus(s, err = '') {
  status = s; lastError = err;
  listeners.forEach((fn) => fn(info()));
}
export const info = () => ({ status, lastError, lastSync: cfg.lastSync || 0, connected: !!cfg.token });
export const onStatus = (fn) => listeners.add(fn);
export const isConnected = () => !!cfg.token;
export const setupLink = () => `${location.origin}${location.pathname}#sync=${encodeURIComponent(cfg.token || '')}`;

// ---------------- GitHub ----------------
async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token}`,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (res.status === 401) throw new Error('Código inválido o vencido. Crea uno nuevo.');
  if (res.status === 403 || res.status === 404) {
    const scopes = res.headers.get('x-oauth-scopes');
    if (scopes != null && !scopes.includes('gist')) throw new Error('El código no tiene el permiso "gist".');
  }
  if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
  return res.status === 204 ? null : res.json();
}

async function findGist() {
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`);
    const g = list.find((x) => x.description === DESC && x.files[FILE]);
    if (g) return g.id;
    if (list.length < 100) return null;
  }
  return null;
}

async function readRemote() {
  const g = await gh(`/gists/${cfg.gistId}`);
  const f = g.files[FILE];
  if (!f) return null;
  const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
  return decrypt(JSON.parse(text));
}

async function writeRemote(state) {
  const content = JSON.stringify(await encrypt(state));
  const body = JSON.stringify({ description: DESC, files: { [FILE]: { content } } });
  if (cfg.gistId) return gh(`/gists/${cfg.gistId}`, { method: 'PATCH', body });
  const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: DESC, public: false, files: { [FILE]: { content } } }) });
  cfg.gistId = g.id; saveCfg();
  return g;
}

// ---------------- Cifrado ----------------
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const keys = new Map();
async function keyFor(salt) {
  const id = `${cfg.token}|${salt}`;
  if (!keys.has(id)) {
    const base = await crypto.subtle.importKey('raw', enc.encode(cfg.token), 'PBKDF2', false, ['deriveKey']);
    keys.set(id, await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: unb64(salt), iterations: 150000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    ));
  }
  return keys.get(id);
}
async function encrypt(obj) {
  const salt = cfg.salt || (cfg.salt = b64(crypto.getRandomValues(new Uint8Array(16))));
  saveCfg();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // Comprimir antes de cifrar cuando el navegador lo permite (las rutas GPS pesan).
  let bytes = enc.encode(JSON.stringify(obj)); let gz = false;
  if (window.CompressionStream) {
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    gz = true;
  }
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(salt), bytes);
  return { app: 'napo-daily', v: 1, gz, salt, iv: b64(iv), data: b64(data) };
}
async function decrypt(box) {
  if (!box || box.app !== 'napo-daily') return null;
  cfg.salt = box.salt; saveCfg();
  let bytes;
  try {
    bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, await keyFor(box.salt), unb64(box.data));
  } catch {
    throw new Error('No se pudieron descifrar los datos con este código.');
  }
  if (box.gz) bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return JSON.parse(new TextDecoder().decode(bytes));
}

// ---------------- Fusión ----------------
// Nada se pierde: listas se unen por id, los borrados viajan como "lápidas" y
// en perfil/rutina/chat/ajustes gana la edición más reciente.
export function merge(a, b) {
  if (!a) return b;
  if (!b) return a;
  const deleted = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted || {})) deleted[id] = Math.max(deleted[id] || 0, t);
  const alive = (x) => !deleted[x.id];
  const byId = (xs, ys) => {
    const m = new Map();
    for (const x of [...(xs || []), ...(ys || [])]) if (x && alive(x)) m.set(x.id, x);
    return [...m.values()].sort((p, q) => String(p.date || p.time).localeCompare(String(q.date || q.time)));
  };

  const out = { ...a, ...b, deleted, stamps: {} };
  for (const k of STAMPED) {
    const ta = a.stamps?.[k] || 0; const tb = b.stamps?.[k] || 0;
    const win = tb > ta ? b : a;
    out[k] = win[k] ?? (win === a ? b[k] : a[k]);
    out.stamps[k] = Math.max(ta, tb);
  }
  // La clave de IA nunca se borra por fusión.
  out.settings = { ...out.settings, apiKey: out.settings?.apiKey || a.settings?.apiKey || b.settings?.apiKey || '' };
  if (!out.profile) out.profile = a.profile || b.profile;

  out.workouts = byId(a.workouts, b.workouts);
  out.runs = byId(a.runs, b.runs);

  const w = new Map();
  for (const x of [...(a.weights || []), ...(b.weights || [])]) {
    const prev = w.get(x.date);
    if (!prev || (x.at || 0) >= (prev.at || 0)) w.set(x.date, x);
  }
  out.weights = [...w.values()].sort((p, q) => p.date.localeCompare(q.date));

  out.days = {};
  for (const k of new Set([...Object.keys(a.days || {}), ...Object.keys(b.days || {})])) {
    const da = a.days?.[k] || { meals: [], water: 0 }; const db = b.days?.[k] || { meals: [], water: 0 };
    const water = (db.waterAt || 0) > (da.waterAt || 0) ? db : da;
    const meals = new Map();
    for (const m of [...da.meals, ...db.meals]) if (alive(m)) meals.set(m.id, m);
    out.days[k] = { meals: [...meals.values()].sort((p, q) => p.time - q.time), water: water.water || 0, waterAt: water.waterAt || 0 };
  }
  out.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  if (out.targets == null) out.targets = a.targets || b.targets;
  return out;
}

// ---------------- Ciclo ----------------
export function syncNow() {
  if (!cfg.token) return Promise.resolve();
  if (running) { dirty = true; return running; }
  running = (async () => {
    setStatus('syncing');
    try {
      do {
        dirty = false;
        if (!cfg.gistId) cfg.gistId = await findGist();
        const remote = cfg.gistId ? await readRemote() : null;
        const local = S();
        const merged = merge(remote, local);
        const same = remote && JSON.stringify(remote) === JSON.stringify(merged);
        if (!same) await writeRemote(merged);
        if (JSON.stringify(local) !== JSON.stringify(merged)) replace(merged);
      } while (dirty);
      cfg.lastSync = Date.now(); saveCfg();
      setStatus('ok');
    } catch (e) {
      console.warn(e);
      setStatus('error', navigator.onLine ? e.message : 'Sin conexión: se sincroniza al volver la señal.');
    } finally {
      running = null;
    }
  })();
  return running;
}

export async function connect(token) {
  token = token.trim();
  if (!/^(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}$/.test(token)) throw new Error('Ese no parece un código de GitHub (empieza con ghp_).');
  cfg = { token };
  saveCfg();
  keys.clear();
  try {
    await syncNow();
    if (status === 'error') throw new Error(lastError);
  } catch (e) {
    cfg = {}; saveCfg(); setStatus('off');
    throw e;
  }
}

export function disconnect() {
  cfg = {}; saveCfg(); keys.clear();
  setStatus('off');
}

export function init() {
  // Enlace de configuración: …/#sync=CODIGO (el # nunca se envía a ningún servidor).
  const m = location.hash.match(/sync=([^&]+)/);
  const fromLink = m ? decodeURIComponent(m[1]) : null;
  if (m) history.replaceState(null, '', location.pathname + location.search);

  onChange((_, { local }) => {
    if (!local || !cfg.token) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(syncNow, 1500);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  addEventListener('online', () => syncNow());
  setInterval(() => { if (!document.hidden) syncNow(); }, 60000);
  return fromLink;
}
