import { S, save, reset, importData, onChange, tomb, uid, todayKey, day, totals, burned, computeTargets, streak, lastNDays, currentWeight } from './store.js';
import { FOODS, FOOD_CATS, MEAL_SLOTS, foodById, RUN_SESSIONS } from './data.js';
import * as AI from './ai.js';
import { Tracker, fmtPace, fmtTime, haversine } from './run.js';
import * as Sync from './sync.js';

// ================= utilidades =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = (n) => Math.round(n);
const md = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>')
  .replace(/^[-*] /gm, '• ');
const tap = () => navigator.vibrate?.(8);

const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  cam: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 5.8L20 10l-5.8 2.2L12 18l-2.2-5.8L4 10l5.8-2.2z"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  play: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>',
  pause: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
};

// Napo: mascota original, un orbe de vidrio con cinta deportiva.
function napo(mood = 'happy', cls = '') {
  const mouth = {
    happy: '<path d="M40 63 Q50 72 60 63" stroke="#0b1020" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
    fire: '<path d="M38 61 Q50 76 62 61 Z" fill="#0b1020"/>',
    sleepy: '<path d="M43 65 H57" stroke="#0b1020" stroke-width="3.5" stroke-linecap="round"/>',
    wow: '<ellipse cx="50" cy="65" rx="5" ry="6" fill="#0b1020"/>',
  }[mood] || '';
  return `<svg class="napo ${cls}" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="ng" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#f2ffc4"/><stop offset=".45" stop-color="#c8ff4d"/><stop offset="1" stop-color="#3fd6a8"/></radialGradient>
      <linearGradient id="nb" x1="0" x2="1"><stop offset="0" stop-color="#7b5bff"/><stop offset="1" stop-color="#4de3ff"/></linearGradient>
    </defs>
    <ellipse cx="50" cy="94" rx="24" ry="4" fill="#000" opacity=".35"/>
    <circle cx="50" cy="52" r="38" fill="url(#ng)"/>
    <path d="M14 40 Q50 24 86 40 L85 48 Q50 33 15 48 Z" fill="url(#nb)"/>
    <path d="M84 42 l10 -6 -2 10 z" fill="#7b5bff"/>
    <g class="eye"><ellipse cx="38" cy="54" rx="5" ry="${mood === 'sleepy' ? 1.6 : 6}" fill="#0b1020"/><circle cx="40" cy="51.5" r="1.8" fill="#fff"/></g>
    <g class="eye"><ellipse cx="62" cy="54" rx="5" ry="${mood === 'sleepy' ? 1.6 : 6}" fill="#0b1020"/><circle cx="64" cy="51.5" r="1.8" fill="#fff"/></g>
    <circle cx="30" cy="64" r="4.5" fill="#ff6fae" opacity=".45"/><circle cx="70" cy="64" r="4.5" fill="#ff6fae" opacity=".45"/>
    ${mouth}
    <ellipse cx="34" cy="30" rx="10" ry="5" fill="#fff" opacity=".55" transform="rotate(-25 34 30)"/>
  </svg>`;
}

let toastT;
function toast(msg, icon = '✓') {
  const t = $('#toast');
  t.innerHTML = `<span>${icon}</span>${esc(msg)}`;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2200);
}

function openSheet(html, onMount) {
  const sh = $('#sheet');
  sh.innerHTML = `<div class="grabber"></div><button class="icon-btn sheet-x" aria-label="Cerrar">${ICON.x}</button>${html}`;
  $('.sheet-x', sh).onclick = closeSheet;
  sh.scrollTop = 0;
  requestAnimationFrame(() => { sh.classList.add('on'); $('#scrim').classList.add('on'); });
  onMount?.(sh);
}
function closeSheet() {
  $('#sheet').classList.remove('on');
  $('#scrim').classList.remove('on');
}
$('#scrim').addEventListener('click', closeSheet);
// Deslizar hacia abajo para cerrar
(() => {
  const sh = $('#sheet'); let y0 = null; let dy = 0;
  sh.addEventListener('touchstart', (e) => { if (sh.scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) { sh.style.transition = 'none'; sh.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  sh.addEventListener('touchend', () => {
    sh.style.transition = ''; sh.style.transform = '';
    if (dy > 120) closeSheet();
    y0 = null; dy = 0;
  });
})();

function ring(r, pct, color, w = 13) {
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(1, Math.max(0, pct)));
  return `<circle class="track" cx="84" cy="84" r="${r}" stroke-width="${w}"/>
    <circle class="prog" cx="84" cy="84" r="${r}" stroke-width="${w}" stroke="${color}" style="color:${color}"
      stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${off}"/>`;
}
function animateRings(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$('.prog', root).forEach((p) => { p.style.strokeDashoffset = p.dataset.off; });
    $$('.bar > i', root).forEach((b) => { b.style.width = b.dataset.w; });
  }));
}

const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 18 ? 'Buenas tardes' : 'Buenas noches';
};
const fmtDate = (iso) => new Date(iso).toLocaleDateString('es-SV', { weekday: 'short', day: 'numeric', month: 'short' });

// ================= navegación =================
const TABS = ['today', 'food', 'train', 'run', 'coach'];
let tab = 'today';
const RENDER = { today: renderToday, food: renderFood, train: renderTrain, run: renderRun, coach: renderCoach };

function setTab(t) {
  tab = t;
  document.body.dataset.tab = t;
  $$('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  $('#tabPill').style.transform = `translateX(${TABS.indexOf(t) * 100}%)`;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === `s-${t}`));
  RENDER[t]();
}
$$('.tab').forEach((b) => b.addEventListener('click', () => { tap(); if (b.dataset.tab !== tab) setTab(b.dataset.tab); }));

// ================= HOY =================
function napoMessage() {
  const s = S(); const t = s.targets; const tt = totals();
  const st = streak();
  const h = new Date().getHours();
  const w = day().water;
  if (tt.kcal === 0 && h < 11) return ['happy', `¡${greet()}, ${s.profile.name}! Arranca con proteína: huevos, frijoles y una tortilla. 💪`];
  if (st >= 3) return ['fire', `¡${st} días de racha! Así se construye el cambio. No la rompás hoy.`];
  if (tt.p < t.protein * 0.5 && h >= 15) return ['wow', `Vas bajo en proteína (${r0(tt.p)} g). Un atún o pechuga en la cena y quedás.`];
  if (w < t.water / 2 && h >= 13) return ['wow', 'Con este calor necesitás más agua. Tomate 2 vasos ya.'];
  if (h >= 21) return ['sleepy', 'Dormí 7–8 horas: ahí es donde se construye el músculo. 😴'];
  return ['happy', 'Registrá tus comidas y tu entreno. Yo me encargo de los números.'];
}

function renderToday() {
  const s = S(); const t = s.targets; const tt = totals(); const b = burned();
  const d = day();
  const [mood, msg] = napoMessage();
  const weekKeys = lastNDays(7);
  const weekKm = s.runs.filter((r) => weekKeys.includes(r.date.slice(0, 10))).reduce((a, r) => a + r.distance, 0) / 1000;
  const weekWo = s.workouts.filter((w) => weekKeys.includes(w.date.slice(0, 10))).length;
  const remaining = t.kcal - tt.kcal + b;

  const el = $('#s-today');
  el.innerHTML = `
  <div class="stagger">
    <div class="head">
      <div><div class="t">${new Date().toLocaleDateString('es-SV', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <h1>${greet()}, <span class="grad-text">${esc(s.profile.name)}</span></h1></div>
      <button class="avatar-btn glass" id="profileBtn" aria-label="Perfil" style="position:relative">${napo('happy', '').replace('class="napo ', 'style="width:36px;height:36px" class="')}<i class="sync-dot" id="syncDot"></i></button>
    </div>

    <div class="row" style="align-items:flex-end;margin-bottom:14px">
      ${napo(mood)}
      <div class="bubble glass">${esc(msg)}</div>
    </div>

    <div class="card glass">
      <div class="row">
        <div class="rings"><svg viewBox="0 0 168 168">
          ${ring(74, tt.kcal / t.kcal, '#c8ff4d')}
          ${ring(57, tt.p / t.protein, '#4de3ff')}
          ${ring(40, b / 500, '#ff6fae')}
        </svg>
        <div class="center"><div class="big">${r0(Math.abs(remaining))}</div><div class="faint" style="font-size:11px">${remaining >= 0 ? 'kcal restantes' : 'kcal de más'}</div></div></div>
        <div class="legend">
          <div class="l"><span class="k"><i class="dot" style="background:var(--lime)"></i>Comido</span><span class="v">${r0(tt.kcal)} <span class="faint" style="font-size:13px">/ ${t.kcal}</span></span></div>
          <div class="l"><span class="k"><i class="dot" style="background:var(--cyan)"></i>Proteína</span><span class="v">${r0(tt.p)} <span class="faint" style="font-size:13px">/ ${t.protein} g</span></span></div>
          <div class="l"><span class="k"><i class="dot" style="background:var(--pink)"></i>Quemado</span><span class="v">${b} <span class="faint" style="font-size:13px">kcal</span></span></div>
        </div>
      </div>
      <div class="grid2 mt2">
        ${macroBar('Carbos', tt.c, t.carbs, 'linear-gradient(90deg,#ffaa4d,#ffd84d)')}
        ${macroBar('Grasa', tt.f, t.fat, 'linear-gradient(90deg,#9b7bff,#ff6fae)')}
      </div>
    </div>

    <div class="card glass">
      <div class="row between"><div><h2>Agua</h2><div class="sub">${d.water} de ${t.water} vasos · ${(d.water * 0.25).toFixed(2)} L</div></div>
      <div class="row" style="gap:8px"><button class="icon-btn" id="wMinus">−</button><button class="icon-btn" id="wPlus" style="background:var(--cyan);color:#000;border:0">+</button></div></div>
      <div class="water mt">${Array.from({ length: t.water }, (_, i) => `<button class="glass-w ${i < d.water ? 'full' : ''}" data-i="${i}" aria-label="Vaso ${i + 1}"></button>`).join('')}</div>
    </div>

    <div class="grid3">
      <div class="stat glass"><div class="k">Racha</div><div class="v">${streak()}<small>días</small></div></div>
      <div class="stat glass"><div class="k">Km semana</div><div class="v">${weekKm.toFixed(1)}</div></div>
      <div class="stat glass"><div class="k">Entrenos</div><div class="v">${weekWo}<small>/${s.profile.days}</small></div></div>
    </div>

    <div class="section-title">Progreso</div>
    <div class="card glass">
      <div class="row between"><div><h2>Peso</h2><div class="sub">Actual ${currentWeight()} kg · Meta ${s.profile.goalWeight} kg</div></div>
      <button class="btn sm ghost" id="addWeight">+ Registrar</button></div>
      ${weightChart()}
    </div>
    <div class="card glass">
      <h2>Calorías · 7 días</h2><div class="sub">Meta ${t.kcal} kcal</div>
      <div class="bars mt">${weekKeys.map((k) => {
        const v = totals(k).kcal; const pct = Math.min(1.25, v / t.kcal);
        return `<div class="b"><i class="${v > t.kcal * 1.08 ? 'over' : ''}" style="height:${Math.max(3, pct * 80)}%"></i><span>${'DLMXJVS'[new Date(k + 'T12:00').getDay()]}</span></div>`;
      }).join('')}</div>
    </div>
  </div>`;

  animateRings(el);
  $('#profileBtn').onclick = openProfile;
  paintSync();
  $('#addWeight').onclick = openWeight;
  const setW = (n) => { d.water = Math.max(0, Math.min(t.water + 6, n)); d.waterAt = Date.now(); save(); renderToday(); tap(); };
  $('#wPlus').onclick = () => { setW(d.water + 1); if (d.water === t.water) toast('¡Meta de agua cumplida!', '💧'); };
  $('#wMinus').onclick = () => setW(d.water - 1);
  $$('.glass-w', el).forEach((g) => { g.onclick = () => setW(+g.dataset.i + 1 === d.water ? +g.dataset.i : +g.dataset.i + 1); });
}

function macroBar(name, v, max, grad) {
  return `<div><div class="row between" style="font-size:13px;margin-bottom:6px"><span class="muted">${name}</span><b>${r0(v)}<span class="faint"> / ${max} g</span></b></div>
  <div class="bar"><i data-w="${Math.min(100, (v / max) * 100)}%" style="background:${grad}"></i></div></div>`;
}

function weightChart() {
  const ws = S().weights.slice(-20);
  if (ws.length < 2) return '<div class="empty" style="padding:18px 0 4px">Registra tu peso 2–3 veces por semana para ver tu curva.</div>';
  const xs = ws.map((_, i) => (i / (ws.length - 1)) * 300);
  const vals = ws.map((w) => w.kg);
  const goal = S().profile.goalWeight;
  const min = Math.min(...vals, goal) - 1; const max = Math.max(...vals, goal) + 1;
  const y = (v) => 120 - ((v - min) / (max - min)) * 110;
  const pts = ws.map((w, i) => `${xs[i].toFixed(1)},${y(w.kg).toFixed(1)}`).join(' ');
  const diff = vals.at(-1) - vals[0];
  return `<svg class="chart mt" viewBox="0 -5 300 135" preserveAspectRatio="none">
    <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8ff4d" stop-opacity=".35"/><stop offset="1" stop-color="#c8ff4d" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="300" y1="${y(goal)}" y2="${y(goal)}" stroke="#4de3ff" stroke-dasharray="4 5" stroke-width="1" opacity=".6"/>
    <polygon points="0,130 ${pts} 300,130" fill="url(#wg)"/>
    <polyline class="ln" points="${pts}"/>
    <circle cx="${xs.at(-1)}" cy="${y(vals.at(-1))}" r="5" fill="#c8ff4d"/>
  </svg>
  <div class="row between" style="font-size:12px"><span class="faint">${fmtDate(ws[0].date)}</span><span class="pill ${diff <= 0 ? '' : 'cyan'}">${diff > 0 ? '+' : ''}${diff.toFixed(1)} kg</span><span class="faint">${fmtDate(ws.at(-1).date)}</span></div>`;
}

function openWeight() {
  openSheet(`<h2>Registrar peso</h2>
    <div class="field"><label>Peso en ayunas (kg)</label><input class="input" id="wkg" type="number" inputmode="decimal" step="0.1" value="${currentWeight()}"></div>
    <button class="btn block" id="wSave">Guardar</button>`, () => {
    $('#wSave').onclick = () => {
      const kg = parseFloat($('#wkg').value);
      if (!kg) return;
      const s = S(); const k = todayKey();
      s.weights = s.weights.filter((w) => w.date !== k);
      s.weights.push({ date: k, kg, at: Date.now() });
      s.weights.sort((a, b) => a.date.localeCompare(b.date));
      save(); closeSheet(); renderToday(); toast('Peso guardado', '⚖️');
    };
  });
}

// ================= COMER =================
let foodCat = 'tipico';

function logItem(item, slot) {
  day().meals.push({ id: uid(), slot, time: Date.now(), name: item.name, portion: item.portion, foodId: item.foodId, kcal: item.kcal, p: item.p, c: item.c, f: item.f });
  save();
}

function defaultSlot() {
  const h = new Date().getHours();
  return h < 10 ? 'desayuno' : h < 15 ? 'almuerzo' : h < 18 ? 'merienda' : 'cena';
}

function renderFood() {
  const s = S(); const t = s.targets; const tt = totals(); const d = day();
  const el = $('#s-food');
  el.innerHTML = `<div class="stagger">
    <div class="head"><div><div class="t">Nutrición</div><h1>Comer</h1></div>
      <button class="icon-btn" id="foodSearch" aria-label="Buscar">${ICON.search.replace('<svg', '<svg width="20" height="20"')}</button></div>

    <div class="card glass">
      <div class="row" style="gap:8px;margin-bottom:10px">${ICON.spark}<h2>¿Qué comiste?</h2>${AI.hasAI() ? '<span class="pill violet">IA</span>' : ''}</div>
      <textarea class="input" id="mealText" rows="2" placeholder="Ej: 2 pupusas revueltas con curtido y una horchata"></textarea>
      <div class="row mt" style="gap:8px">
        <div class="seg" style="flex:1" id="slotSeg">${MEAL_SLOTS.map((m) => `<button data-s="${m.id}" class="${m.id === defaultSlot() ? 'on' : ''}">${m.emoji}</button>`).join('')}</div>
        <label class="icon-btn" style="width:50px;height:50px" aria-label="Foto">${ICON.cam}<input type="file" accept="image/*" capture="environment" id="mealPhoto" hidden></label>
        <button class="btn" id="mealGo" style="padding:0 18px">Añadir</button>
      </div>
      <div id="mealPreview"></div>
    </div>

    <div class="card glass">
      <div class="row between"><h2>Hoy</h2><span class="muted">${r0(tt.kcal)} / ${t.kcal} kcal</span></div>
      <div class="grid3 mt">
        ${miniMacro('Proteína', tt.p, t.protein, 'var(--cyan)')}
        ${miniMacro('Carbos', tt.c, t.carbs, 'var(--orange)')}
        ${miniMacro('Grasa', tt.f, t.fat, 'var(--violet)')}
      </div>
    </div>

    ${MEAL_SLOTS.map((m) => {
      const items = d.meals.filter((x) => x.slot === m.id);
      const k = items.reduce((a, x) => a + x.kcal, 0);
      return `<div class="card glass">
        <div class="row between"><div class="row" style="gap:10px"><span style="font-size:22px">${m.emoji}</span><div><h2>${m.name}</h2><div class="sub">${r0(k)} kcal</div></div></div>
        <button class="add" data-slot="${m.id}" aria-label="Añadir a ${m.name}">+</button></div>
        ${items.length ? `<div class="list mt">${items.map((x) => `<div class="item"><div class="main"><div class="name">${esc(x.name)}</div><div class="meta">${esc(x.portion || '')} · P ${r0(x.p)} · C ${r0(x.c)} · G ${r0(x.f)}</div></div><span class="kc">${r0(x.kcal)}</span><button class="icon-btn" style="width:30px;height:30px" data-del="${x.id}" aria-label="Borrar">${ICON.x}</button></div>`).join('')}</div>` : ''}
      </div>`;
    }).join('')}

    <div class="section-title">Plan sugerido</div>
    <div id="planBox"></div>
  </div>`;

  animateRings(el);
  renderPlan();
  let slot = defaultSlot();
  $$('#slotSeg button').forEach((b) => b.onclick = () => { slot = b.dataset.s; $$('#slotSeg button').forEach((x) => x.classList.toggle('on', x === b)); });
  $('#foodSearch').onclick = () => openFoodPicker(defaultSlot());
  $$('[data-slot]', el).forEach((b) => b.onclick = () => openFoodPicker(b.dataset.slot));
  $$('[data-del]', el).forEach((b) => b.onclick = () => { tomb(b.dataset.del); d.meals = d.meals.filter((x) => x.id !== b.dataset.del); save(); renderFood(); });

  const handle = async (text, image) => {
    const prev = $('#mealPreview');
    prev.innerHTML = `<div class="row mt muted"><span class="typing"><span></span><span></span><span></span></span> Napo está calculando…</div>`;
    try {
      const items = await AI.parseMeal(text, image);
      if (!items.length) {
        prev.innerHTML = `<div class="mt muted" style="font-size:13px">No reconocí esa comida. Usa el buscador 🔍 ${AI.hasAI() ? '' : 'o agrega tu clave de IA en Perfil para entender cualquier comida.'}</div>`;
        return;
      }
      prev.innerHTML = `<div class="list mt">${items.map((x, i) => `<div class="item"><div class="main"><div class="name">${esc(x.name)}</div><div class="meta">${esc(x.portion)} · P ${r0(x.p)} · C ${r0(x.c)} · G ${r0(x.f)}</div></div><span class="kc">${r0(x.kcal)}</span></div>`).join('')}</div>
        <div class="row mt"><button class="btn block" id="confirmMeal">${ICON.check} Guardar ${r0(items.reduce((a, x) => a + x.kcal, 0))} kcal</button></div>`;
      $('#confirmMeal').onclick = () => { items.forEach((x) => logItem(x, slot)); toast('Comida registrada', '🍽️'); renderFood(); };
    } catch (e) {
      prev.innerHTML = `<div class="mt" style="color:#ff8fa3;font-size:13px">${esc(e.message || 'Error con la IA')}</div>`;
    }
  };
  $('#mealGo').onclick = () => { const v = $('#mealText').value.trim(); if (v) handle(v); };
  $('#mealPhoto').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (!AI.hasAI()) { toast('La foto necesita la clave de IA (Perfil)', '🔑'); return; }
    handle($('#mealText').value.trim(), await shrinkImage(file));
  };
}

function miniMacro(name, v, max, color) {
  return `<div><div class="k muted" style="font-size:12px">${name}</div><div style="font-weight:800;font-size:17px">${r0(v)}<span class="faint" style="font-size:12px"> / ${max}</span></div>
  <div class="bar" style="height:5px;margin-top:6px"><i data-w="${Math.min(100, (v / max) * 100)}%" style="background:${color}"></i></div></div>`;
}

async function shrinkImage(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = img.width * scale; c.height = img.height * scale;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const data = c.toDataURL('image/jpeg', 0.82).split(',')[1];
  return { type: 'image/jpeg', data };
}

let planSeed = new Date().getDate();
function renderPlan() {
  const { name, plan } = AI.localMealPlan(planSeed);
  let total = 0;
  for (const items of Object.values(plan)) for (const x of items) total += x.kcal * x.qty;
  $('#planBox').innerHTML = `<div class="card glass">
    <div class="row between"><div><h2>${esc(name)}</h2><div class="sub">≈ ${r0(total)} kcal · ingredientes de tienda y mercado</div></div>
    <button class="icon-btn" id="planNext" aria-label="Otro plan">↻</button></div>
    ${MEAL_SLOTS.map((m) => `<div class="mt"><div class="row between"><b style="font-size:14px">${m.emoji} ${m.name}</b><button class="btn sm ghost" data-plan="${m.id}">Registrar</button></div>
      <div class="muted" style="font-size:13.5px;margin-top:4px">${plan[m.id].map((x) => `${x.qty !== 1 ? `${x.qty}× ` : ''}${esc(x.name)}`).join(' · ')}</div></div>`).join('')}
  </div>`;
  $('#planNext').onclick = () => { planSeed++; renderPlan(); tap(); };
  $$('[data-plan]').forEach((b) => b.onclick = () => {
    for (const x of plan[b.dataset.plan]) logItem({ name: x.name, portion: `${x.qty} × ${x.portion}`, foodId: x.id, kcal: x.kcal * x.qty, p: x.p * x.qty, c: x.c * x.qty, f: x.f * x.qty }, b.dataset.plan);
    toast('Añadido a tu día', '✅'); renderFood();
  });
}

function openFoodPicker(slot) {
  openSheet(`<h2>Añadir a ${MEAL_SLOTS.find((m) => m.id === slot).name}</h2>
    <div class="search">${ICON.search}<input class="input" id="fq" placeholder="Pupusa, pollo, frijoles…" autocomplete="off"></div>
    <div class="chips mt">${FOOD_CATS.map((c) => `<button class="chip ${c.id === foodCat ? 'on' : ''}" data-cat="${c.id}">${c.emoji} ${c.name}</button>`).join('')}</div>
    <div class="list mt" id="flist"></div>`, (sh) => {
    const draw = () => {
      const q = $('#fq').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const list = FOODS.filter((f) => q
        ? `${f.name} ${f.alias}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)
        : f.cat === foodCat);
      $('#flist').innerHTML = list.map((f) => `<div class="item" data-f="${f.id}"><div class="ic">${FOOD_CATS.find((c) => c.id === f.cat).emoji}</div>
        <div class="main"><div class="name">${esc(f.name)}</div><div class="meta">${f.portion} · P ${f.p} · C ${f.c} · G ${f.f}</div></div>
        <span class="kc">${f.kcal}</span><button class="add" data-add="${f.id}">+</button></div>`).join('') || '<div class="empty">Sin resultados. Prueba describiéndolo en "¿Qué comiste?".</div>';
      $$('[data-add]', sh).forEach((b) => b.onclick = (e) => { e.stopPropagation(); quickAdd(b.dataset.add, slot, 1); });
      $$('[data-f]', sh).forEach((r) => r.onclick = () => openQty(r.dataset.f, slot));
    };
    $('#fq').oninput = draw;
    $$('[data-cat]', sh).forEach((b) => b.onclick = () => { foodCat = b.dataset.cat; $('#fq').value = ''; $$('[data-cat]', sh).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    draw();
  });
}

function quickAdd(id, slot, qty) {
  const f = foodById[id];
  logItem({ name: f.name, portion: `${qty} × ${f.portion}`, foodId: id, kcal: f.kcal * qty, p: f.p * qty, c: f.c * qty, f: f.f * qty }, slot);
  tap(); toast(`${f.name} añadido`, '🍽️');
  if (tab === 'food') renderFood();
}

function openQty(id, slot) {
  const f = foodById[id]; let q = 1;
  const draw = () => {
    $('#qv').textContent = q;
    $('#qk').textContent = r0(f.kcal * q);
    $('#qm').textContent = `P ${r0(f.p * q)} g · C ${r0(f.c * q)} g · G ${r0(f.f * q)} g`;
  };
  openSheet(`<h2>${esc(f.name)}</h2><div class="muted">Porción: ${f.portion}</div>
    <div class="row mt2" style="justify-content:center;gap:24px">
      <button class="icon-btn" style="width:56px;height:56px;font-size:24px" id="qm1">−</button>
      <div style="text-align:center"><div class="run-big" id="qv">1</div><div class="muted">porciones</div></div>
      <button class="icon-btn" style="width:56px;height:56px;font-size:24px" id="qp1">+</button>
    </div>
    <div class="card glass mt2" style="text-align:center"><div style="font-size:28px;font-weight:800"><span id="qk"></span> kcal</div><div class="muted" id="qm"></div></div>
    <button class="btn block" id="qadd">Añadir</button>`, () => {
    draw();
    $('#qm1').onclick = () => { q = Math.max(0.5, q - 0.5); draw(); tap(); };
    $('#qp1').onclick = () => { q += 0.5; draw(); tap(); };
    $('#qadd').onclick = () => { quickAdd(id, slot, q); closeSheet(); };
  });
}

// ================= ENTRENAR =================
function routine() {
  const s = S();
  if (!s.plan) { s.plan = AI.localRoutine(); save(); }
  return s.plan;
}

function renderTrain() {
  const s = S(); const r = routine();
  const nextIdx = s.workouts.length % r.days.length;
  const next = r.days[nextIdx];
  const el = $('#s-train');
  el.innerHTML = `<div class="stagger">
    <div class="head"><div><div class="t">${r.source === 'ai' ? 'Rutina creada con IA' : 'Rutina inteligente'}</div><h1>Entrenar</h1></div>
      <button class="btn sm ghost" id="genAI">${ICON.spark} ${AI.hasAI() ? 'Nueva con IA' : 'Regenerar'}</button></div>

    <div class="card glass" style="padding:22px">
      <div class="row between"><span class="pill">Día ${nextIdx + 1} de ${r.days.length}</span><span class="muted" style="font-size:13px">${next.exercises.length} ejercicios · ~${r0(next.exercises.reduce((a, e) => a + e.sets * (45 + e.rest), 0) / 60)} min</span></div>
      <h1 style="font-size:30px;font-weight:800;letter-spacing:-0.03em;margin-top:12px">${esc(next.name)}</h1>
      <div class="muted">${esc(next.focus)}</div>
      <div class="list mt">${next.exercises.map((e) => `<div class="item" style="padding:9px 2px"><div class="main"><div class="name">${esc(e.name)}</div><div class="meta">${esc(e.muscle)}</div></div><b>${e.sets}×${esc(e.reps)}</b></div>`).join('')}</div>
      <button class="btn block mt" id="startWo">${ICON.play} Empezar entreno</button>
    </div>

    <div class="section-title">Tu semana</div>
    <div class="hscroll">${r.days.map((d, i) => `<button class="day-card glass" data-day="${i}" style="text-align:left">
      <div class="faint" style="font-size:12px">Día ${i + 1}</div><div style="font-weight:800;font-size:16px;margin-top:4px">${esc(d.name)}</div>
      <div class="muted" style="font-size:12.5px">${esc(d.focus)}</div></button>`).join('')}</div>

    <div class="card glass mt"><div class="row" style="gap:10px">${napo('happy')}<div class="muted" style="font-size:14px">${esc(r.notes)}</div></div></div>

    <div class="section-title">Cardio de la semana</div>
    <div class="card glass"><div class="list">${(r.runs || RUN_SESSIONS).map((x) => `<div class="item"><div class="ic">🏃</div><div class="main"><div class="name">${esc(x.name)}</div><div class="meta" style="white-space:normal">${esc(x.detail)}</div></div></div>`).join('')}</div></div>

    <div class="section-title">Historial</div>
    <div class="card glass">${s.workouts.length ? `<div class="list">${s.workouts.slice(-8).reverse().map((w) => {
      const vol = w.sets.reduce((a, x) => a + (x.kg || 0) * (x.reps || 0), 0);
      return `<div class="item"><div class="ic">🏋️</div><div class="main"><div class="name">${esc(w.name)}</div><div class="meta">${fmtDate(w.date)} · ${fmtTime(w.duration)} · ${w.sets.length} series</div></div><div style="text-align:right"><div class="kc">${r0(vol).toLocaleString('es')} kg</div><div class="faint" style="font-size:11px">${w.kcal} kcal</div></div></div>`;
    }).join('')}</div>` : '<div class="empty">Tu primer entreno aparecerá aquí. ¡A darle!</div>'}</div>
  </div>`;

  $('#startWo').onclick = () => startWorkout(nextIdx);
  $$('[data-day]', el).forEach((b) => b.onclick = () => startWorkout(+b.dataset.day));
  $('#genAI').onclick = async () => {
    const btn = $('#genAI');
    if (!AI.hasAI()) { s.plan = AI.localRoutine(); save(); renderTrain(); toast('Rutina actualizada con tu perfil', '✨'); return; }
    btn.disabled = true; btn.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
    try { s.plan = await AI.aiRoutine(); save(); renderTrain(); toast('Nueva rutina con IA lista', '✨'); }
    catch (e) { toast('No se pudo generar con IA', '⚠️'); console.warn(e); btn.disabled = false; btn.innerHTML = `${ICON.spark} Nueva con IA`; }
  };
}

let restTimer;
function startRest(sec) {
  const el = $('#rest'); let left = sec;
  const draw = () => { el.innerHTML = `<span class="muted" style="font-size:13px">Descanso</span><span class="tm">${fmtTime(left)}</span><button class="btn sm ghost" id="restAdd">+15</button><button class="icon-btn" id="restX">${ICON.x}</button>`;
    $('#restAdd').onclick = () => { left += 15; draw(); };
    $('#restX').onclick = stopRest; };
  clearInterval(restTimer); draw(); el.classList.add('on');
  restTimer = setInterval(() => {
    left--; if (left <= 0) { stopRest(); navigator.vibrate?.([200, 100, 200]); toast('¡Siguiente serie!', '🔥'); return; }
    $('.tm', el).textContent = fmtTime(left);
  }, 1000);
}
function stopRest() { clearInterval(restTimer); $('#rest').classList.remove('on'); }

function startWorkout(idx) {
  const s = S(); const d = routine().days[idx];
  const t0 = Date.now();
  const last = {}; // último peso usado por ejercicio
  for (const w of s.workouts) for (const x of w.sets) last[x.ex] = x.kg;
  const log = d.exercises.map((e) => Array.from({ length: e.sets }, () => ({ kg: last[e.name] ?? '', reps: '', done: false })));

  openSheet(`<div class="row between"><div><div class="muted" style="font-size:13px">Entreno en curso</div><h2 style="margin:0">${esc(d.name)}</h2></div><div class="run-big" style="font-size:28px" id="woTime">00:00</div></div>
    ${d.exercises.map((e, i) => `<div class="card glass mt"><div class="row between"><div><h2>${esc(e.name)}</h2><div class="sub">${esc(e.muscle)} · ${e.sets}×${esc(e.reps)} · descanso ${e.rest}s</div></div></div>
      <div class="set-row faint" style="font-size:11px;margin-top:10px"><span></span><span style="text-align:center">KG</span><span style="text-align:center">REPS</span><span></span></div>
      ${log[i].map((st, j) => `<div class="set-row"><span class="n">${j + 1}</span>
        <input class="input" inputmode="decimal" data-kg="${i}-${j}" value="${st.kg}" placeholder="0">
        <input class="input" inputmode="numeric" data-reps="${i}-${j}" placeholder="${esc(String(e.reps).split('–')[0])}">
        <button class="check" data-done="${i}-${j}">${ICON.check}</button></div>`).join('')}
    </div>`).join('')}
    <button class="btn block mt" id="woFinish">Terminar entreno</button>
    <button class="btn block ghost mt" id="woCancel">Descartar</button>`, (sh) => {
    const tick = setInterval(() => { const e = $('#woTime'); if (!e) return clearInterval(tick); e.textContent = fmtTime((Date.now() - t0) / 1000); }, 1000);
    $$('[data-done]', sh).forEach((b) => b.onclick = () => {
      const [i, j] = b.dataset.done.split('-').map(Number);
      const st = log[i][j];
      st.kg = parseFloat($(`[data-kg="${i}-${j}"]`).value) || 0;
      st.reps = parseInt($(`[data-reps="${i}-${j}"]`).value, 10) || parseInt(d.exercises[i].reps, 10) || 0;
      $(`[data-reps="${i}-${j}"]`).value = st.reps;
      st.done = !st.done; b.classList.toggle('on', st.done); tap();
      if (st.done) {
        const nx = $(`[data-kg="${i}-${j + 1}"]`); if (nx && !nx.value) nx.value = st.kg || '';
        startRest(d.exercises[i].rest);
      }
    });
    $('#woCancel').onclick = () => { clearInterval(tick); stopRest(); closeSheet(); };
    $('#woFinish').onclick = () => {
      clearInterval(tick); stopRest();
      const sets = [];
      log.forEach((arr, i) => arr.forEach((st) => { if (st.done) sets.push({ ex: d.exercises[i].name, kg: st.kg, reps: st.reps }); }));
      if (!sets.length) { toast('Marca al menos una serie ✓', '☝️'); return; }
      const duration = (Date.now() - t0) / 1000;
      const kcal = Math.round(5 * currentWeight() * (duration / 3600)); // MET ~5 pesas intensas
      s.workouts.push({ id: uid(), date: new Date().toISOString(), name: d.name, duration: Math.round(duration), sets, kcal });
      save(); closeSheet(); renderTrain();
      celebrate(`¡${d.name} completado!`, `${sets.length} series · ${fmtTime(duration)} · ~${kcal} kcal`);
    };
  });
}

function celebrate(title, sub) {
  openSheet(`<div style="text-align:center;padding:10px 0 6px">${napo('fire', 'lg')}
    <h2 style="margin-top:10px">${esc(title)}</h2><div class="muted">${esc(sub)}</div>
    <button class="btn block mt2" onclick="document.getElementById('scrim').click()">¡Vamos!</button></div>`);
  confetti();
}

function confetti() {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;z-index:70;pointer-events:none';
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
  document.body.appendChild(c);
  const x = c.getContext('2d'); const cols = ['#c8ff4d', '#4de3ff', '#9b7bff', '#ff6fae', '#ffaa4d'];
  const ps = Array.from({ length: 120 }, () => ({ x: c.width / 2, y: c.height * 0.55, vx: (Math.random() - 0.5) * 26, vy: -Math.random() * 30 - 10, r: Math.random() * 6 + 4, c: cols[(Math.random() * 5) | 0], a: Math.random() * 6 }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, c.width, c.height);
    for (const p of ps) { p.vy += 0.9; p.x += p.vx; p.y += p.vy; p.a += 0.2; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore(); }
    if (++f < 110) requestAnimationFrame(loop); else c.remove();
  })();
}

// ================= CORRER =================
const TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const ATTR = '&copy; OpenStreetMap &copy; CARTO';
let previewMap; let tracker; let liveMap; let livePoly; let liveDot;

function makeMap(el, opts = {}) {
  if (!window.L) { el.innerHTML = '<div class="empty">Mapa no disponible sin conexión. El GPS sigue funcionando.</div>'; return null; }
  const m = L.map(el, { zoomControl: false, attributionControl: true, ...opts });
  L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(m);
  return m;
}
const dotIcon = () => window.L && L.divIcon({ className: '', html: '<div style="width:18px;height:18px;border-radius:50%;background:#c8ff4d;border:3px solid #fff;box-shadow:0 0 0 8px rgba(200,255,77,.25)"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

function renderRun() {
  const s = S();
  const weekKeys = lastNDays(7);
  const week = s.runs.filter((r) => weekKeys.includes(r.date.slice(0, 10)));
  const km = week.reduce((a, r) => a + r.distance, 0) / 1000;
  const allKm = s.runs.reduce((a, r) => a + r.distance, 0) / 1000;
  const best = s.runs.filter((r) => r.distance >= 1000).reduce((b, r) => (!b || r.pace < b.pace ? r : b), null);
  const el = $('#s-run');
  el.innerHTML = `<div class="stagger">
    <div class="head"><div><div class="t">GPS</div><h1>Correr</h1></div><span class="gps" id="gpsState"><i></i>Ubicando…</span></div>
    <div id="map"></div>
    <div class="row" style="justify-content:center;margin:4px 0 20px"><button class="go" id="goRun">INICIAR</button></div>
    <div class="grid3">
      <div class="stat glass"><div class="k">Semana</div><div class="v">${km.toFixed(1)}<small>km</small></div></div>
      <div class="stat glass"><div class="k">Total</div><div class="v">${allKm.toFixed(0)}<small>km</small></div></div>
      <div class="stat glass"><div class="k">Mejor ritmo</div><div class="v">${best ? fmtPace(best.pace) : '--'}<small>/km</small></div></div>
    </div>
    <div class="card glass mt"><div class="row" style="gap:10px">${napo('happy')}<div class="muted" style="font-size:14px">Corré temprano (5–6 a. m.) para evitar el calor. Mantené la pantalla encendida: iPhone pausa el GPS de las apps web con la pantalla bloqueada.</div></div></div>
    <div class="section-title">Carreras</div>
    <div class="card glass">${s.runs.length ? `<div class="list">${s.runs.slice().reverse().slice(0, 15).map((r) => `<div class="item" data-run="${r.id}"><div class="ic">🏃</div><div class="main"><div class="name">${(r.distance / 1000).toFixed(2)} km</div><div class="meta">${fmtDate(r.date)} · ${fmtTime(r.duration)} · ${fmtPace(r.pace)}/km</div></div><div class="kc">${r.kcal}<span class="faint" style="font-size:11px"> kcal</span></div></div>`).join('')}</div>` : '<div class="empty">Tu primera carrera aparecerá aquí con mapa, ritmo y calorías.</div>'}</div>
  </div>`;

  previewMap?.remove(); previewMap = null;
  setTimeout(() => {
    previewMap = makeMap($('#map'), { dragging: true });
    if (!previewMap) return;
    previewMap.setView([13.6929, -89.2182], 13); // San Salvador
    navigator.geolocation?.getCurrentPosition((p) => {
      const ll = [p.coords.latitude, p.coords.longitude];
      previewMap.setView(ll, 16);
      L.marker(ll, { icon: dotIcon() }).addTo(previewMap);
      const g = $('#gpsState'); if (g) { g.className = `gps ${p.coords.accuracy < 30 ? 'ok' : 'weak'}`; g.innerHTML = `<i></i>GPS ±${r0(p.coords.accuracy)} m`; }
    }, () => { const g = $('#gpsState'); if (g) g.innerHTML = '<i></i>Activa la ubicación'; }, { enableHighAccuracy: true, timeout: 15000 });
  }, 60);
  $('#goRun').onclick = startRun;
  $$('[data-run]', el).forEach((b) => b.onclick = () => openRunDetail(b.dataset.run));
}

function speak(text) {
  if (!S().settings.voice || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text); u.lang = 'es-MX'; u.rate = 1.02;
  speechSynthesis.speak(u);
}

function startRun() {
  tap();
  speak('Vamos. Carrera iniciada.');
  const live = $('#runLive');
  live.innerHTML = `
    <div class="row between"><span class="gps" id="lgps"><i></i>GPS</span><span class="pill" id="lstate">EN CURSO</span></div>
    <div style="text-align:center;margin-top:12px"><div class="run-big" id="ldist">0.00<small> km</small></div></div>
    <div class="grid3 mt">
      <div class="stat glass" style="text-align:center"><div class="k">Tiempo</div><div class="v" id="ltime">00:00</div></div>
      <div class="stat glass" style="text-align:center"><div class="k">Ritmo</div><div class="v" id="lpace">--:--</div></div>
      <div class="stat glass" style="text-align:center"><div class="k">Kcal</div><div class="v" id="lkcal">0</div></div>
    </div>
    <div id="liveMap"></div>
    <div class="row" style="justify-content:center;gap:28px">
      <button class="icon-btn" style="width:72px;height:72px" id="lpause">${ICON.pause}</button>
      <button class="go stop" id="lstop" style="width:84px;height:84px">FIN</button>
    </div>`;
  live.classList.add('on');
  liveMap = makeMap($('#liveMap'));
  if (liveMap) { liveMap.setView([13.6929, -89.2182], 17); livePoly = L.polyline([], { color: '#c8ff4d', weight: 6, opacity: 0.95 }).addTo(liveMap); liveDot = null; }
  let segStart = 0;

  tracker = new Tracker({
    onUpdate: (t) => {
      $('#ldist').innerHTML = `${(t.distance / 1000).toFixed(2)}<small> km</small>`;
      $('#ltime').textContent = fmtTime(t.elapsed);
      // ritmo de los últimos ~200 m
      const pts = t.points; let d = 0; let k = pts.length - 1;
      while (k > 0 && d < 200 && !pts[k - 1].gap) { d += haversine(pts[k - 1], pts[k]); k--; }
      const dt = pts.length > 1 ? (pts.at(-1).t - pts[k].t) / 1000 : 0;
      $('#lpace').textContent = d > 30 ? fmtPace(dt / (d / 1000)) : t.distance > 0 ? fmtPace(t.elapsed / (t.distance / 1000)) : '--:--';
      $('#lkcal').textContent = Math.round((t.distance / 1000) * currentWeight() * 1.0);
      const g = $('#lgps');
      if (t.accuracy != null) { g.className = `gps ${t.accuracy < 20 ? 'ok' : 'weak'}`; g.innerHTML = `<i></i>±${r0(t.accuracy)} m`; }
      const last = pts.at(-1);
      if (liveMap && last) {
        const ll = [last.lat, last.lng];
        if (pts.length !== segStart) {
          livePoly.setLatLngs(splitSegments(pts));
          segStart = pts.length;
        }
        if (!liveDot) liveDot = L.marker(ll, { icon: dotIcon() }).addTo(liveMap); else liveDot.setLatLng(ll);
        liveMap.panTo(ll, { animate: true });
      }
    },
    onSplit: (sp) => {
      speak(`Kilómetro ${sp.km}. Ritmo ${Math.floor(sp.sec / 60)} minutos ${Math.round(sp.sec % 60)} segundos.`);
      toast(`Km ${sp.km} · ${fmtPace(sp.sec)}/km`, '⚡');
    },
    onError: (m) => toast(m, '📍'),
  });
  tracker.start();

  $('#lpause').onclick = () => {
    tap();
    if (tracker.state === 'running') { tracker.pause(); $('#lpause').innerHTML = ICON.play; $('#lstate').textContent = 'PAUSA'; speak('Pausa'); }
    else { tracker.resume(); $('#lpause').innerHTML = ICON.pause; $('#lstate').textContent = 'EN CURSO'; speak('Seguimos'); }
  };
  $('#lstop').onclick = () => {
    if (tracker.distance < 50 && !confirm('Recorriste menos de 50 m. ¿Terminar sin guardar?')) return;
    const run = tracker.stop();
    liveMap?.remove(); liveMap = null;
    live.classList.remove('on');
    if (run.distance >= 50) {
      run.id = uid();
      S().runs.push(run); save();
      speak(`Carrera terminada. ${(run.distance / 1000).toFixed(2)} kilómetros.`);
      renderRun();
      openRunDetail(run.id, true);
    }
  };
}

function splitSegments(pts) {
  const segs = [[]];
  for (const p of pts) { segs.at(-1).push([p.lat ?? p[0], p.lng ?? p[1]]); if (p.gap || p[2]) segs.push([]); }
  return segs.filter((s) => s.length);
}

function openRunDetail(id, fresh = false) {
  const r = S().runs.find((x) => x.id === id); if (!r) return;
  const fastest = Math.min(...r.splits.map((s) => s.sec));
  openSheet(`${fresh ? `<div class="row" style="gap:10px;margin-bottom:8px">${napo('fire')}<div><h2 style="margin:0">¡Carrera completada!</h2><div class="muted">${fmtDate(r.date)}</div></div></div>` : `<h2>${fmtDate(r.date)}</h2>`}
    <div id="rmap" style="height:230px;border-radius:22px;overflow:hidden;border:1px solid var(--stroke)"></div>
    <div class="grid2 mt">
      <div class="stat glass"><div class="k">Distancia</div><div class="v">${(r.distance / 1000).toFixed(2)}<small>km</small></div></div>
      <div class="stat glass"><div class="k">Tiempo</div><div class="v">${fmtTime(r.duration)}</div></div>
      <div class="stat glass"><div class="k">Ritmo medio</div><div class="v">${fmtPace(r.pace)}<small>/km</small></div></div>
      <div class="stat glass"><div class="k">Calorías</div><div class="v">${r.kcal}<small>kcal</small></div></div>
      <div class="stat glass"><div class="k">Velocidad</div><div class="v">${r.duration ? ((r.distance / 1000) / (r.duration / 3600)).toFixed(1) : 0}<small>km/h</small></div></div>
      <div class="stat glass"><div class="k">Desnivel +</div><div class="v">${r.elev || 0}<small>m</small></div></div>
    </div>
    ${r.splits.length ? `<div class="section-title">Parciales</div><div class="card glass">${r.splits.map((s) => `<div class="row" style="margin:6px 0"><b style="width:44px">Km ${s.km}</b><div class="bar" style="flex:1"><i data-w="${(fastest / s.sec) * 100}%" style="background:linear-gradient(90deg,#4de3ff,#c8ff4d)"></i></div><span style="width:52px;text-align:right;font-variant-numeric:tabular-nums">${fmtPace(s.sec)}</span></div>`).join('')}</div>` : ''}
    <button class="btn block ghost mt" id="rdel">Eliminar carrera</button>`, (sh) => {
    animateRings(sh);
    setTimeout(() => {
      const m = makeMap($('#rmap'));
      if (!m || !r.path.length) return;
      const poly = L.polyline(splitSegments(r.path), { color: '#c8ff4d', weight: 5 }).addTo(m);
      L.circleMarker(r.path[0], { radius: 6, color: '#fff', fillColor: '#4de3ff', fillOpacity: 1 }).addTo(m);
      L.circleMarker(r.path.at(-1), { radius: 6, color: '#fff', fillColor: '#ff6fae', fillOpacity: 1 }).addTo(m);
      m.fitBounds(poly.getBounds(), { padding: [24, 24] });
    }, 450);
    $('#rdel').onclick = () => { if (!confirm('¿Eliminar esta carrera?')) return; tomb(id); S().runs = S().runs.filter((x) => x.id !== id); save(); closeSheet(); renderRun(); };
  });
  if (fresh) confetti();
}

// ================= COACH =================
const QUICK = ['¿Qué ceno hoy?', 'Mi rutina de hoy', 'Plan para correr 5 km', '¿Cómo voy esta semana?', 'Desayuno alto en proteína barato'];
let busy = false;

function renderCoach() {
  const s = S();
  const el = $('#s-coach');
  el.innerHTML = `
    <div class="head"><div class="row" style="gap:10px">${napo('happy').replace('class="napo ', 'style="width:52px;height:52px" class="napo ')}<div><div class="t">${AI.hasAI() ? 'IA activada' : 'Modo local'}</div><h1 style="font-size:28px">Coach Napo</h1></div></div>
    ${s.chat.length ? '<button class="btn sm ghost" id="clearChat">Limpiar</button>' : ''}</div>
    ${!AI.hasAI() ? `<div class="card glass" style="padding:14px"><div class="muted" style="font-size:13.5px">Napo responde con tus datos aunque no haya IA. Para conversación libre, fotos de comida y rutinas a tu medida, agrega tu clave de Claude en <b id="toProfile" style="color:var(--lime)">Perfil</b>.</div></div>` : ''}
    <div class="chat" id="chat">
      ${s.chat.length ? '' : `<div class="msg assistant glass">¡Hola ${esc(s.profile.name)}! Soy Napo, tu coach. Sé lo que comiste, entrenaste y corriste. ¿En qué te ayudo?</div>`}
      ${s.chat.map((m) => `<div class="msg ${m.role} ${m.role === 'assistant' ? 'glass' : ''}">${md(m.content)}</div>`).join('')}
    </div>
    <div class="chips quick" id="quick">${QUICK.map((q) => `<button class="chip glass">${q}</button>`).join('')}</div>`;
  $('#clearChat')?.addEventListener('click', () => { s.chat = []; save(); renderCoach(); });
  $('#toProfile')?.addEventListener('click', openProfile);
  $$('#quick .chip').forEach((b) => b.onclick = () => send(b.textContent));
  el.scrollTop = el.scrollHeight;
}

async function send(text) {
  if (busy || !text.trim()) return;
  busy = true; tap();
  const s = S();
  s.chat.push({ role: 'user', content: text.trim() });
  save(); renderCoach();
  const box = $('#chat'); const el = $('#s-coach');
  const bubble = document.createElement('div');
  bubble.className = 'msg assistant glass';
  bubble.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
  box.appendChild(bubble); el.scrollTop = el.scrollHeight;
  let reply = '';
  try {
    if (AI.hasAI()) {
      reply = await AI.chat(s.chat.slice(-20), (d) => { reply += d; bubble.innerHTML = md(reply); el.scrollTop = el.scrollHeight; });
    } else {
      await new Promise((r) => setTimeout(r, 600));
      reply = AI.localReply(text);
    }
  } catch (e) {
    console.warn(e);
    reply = `No pude conectar con la IA (${e.status === 401 ? 'clave inválida' : 'sin conexión o error'}). Te respondo con mis datos locales:\n\n${AI.localReply(text)}`;
  }
  s.chat.push({ role: 'assistant', content: reply });
  save(); busy = false; renderCoach();
}
$('#composer').addEventListener('submit', (e) => { e.preventDefault(); const i = $('#chatInput'); send(i.value); i.value = ''; });

// ================= PERFIL =================
function profileForm(p = {}) {
  const seg = (name, opts, val) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(val) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  return `
    <div class="field"><label>Nombre</label><input class="input" name="name" value="${esc(p.name || '')}" placeholder="¿Cómo te llamo?"></div>
    <div class="field"><label>Sexo</label>${seg('sex', [['m', 'Hombre'], ['f', 'Mujer']], p.sex || 'm')}</div>
    <div class="grid3">
      <div class="field"><label>Edad</label><input class="input" name="age" type="number" inputmode="numeric" value="${p.age || ''}" placeholder="25"></div>
      <div class="field"><label>Altura cm</label><input class="input" name="height" type="number" inputmode="numeric" value="${p.height || ''}" placeholder="172"></div>
      <div class="field"><label>Peso kg</label><input class="input" name="weight" type="number" inputmode="decimal" step="0.1" value="${p.weight || ''}" placeholder="80"></div>
    </div>
    <div class="field"><label>Objetivo</label>${seg('goal', [['cut', 'Definir'], ['recomp', 'Recomp.'], ['bulk', 'Masa']], p.goal || 'cut')}</div>
    <div class="field"><label>Peso meta (kg)</label><input class="input" name="goalWeight" type="number" inputmode="decimal" step="0.1" value="${p.goalWeight || ''}" placeholder="72"></div>
    <div class="field"><label>Nivel</label>${seg('level', [['principiante', 'Nuevo'], ['intermedio', 'Intermedio'], ['avanzado', 'Avanzado']], p.level || 'intermedio')}</div>
    <div class="field"><label>Días de pesas por semana</label>${seg('days', [[3, '3'], [4, '4'], [5, '5'], [6, '6']], p.days || 5)}</div>
    <div class="field"><label>¿Dónde entrenás?</label>${seg('equipment', [['gym', '🏋️ Gimnasio'], ['casa', '🏠 Casa']], p.equipment || 'gym')}</div>`;
}
function readForm(root) {
  const p = {};
  $$('input[name]', root).forEach((i) => { p[i.name] = i.type === 'number' ? parseFloat(i.value) : i.value.trim(); });
  $$('[data-seg]', root).forEach((s) => { const on = $('.on', s); const v = on?.dataset.v; p[s.dataset.seg] = isNaN(v) ? v : Number(v); });
  return p;
}
function bindSegs(root) {
  $$('[data-seg] button', root).forEach((b) => b.onclick = () => { $$('button', b.parentElement).forEach((x) => x.classList.toggle('on', x === b)); tap(); });
}

function openProfile() {
  const s = S(); const t = s.targets;
  openSheet(`<div class="row" style="gap:12px;margin-bottom:8px">${napo('happy')}<div><h2 style="margin:0">${esc(s.profile.name)}</h2><div class="muted">Mantenimiento ≈ ${t.tdee} kcal · Meta ${t.kcal} kcal</div></div></div>
    <form id="pform">${profileForm(s.profile)}</form>
    <div class="section-title">Inteligencia artificial</div>
    <div class="field"><label>Clave de API de Claude (opcional)</label><input class="input" id="apiKey" type="password" placeholder="sk-ant-…" value="${esc(s.settings.apiKey)}" autocomplete="off"></div>
    <div class="muted" style="font-size:12.5px;margin:-6px 0 14px">Se guarda en tus dispositivos (cifrada si sincronizas). Consíguela en console.anthropic.com → API Keys. Activa: chat libre, fotos de platos y rutinas a tu medida.</div>
    <div class="field"><label>Voz al correr</label><div class="seg" data-seg="voice"><button type="button" data-v="1" class="${s.settings.voice ? 'on' : ''}">🔊 Activada</button><button type="button" data-v="0" class="${s.settings.voice ? '' : 'on'}">Silencio</button></div></div>
    <button class="btn block" id="psave">Guardar cambios</button>
    <div class="section-title">Sincronización</div>
    <div class="card glass" id="syncBox"></div>
    <div class="section-title">Tus datos</div>
    <div class="grid2"><button class="btn ghost" id="pexp">Exportar</button><label class="btn ghost">Importar<input type="file" accept="application/json" id="pimp" hidden></label></div>
    <button class="btn block ghost mt" id="preset" style="color:#ff8fa3">Borrar todo</button>
    <div class="faint" style="font-size:11.5px;text-align:center;margin-top:16px">Napo Daily · las calorías y macros son estimaciones.</div>`, (sh) => {
    bindSegs(sh);
    $('#psave').onclick = () => {
      const p = { ...s.profile, ...readForm($('#pform')) };
      if (!p.name || !p.age || !p.height || !p.weight) { toast('Completa tus datos', '☝️'); return; }
      const regen = p.days !== s.profile.days || p.equipment !== s.profile.equipment || p.goal !== s.profile.goal || p.level !== s.profile.level;
      s.profile = p; s.targets = computeTargets({ ...p, weight: currentWeight() });
      s.settings.apiKey = $('#apiKey').value.trim();
      s.settings.voice = $('[data-seg="voice"] .on').dataset.v === '1';
      if (regen) s.plan = AI.localRoutine();
      save(); closeSheet(); setTab(tab); toast('Perfil actualizado');
    };
    $('#pexp').onclick = () => {
      const blob = new Blob([JSON.stringify(S(), (k, v) => (k === 'apiKey' ? '' : v), 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `napo-daily-${todayKey()}.json`; a.click();
    };
    $('#pimp').onchange = async (e) => {
      try { const obj = JSON.parse(await e.target.files[0].text()); obj.settings = { ...obj.settings, apiKey: S().settings.apiKey }; importData(obj); closeSheet(); setTab('today'); toast('Datos importados'); }
      catch { toast('Archivo no válido', '⚠️'); }
    };
    $('#preset').onclick = () => {
      const msg = Sync.isConnected()
        ? '¿Borrar los datos de ESTE dispositivo y desconectarlo de la sincronización? Tu copia en la nube y tus otros dispositivos no se tocan.'
        : '¿Borrar todos tus datos? No se puede deshacer.';
      if (confirm(msg)) { Sync.disconnect(); reset(); location.reload(); }
    };
    drawSyncBox();
  });
}

// ================= ONBOARDING =================
function onboarding() {
  const o = $('#onb'); o.hidden = false; document.body.classList.add('onboarding');
  let step = 0; let data = {};
  const dots = (n) => `<div class="dots">${[0, 1, 2].map((i) => `<i class="${i === n ? 'on' : ''}"></i>`).join('')}</div>`;
  const draw = () => {
    if (step === 0) {
      o.innerHTML = `<div class="step" style="text-align:center;padding-top:8vh">${napo('happy', 'lg')}
        <h1>Hola, soy <span class="grad-text">Napo</span>.</h1>
        <p class="lead">Tu coach diario para un cambio físico brutal: pesas, carreras con GPS y comida real de El Salvador.</p>
        ${dots(0)}<button class="btn block" id="n0">Empezar</button>
        <button class="btn block ghost mt" id="nSync">Ya uso Napo en otro dispositivo</button></div>`;
      $('#n0').onclick = () => { step = 1; draw(); };
      $('#nSync').onclick = () => { step = 'sync'; draw(); };
    } else if (step === 'sync') {
      o.innerHTML = `<div class="step" style="padding-top:4vh">${napo('wow', 'lg')}
        <h1>Traé tus datos</h1>
        <p class="lead">En tu otro dispositivo abre <b>Perfil → Sincronización → Copiar enlace</b> y ábrelo aquí. O pega tu código de sincronización:</p>
        <div class="field"><input class="input" id="nTok" placeholder="ghp_…" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
        <button class="btn block" id="nGo">Conectar</button>
        <button class="btn block ghost mt" id="nBack">Volver</button><div id="nErr" class="mt" style="color:#ff8fa3;font-size:13px"></div></div>`;
      $('#nBack').onclick = () => { step = 0; draw(); };
      $('#nGo').onclick = async () => {
        const b = $('#nGo'); b.disabled = true; b.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
        try {
          await Sync.connect($('#nTok').value);
          if (!S().profile) throw new Error('Conectado, pero aún no hay datos guardados con ese código. Crea tu perfil primero en el otro dispositivo.');
        } catch (e) { $('#nErr').textContent = e.message; b.disabled = false; b.textContent = 'Conectar'; }
      };
    } else if (step === 1) {
      o.innerHTML = `<div class="step">${dots(1)}<h1>Contame de vos</h1><p class="lead">Con esto calculo tus calorías, proteína y rutina.</p>
        <form id="of" class="glass card">${profileForm(data)}</form><button class="btn block" id="n1">Calcular mi plan</button></div>`;
      bindSegs(o);
      $('#n1').onclick = () => {
        data = readForm($('#of'));
        if (!data.name || !data.age || !data.height || !data.weight) { toast('Completa nombre, edad, altura y peso', '☝️'); return; }
        if (!data.goalWeight) data.goalWeight = data.weight;
        step = 2; draw();
      };
    } else {
      const t = computeTargets(data);
      o.innerHTML = `<div class="step">${dots(2)}<div style="text-align:center">${napo('fire', 'lg')}</div>
        <h1 style="text-align:center">Tu plan, ${esc(data.name)}</h1>
        <div class="card glass" style="text-align:center"><div class="muted">Meta diaria</div><div class="run-big" style="font-size:56px">${t.kcal}<small> kcal</small></div>
          <div class="grid3 mt"><div><div class="muted" style="font-size:12px">Proteína</div><b style="font-size:20px">${t.protein} g</b></div><div><div class="muted" style="font-size:12px">Carbos</div><b style="font-size:20px">${t.carbs} g</b></div><div><div class="muted" style="font-size:12px">Grasa</div><b style="font-size:20px">${t.fat} g</b></div></div>
          <div class="muted mt" style="font-size:13px">Mantenimiento ≈ ${t.tdee} kcal · ${t.water} vasos de agua al día</div></div>
        <button class="btn block" id="n2">¡Vamos a darle!</button></div>`;
      $('#n2').onclick = () => {
        const s = S();
        s.profile = data; s.targets = t;
        s.weights = [{ date: todayKey(), kg: data.weight }];
        s.plan = AI.localRoutine();
        save();
        finishOnboarding(); confetti();
      };
    }
  };
  draw();
}

function finishOnboarding() {
  const o = $('#onb');
  if (o.hidden) return;
  o.style.transition = 'opacity .5s'; o.style.opacity = 0;
  setTimeout(() => { o.hidden = true; o.style.opacity = ''; document.body.classList.remove('onboarding'); }, 500);
  setTab('today');
}

// ================= SINCRONIZACIÓN =================
const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Napo%20Daily%20sync';
const ago = (t) => {
  if (!t) return 'nunca';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : new Date(t).toLocaleString('es-SV', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

function paintSync() {
  const i = Sync.info(); const d = $('#syncDot');
  if (d) d.className = `sync-dot ${i.connected ? i.status : 'off'}`;
}

function drawSyncBox() {
  const box = $('#syncBox'); if (!box) return;
  const i = Sync.info();
  if (!i.connected) {
    box.innerHTML = `<div class="row" style="gap:10px"><span style="font-size:26px">☁️</span><div><h2>Usa Napo en todos tus dispositivos</h2>
      <div class="sub">Sin crear cuentas. Tus datos se guardan <b>cifrados</b> en un gist privado de tu GitHub y se mantienen al día solos.</div></div></div>
      <ol class="muted" style="font-size:13px;padding-left:20px;margin:12px 0">
        <li><a href="${TOKEN_URL}" target="_blank" rel="noopener" style="color:var(--lime)">Crea tu código en GitHub</a> (ya viene marcado el permiso <b>gist</b>; en Expiration elige <b>No expiration</b>) y toca <b>Generate token</b>.</li>
        <li>Cópialo (empieza con <b>ghp_</b>) y pégalo aquí.</li>
      </ol>
      <div class="field" style="margin-bottom:10px"><input class="input" id="syncTok" placeholder="ghp_…" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <button class="btn block" id="syncGo">Activar sincronización</button><div id="syncErr" class="mt" style="color:#ff8fa3;font-size:13px"></div>`;
    $('#syncGo').onclick = async () => {
      const b = $('#syncGo'); b.disabled = true; b.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
      try { await Sync.connect($('#syncTok').value); toast('Sincronización activada', '☁️'); }
      catch (e) { $('#syncErr').textContent = e.message; b.disabled = false; b.textContent = 'Activar sincronización'; }
      drawSyncBox();
    };
    return;
  }
  const label = { syncing: 'Sincronizando…', ok: 'Al día', error: 'Pendiente', idle: 'Conectado' }[i.status] || 'Conectado';
  box.innerHTML = `<div class="row between"><div class="row" style="gap:10px"><span style="font-size:26px">☁️</span><div><h2>${label}</h2>
    <div class="sub">Última sincronización: ${ago(i.lastSync)}</div></div></div><span class="sync-dot big ${i.status}"></span></div>
    ${i.status === 'error' ? `<div class="mt" style="color:#ff8fa3;font-size:13px">${esc(i.lastError)}</div>` : ''}
    <div class="muted mt" style="font-size:13px">Para conectar otro dispositivo, ábrele el <b>enlace</b> en el navegador, o pega el <b>código</b> en Napo. En iPhone con la app ya instalada en la pantalla de inicio, usa el código dentro de la app. Es tu llave: no la compartas con nadie.</div>
    <div class="grid2 mt"><button class="btn ghost sm" id="syncCopy">Copiar enlace</button><button class="btn ghost sm" id="syncCode">Copiar código</button></div>
    <button class="btn block ghost sm mt" id="syncNow">Sincronizar ya</button>
    <button class="btn block ghost sm mt" id="syncOff" style="color:#ff8fa3">Desconectar este dispositivo</button>`;
  $('#syncCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(Sync.setupLink()); toast('Enlace copiado', '🔗'); }
    catch { prompt('Copia este enlace:', Sync.setupLink()); }
  };
  $('#syncCode').onclick = async () => {
    const code = Sync.setupLink().split('#sync=')[1];
    try { await navigator.clipboard.writeText(decodeURIComponent(code)); toast('Código copiado', '🔑'); }
    catch { prompt('Copia este código:', decodeURIComponent(code)); }
  };
  $('#syncNow').onclick = () => Sync.syncNow();
  $('#syncOff').onclick = () => { if (confirm('¿Desconectar? Tus datos quedan en este dispositivo y en la nube, pero dejan de sincronizarse aquí.')) { Sync.disconnect(); drawSyncBox(); } };
}

Sync.onStatus(() => { paintSync(); drawSyncBox(); });

// Cuando llegan datos de otro dispositivo.
onChange((s, { local }) => {
  if (local) return;
  if (s.profile) s.targets = computeTargets({ ...s.profile, weight: currentWeight() });
  if (s.profile && !$('#onb').hidden) { finishOnboarding(); toast('¡Tus datos ya están aquí!', '☁️'); return; }
  if (!s.profile) return;
  const typing = document.activeElement?.closest?.('.screen, .sheet') && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (!typing && !$('#sheet').classList.contains('on')) RENDER[tab]();
});

// ================= inicio =================
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
const syncLink = Sync.init();
if (!S().profile) onboarding();
else {
  // Ajustar metas si el peso cambió.
  S().targets = computeTargets({ ...S().profile, weight: currentWeight() }); save();
}
if (S().profile) setTab('today');
if (syncLink) {
  toast('Conectando tus datos…', '☁️');
  Sync.connect(syncLink)
    .then(() => toast(S().profile ? 'Sincronización activada' : 'Conectado: crea tu perfil', '☁️'))
    .catch((e) => toast(e.message, '⚠️'));
} else if (Sync.isConnected()) Sync.syncNow();
document.addEventListener('visibilitychange', () => { if (!document.hidden && S().profile && tab === 'today') renderToday(); });
