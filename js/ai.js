// Inteligencia de Napo: Claude (si configuras tu clave) + motor local que
// funciona sin internet ni clave.
import { S, totals, todayKey, burned, currentWeight, lastNDays } from './store.js';
import { FOODS, foodById, MEAL_TEMPLATES, SPLITS, EXERCISES, RUN_SESSIONS } from './data.js';

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@1.22.0';
const MODEL = 'claude-opus-5-5';
let clientPromise = null;

export const hasAI = () => !!S().settings.apiKey;

async function client() {
  const key = S().settings.apiKey;
  if (!clientPromise || clientPromise.key !== key) {
    clientPromise = import(SDK_URL).then(({ default: Anthropic }) =>
      // La clave vive solo en tu teléfono; la app es personal.
      new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }));
    clientPromise.key = key;
  }
  return clientPromise;
}

function context() {
  const s = S();
  const p = s.profile || {};
  const t = s.targets || {};
  const tt = totals();
  const week = lastNDays(7).map((k) => {
    const x = totals(k);
    return `${k}: ${Math.round(x.kcal)} kcal, ${Math.round(x.p)} g prot, quemadas ${burned(k)}`;
  }).join('\n');
  const runs = s.runs.slice(-5).map((r) =>
    `${r.date.slice(0, 10)}: ${(r.distance / 1000).toFixed(2)} km en ${Math.round(r.duration / 60)} min`).join('\n') || 'ninguna';
  const wos = s.workouts.slice(-5).map((w) => `${w.date.slice(0, 10)}: ${w.name}, ${w.sets.length} series`).join('\n') || 'ninguno';
  const meals = (s.days[todayKey()]?.meals || []).map((m) => `${m.slot}: ${m.name} (${Math.round(m.kcal)} kcal)`).join('; ') || 'nada aún';
  return `PERFIL: ${p.name}, ${p.sex === 'm' ? 'hombre' : 'mujer'}, ${p.age} años, ${p.height} cm, peso actual ${currentWeight()} kg, meta ${p.goalWeight} kg, objetivo ${p.goal}, nivel ${p.level}, ${p.days} días/semana, entrena en ${p.equipment === 'gym' ? 'gimnasio' : 'casa'}.
METAS DIARIAS: ${t.kcal} kcal, ${t.protein} g proteína, ${t.carbs} g carbos, ${t.fat} g grasa, ${t.water} vasos de agua.
HOY (${todayKey()}): comido ${Math.round(tt.kcal)} kcal, ${Math.round(tt.p)} g prot. Comidas: ${meals}. Quemadas en ejercicio: ${burned()} kcal.
ÚLTIMOS 7 DÍAS:\n${week}
CARRERAS RECIENTES:\n${runs}
ENTRENOS RECIENTES:\n${wos}`;
}

const SYSTEM = `Eres Napo, el coach personal dentro de la app Napo Daily. Hablas español salvadoreño natural y cercano (puedes usar "vos" con moderación), motivador pero directo, sin rodeos.
Tu usuario vive en El Salvador y busca un cambio físico fuerte entrenando pesas y corriendo. Reglas:
- Recomienda comida REAL que se consigue en El Salvador: tiendita, mercado, Super Selectos, Walmart/La Despensa, PriceSmart. Pupusas, frijoles, tortillas, huevos, pollo, atún, plátano, queso, frutas de temporada. Nada de ingredientes exóticos o caros.
- Considera el calor y la humedad: hidratación, correr temprano (5–6 a. m.) o de noche.
- Sé concreto: porciones, series, repeticiones, kilómetros, ritmos.
- Respuestas cortas para leer en el teléfono: máximo ~150 palabras salvo que pidan un plan completo. Usa viñetas cuando ayude.
- No eres médico: si hay dolor fuerte, mareos o lesiones, recomienda consultar a un profesional.`;

export async function chat(history, onText) {
  const c = await client();
  const stream = c.beta.messages.stream({
    model: MODEL,
    max_tokens: 4000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: `${SYSTEM}\n\nDATOS DEL USUARIO:\n${context()}`,
    messages: history.map((m) => ({ role: m.role, content: m.content })),
  });
  stream.on('text', (d) => onText(d));
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Napo no pudo responder a eso. Prueba con otra pregunta.');
  return msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

async function askJSON(prompt, schema, image) {
  const c = await client();
  const content = image
    ? [{ type: 'image', source: { type: 'base64', media_type: image.type, data: image.data } }, { type: 'text', text: prompt }]
    : prompt;
  const msg = await c.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: `${SYSTEM}\n\nDATOS DEL USUARIO:\n${context()}`,
    messages: [{ role: 'user', content }],
  });
  if (msg.stop_reason === 'refusal') throw new Error('Napo no pudo procesar eso.');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

// ---------- Registrar comida con lenguaje natural ----------
const ITEMS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'portion', 'kcal', 'p', 'c', 'f'],
        properties: {
          name: { type: 'string' }, portion: { type: 'string' },
          kcal: { type: 'number' }, p: { type: 'number' }, c: { type: 'number' }, f: { type: 'number' },
        },
      },
    },
  },
};

export async function parseMeal(text, image) {
  if (hasAI()) {
    try {
      const prompt = image
        ? `Identifica la comida de esta foto (contexto: El Salvador). ${text ? `Nota del usuario: "${text}". ` : ''}Estima cada alimento con porción y macros realistas.`
        : `El usuario comió: "${text}". Separa cada alimento, estima porción y macros realistas para cómo se sirve en El Salvador.`;
      const out = await askJSON(prompt, ITEMS_SCHEMA, image);
      return out.items.map((x) => ({ ...x, ai: true }));
    } catch (e) {
      console.warn(e);
      if (image) throw e;
    }
  }
  return localParse(text);
}

const NUMS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, media: 0.5, medio: 0.5 };
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function localParse(text) {
  // "con" separa alimentos ("pupusas con curtido") salvo en nombres típicos ("café con leche").
  const parts = norm(text)
    .replace(/\bcon (leche|queso|pollo|chicharron|alguashte|azucar|nuegados)/g, 'con_$1')
    .split(/,|\by\b|\bcon\b|\+|\n/)
    .map((s) => s.replace(/con_/g, 'con ').trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    let qty = 1;
    const m = part.match(/^(\d+(?:\.\d+)?)/);
    if (m) qty = parseFloat(m[1]);
    else { const w = part.split(' ')[0]; if (NUMS[w]) qty = NUMS[w]; }
    const words = part.split(/\s+/).filter((w) => w.length > 2 && !NUMS[w]);
    let best = null; let score = 0;
    for (const f of FOODS) {
      const hay = norm(`${f.name} ${f.alias}`).split(/[^a-z0-9ñ]+/);
      let s = 0;
      for (const w of words) {
        const stem = w.replace(/(es|s)$/, '');
        if (hay.some((h) => h.startsWith(stem))) s += stem.length;
      }
      if (s && words[0] && hay[0].startsWith(words[0].replace(/(es|s)$/, ''))) s += 2; // el plato empieza igual
      s -= hay.length * 0.05; // a igual coincidencia, el nombre más específico
      if (s > score) { score = s; best = f; }
    }
    if (best && score >= 2.5) {
      out.push({ name: best.name, portion: `${qty} × ${best.portion}`, kcal: best.kcal * qty, p: best.p * qty, c: best.c * qty, f: best.f * qty, foodId: best.id });
    }
  }
  return out;
}

// ---------- Plan de comidas ----------
export function localMealPlan(seed = new Date().getDate()) {
  const t = S().targets;
  const goal = S().profile?.goal;
  const pool = goal === 'bulk' ? MEAL_TEMPLATES : MEAL_TEMPLATES.slice(0, 3);
  const tpl = pool[seed % pool.length];
  const plan = {};
  let kcal = 0;
  for (const [slot, items] of Object.entries(tpl.meals)) {
    plan[slot] = items.map(([id, q]) => ({ ...foodById[id], qty: q }));
    for (const x of plan[slot]) kcal += x.kcal * x.qty;
  }
  // Ajustar porciones para acercarse a la meta calórica.
  const scale = Math.min(1.8, Math.max(0.6, t.kcal / kcal));
  for (const slot of Object.keys(plan)) {
    for (const x of plan[slot]) x.qty = Math.round(x.qty * scale * 2) / 2 || 0.5;
  }
  return { name: tpl.name, plan };
}

// ---------- Rutina ----------
const ROUTINE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['days', 'notes'],
  properties: {
    notes: { type: 'string' },
    days: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'focus', 'exercises'],
        properties: {
          name: { type: 'string' }, focus: { type: 'string' },
          exercises: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'muscle', 'sets', 'reps', 'rest'],
              properties: {
                name: { type: 'string' }, muscle: { type: 'string' },
                sets: { type: 'integer' }, reps: { type: 'string' }, rest: { type: 'integer' },
              },
            },
          },
        },
      },
    },
  },
};

export function localRoutine() {
  const p = S().profile;
  const split = SPLITS[p.days] || SPLITS[4];
  const scheme = {
    cut: { sets: 3, reps: '10–12', rest: 60 },
    recomp: { sets: 4, reps: '8–12', rest: 75 },
    bulk: { sets: 4, reps: '6–10', rest: 120 },
  }[p.goal];
  const lvlSets = p.level === 'principiante' ? -1 : p.level === 'avanzado' ? 1 : 0;
  return {
    source: 'local',
    notes: `Rutina ${split.length} días para ${p.goal === 'cut' ? 'definir' : p.goal === 'bulk' ? 'ganar masa' : 'recomposición'}. Sube peso cuando completes todas las repeticiones con buena técnica. Cardio: ${p.goal === 'bulk' ? '2' : '3–4'} carreras por semana.`,
    days: split.map((d) => ({
      name: d.name,
      focus: d.focus,
      exercises: d.ex.map((id) => {
        const e = EXERCISES[id];
        const core = ['plancha', 'elev-piernas', 'burpees'].includes(id);
        return {
          name: p.equipment === 'gym' ? e.name : e.home,
          muscle: e.muscle,
          sets: Math.max(2, scheme.sets + lvlSets),
          reps: core ? (id === 'plancha' ? '40 s' : '12–15') : scheme.reps,
          rest: scheme.rest,
        };
      }),
    })),
    runs: RUN_SESSIONS.slice(0, p.goal === 'bulk' ? 2 : 4),
  };
}

export async function aiRoutine() {
  const p = S().profile;
  const out = await askJSON(
    `Diseña mi rutina semanal de pesas de ${p.days} días (${p.equipment === 'gym' ? 'gimnasio común en El Salvador' : 'en casa con lo que hay: mochila con peso, garrafones, silla, escalón'}). Objetivo: ${p.goal}. Nivel: ${p.level}. Incluye 5–7 ejercicios por día con series, repeticiones (texto) y descanso en segundos. En notes da 2–3 frases clave sobre progresión y cómo meter las carreras en la semana.`,
    ROUTINE_SCHEMA,
  );
  return { ...out, source: 'ai', runs: localRoutine().runs };
}

// ---------- Coach sin clave ----------
export function localReply(q) {
  const s = S();
  const t = s.targets;
  const tt = totals();
  const left = Math.round(t.kcal - tt.kcal + burned());
  const pLeft = Math.max(0, Math.round(t.protein - tt.p));
  const n = norm(q);
  if (/(cen|comer|como|almuerz|desayun|hambre|comida)/.test(n)) {
    const opts = pLeft > 40
      ? ['1 lata de atún + 2 tortillas + ensalada', 'Pechuga a la plancha (150 g) + ½ taza de frijoles + ensalada', '3 huevos picados + 1 tortilla + queso fresco']
      : ['Yogur griego + guineo', '2 huevos cocidos + 1 tortilla', 'Papaya + 30 g de maní'];
    return `Te quedan **${left} kcal** y **${pLeft} g de proteína** hoy.\n\nOpciones fáciles de tienda o súper:\n• ${opts.join('\n• ')}\n\n${left < 0 ? 'Ya pasaste la meta: algo liviano y alto en proteína.' : 'Prioriza la proteína primero.'}`;
  }
  if (/(rutina|entren|pesas|gym|gimnasio)/.test(n)) {
    const r = s.plan || localRoutine();
    const idx = s.workouts.length % r.days.length;
    const d = r.days[idx];
    return `Hoy te toca **${d.name}** (${d.focus}):\n• ${d.exercises.map((e) => `${e.name}: ${e.sets}×${e.reps}`).join('\n• ')}\n\nAbre la pestaña Entrenar para registrarlo serie por serie.`;
  }
  if (/(corr|km|carrera|cardio|trot)/.test(n)) {
    const total = s.runs.reduce((a, r) => a + r.distance, 0) / 1000;
    const sess = RUN_SESSIONS[s.runs.length % RUN_SESSIONS.length];
    return `Llevas **${total.toFixed(1)} km** registrados. Próxima sesión sugerida: **${sess.name}**: ${sess.detail}\n\nHidrátate bien: con el calor de El Salvador pierdes mucho líquido.`;
  }
  if (/(agua|hidrat)/.test(n)) {
    const w = s.days[todayKey()]?.water || 0;
    return `Vas **${w}/${t.water} vasos**. Con el calor, súmale 1–2 vasos por cada carrera. Un suero oral después de correr más de 1 h ayuda mucho.`;
  }
  if (/(peso|bajar|progreso|avance)/.test(n)) {
    const ws = s.weights;
    if (ws.length < 2) return 'Registra tu peso 2–3 veces por semana en ayunas (Hoy → Peso) y te digo cómo vas.';
    const diff = ws.at(-1).kg - ws[0].kg;
    return `Desde ${ws[0].date} has cambiado **${diff > 0 ? '+' : ''}${diff.toFixed(1)} kg**. Lo ideal al definir es bajar 0.5–1 % del peso por semana.`;
  }
  return `¡Aquí estoy! Hoy llevas **${Math.round(tt.kcal)} / ${t.kcal} kcal** y **${Math.round(tt.p)} / ${t.protein} g de proteína**.\n\nPregúntame qué cenar, cuál es tu rutina de hoy, cómo vas corriendo o cómo va tu peso.\n\n_Para respuestas con IA completa, agrega tu clave de Claude en Perfil._`;
}
