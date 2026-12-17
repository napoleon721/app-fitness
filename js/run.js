// Seguimiento de carreras con GPS del teléfono.
import { currentWeight } from './store.js';

const R = 6371e3;
export function haversine(a, b) {
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// kcal netas aproximadas: correr ≈ 1.0 kcal/kg/km, caminar ≈ 0.55 kcal/kg/km.
export function runKcal(meters, seconds, kg = currentWeight()) {
  if (!meters || !seconds) return 0;
  const kmh = (meters / 1000) / (seconds / 3600);
  const factor = kmh >= 7 ? 1.0 : kmh >= 5 ? 0.7 : 0.55;
  return Math.round(factor * kg * (meters / 1000));
}

export const fmtPace = (secPerKm) => {
  if (!isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '--:--';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};
export const fmtTime = (sec) => {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export class Tracker {
  constructor({ onUpdate, onSplit, onError }) {
    Object.assign(this, { onUpdate, onSplit, onError });
    this.reset();
  }

  reset() {
    this.points = [];
    this.distance = 0;
    this.elapsed = 0;
    this.elev = 0;
    this.splits = [];
    this.state = 'idle';
    this.lastTick = 0;
    this.speed = 0;
    this.accuracy = null;
  }

  async start() {
    if (!('geolocation' in navigator)) {
      this.onError?.('Este navegador no tiene GPS disponible.');
      return;
    }
    this.state = 'running';
    this.startedAt = new Date().toISOString();
    this.lastTick = performance.now();
    this.watch = navigator.geolocation.watchPosition(
      (pos) => this.onPos(pos),
      (err) => this.onError?.(err.code === 1 ? 'Permite el acceso a tu ubicación en Ajustes › Safari › Ubicación.' : 'Buscando señal GPS…'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    this.timer = setInterval(() => this.tick(), 1000);
    try { this.wake = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
  }

  tick() {
    const now = performance.now();
    if (this.state === 'running') this.elapsed += (now - this.lastTick) / 1000;
    this.lastTick = now;
    this.onUpdate?.(this);
  }

  onPos(pos) {
    const { latitude: lat, longitude: lng, accuracy, altitude, speed } = pos.coords;
    this.accuracy = accuracy;
    if (this.state !== 'running') return;
    if (accuracy > 35) return; // descartar lecturas imprecisas
    const p = { lat, lng, alt: altitude, t: pos.timestamp };
    const prev = this.points.at(-1);
    if (prev && !prev.gap) {
      const d = haversine(prev, p);
      const dt = (p.t - prev.t) / 1000;
      if (d < 2) return; // ruido estando quieto
      if (dt > 0 && d / dt > 12) return; // salto imposible (> 43 km/h)
      const before = this.distance;
      this.distance += d;
      if (prev.alt != null && p.alt != null && p.alt > prev.alt) this.elev += p.alt - prev.alt;
      this.speed = speed ?? (dt ? d / dt : 0);
      const km = Math.floor(this.distance / 1000);
      if (km > Math.floor(before / 1000)) {
        const lastT = this.splits.reduce((a, s) => a + s.sec, 0);
        const split = { km, sec: this.elapsed - lastT };
        this.splits.push(split);
        this.onSplit?.(split, this);
      }
    }
    this.points.push(p);
    this.onUpdate?.(this);
  }

  pause() {
    this.state = 'paused';
    const last = this.points.at(-1);
    if (last) last.gap = true; // no unir la línea al reanudar
  }

  resume() {
    this.state = 'running';
    this.lastTick = performance.now();
  }

  stop() {
    navigator.geolocation.clearWatch(this.watch);
    clearInterval(this.timer);
    this.wake?.release?.();
    this.state = 'done';
    return {
      date: this.startedAt,
      distance: Math.round(this.distance),
      duration: Math.round(this.elapsed),
      pace: this.distance > 0 ? this.elapsed / (this.distance / 1000) : 0,
      elev: Math.round(this.elev),
      kcal: runKcal(this.distance, this.elapsed),
      splits: this.splits,
      path: this.points.map((p) => [+p.lat.toFixed(6), +p.lng.toFixed(6), p.gap ? 1 : 0]),
    };
  }
}
