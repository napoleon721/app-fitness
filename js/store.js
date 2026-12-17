// Estado persistente en el dispositivo (localStorage). Si activas la
// sincronización, una copia cifrada viaja a un gist privado de tu GitHub.
const KEY = 'napo-daily:v1';

const blank = () => ({
  profile: null,
  targets: null,
  days: {},
  workouts: [],
  runs: [],
  weights: [],
  plan: null,
  chat: [],
  settings: { apiKey: '', voice: true },
  deleted: {}, // id -> fecha de borrado, para que el borrado llegue a otros dispositivos
  stamps: {}, // sección -> última edición (perfil, rutina, chat, ajustes)
  updatedAt: 0,
});

// Secciones que se resuelven por "la edición más reciente gana".
export const STAMPED = ['profile', 'plan', 'chat', 'settings'];
const hashes = {};
const snap = () => { for (const k of STAMPED) hashes[k] = JSON.stringify(state[k]); };

let state = load();
snap();
const subs = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...blank(), ...JSON.parse(raw) } : blank();
  } catch {
    return blank();
  }
}

export const S = () => state;
export function save() {
  const now = Date.now();
  for (const k of STAMPED) {
    const h = JSON.stringify(state[k]);
    if (h !== hashes[k]) { state.stamps = { ...state.stamps, [k]: now }; hashes[k] = h; }
  }
  state.updatedAt = now;
  localStorage.setItem(KEY, JSON.stringify(state));
  subs.forEach((fn) => fn(state, { local: true }));
}
// Reemplaza el estado con uno ya fusionado (viene de la sincronización).
export function replace(obj) {
  state = { ...blank(), ...obj };
  snap();
  localStorage.setItem(KEY, JSON.stringify(state));
  subs.forEach((fn) => fn(state, { local: false }));
}
export function tomb(id) {
  state.deleted = { ...state.deleted, [id]: Date.now() };
}
export const onChange = (fn) => subs.add(fn);
export function reset() {
  state = blank();
  localStorage.setItem(KEY, JSON.stringify(state));
}
export function importData(obj) {
  state = { ...blank(), ...obj };
  save();
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const todayKey = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export function day(key = todayKey()) {
  if (!state.days[key]) state.days[key] = { meals: [], water: 0 };
  return state.days[key];
}

export function totals(key = todayKey()) {
  const d = state.days[key];
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  if (!d) return t;
  for (const m of d.meals) {
    t.kcal += m.kcal; t.p += m.p; t.c += m.c; t.f += m.f;
  }
  return t;
}

export function burned(key = todayKey()) {
  let k = 0;
  for (const w of state.workouts) if (w.date.slice(0, 10) === key) k += w.kcal || 0;
  for (const r of state.runs) if (r.date.slice(0, 10) === key) k += r.kcal || 0;
  return Math.round(k);
}

// Mifflin-St Jeor + factor de actividad + ajuste por objetivo.
export function computeTargets(p) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const factor = { 3: 1.5, 4: 1.6, 5: 1.7, 6: 1.75 }[p.days] || 1.55;
  const tdee = bmr * factor;
  const adj = { cut: -0.2, recomp: -0.08, bulk: 0.1 }[p.goal] ?? 0;
  const kcal = Math.round((tdee * (1 + adj)) / 10) * 10;
  const protein = Math.round(p.weight * (p.goal === 'cut' ? 2.2 : 2.0));
  const fat = Math.round(p.weight * 0.8);
  const carbs = Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const water = Math.round((p.weight * 40) / 250); // vasos de 250 ml (clima caliente)
  return { kcal, protein, carbs, fat, water, tdee: Math.round(tdee), bmr: Math.round(bmr) };
}

export function streak() {
  let n = 0;
  const d = new Date();
  for (;;) {
    const k = todayKey(d);
    const active = (state.days[k]?.meals.length || 0) > 0 ||
      state.workouts.some((w) => w.date.startsWith(k)) ||
      state.runs.some((r) => r.date.startsWith(k));
    if (!active) {
      if (n === 0 && k === todayKey()) { d.setDate(d.getDate() - 1); continue; }
      break;
    }
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function lastNDays(n) {
  const out = [];
  const d = new Date();
  d.setDate(d.getDate() - (n - 1));
  for (let i = 0; i < n; i++) {
    out.push(todayKey(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export function currentWeight() {
  const w = state.weights.at(-1);
  return w ? w.kg : state.profile?.weight || 70;
}
