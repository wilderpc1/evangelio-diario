// Funciones puras (sin navegador): guion, subtítulos, silencios y cortes. Se prueban con `npm run probar-editor`.

export const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const limpiar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const contar = (t) => limpiar(t).split(' ').filter(Boolean).length;

/** Separa en oraciones sin perder ningún carácter visible. */
export function oraciones(texto) {
  return (limpiar(texto).match(/.+?(?:[.!?…]+["»”)]*(?=\s|$)|$)/g) || []).map(limpiar).filter(Boolean);
}

/** Guion → escenas. Respeta los saltos de línea; si es un solo bloque, agrupa oraciones. */
export function dividirGuion(texto, maxPalabras = 22) {
  const lineas = String(texto ?? '').split(/\n+/).map(limpiar).filter(Boolean);
  const salida = [];
  for (const linea of lineas) {
    let actual = '';
    for (const o of oraciones(linea)) {
      if (actual && contar(actual) + contar(o) > maxPalabras) { salida.push(actual); actual = ''; }
      actual = limpiar(`${actual} ${o}`);
    }
    if (actual) salida.push(actual);
  }
  return salida;
}

/** Segundos que toma leer un texto en voz alta, a ritmo de redes. */
export const duracionLectura = (texto) => Math.max(1.8, +(contar(texto) / 2.6 + 0.4).toFixed(1));

/** Frases {ini,fin,texto} → palabras con tiempo estimado según su largo. */
export function palabrasDe(frases) {
  const out = [];
  frases.forEach((f, i) => {
    const ps = limpiar(f.texto).split(' ').filter(Boolean);
    const peso = ps.map((p) => p.length + 2);
    const total = peso.reduce((a, b) => a + b, 0);
    let t = f.ini;
    ps.forEach((p, k) => {
      const d = ((f.fin - f.ini) * peso[k]) / total;
      out.push({ t: p, ini: t, fin: t + d, f: i });
      t += d;
    });
  });
  return out;
}

/** Lleva palabras del tiempo del video original al tiempo del video final. tramos: [{ini,fin}] en orden de salida. */
export function mapearPalabras(palabras, tramos) {
  let salida = 0;
  const ts = tramos.map((s) => { const r = { ...s, out: salida }; salida += s.fin - s.ini; return r; });
  const out = [];
  for (const p of palabras) {
    const m = (p.ini + p.fin) / 2;
    let mejor = null, dist = 0.3;
    for (const s of ts) {
      const d = m < s.ini ? s.ini - m : m > s.fin ? m - s.fin : 0;
      if (d === 0) { mejor = s; break; }
      if (d < dist) { mejor = s; dist = d; }
    }
    if (!mejor) continue;
    const a = limitar(p.ini, mejor.ini, mejor.fin), b = limitar(p.fin, mejor.ini, mejor.fin);
    out.push({ ...p, ini: mejor.out + a - mejor.ini, fin: mejor.out + b - mejor.ini });
  }
  return out.sort((a, b) => a.ini - b.ini);
}

/** Agrupa palabras en los bloques que se ven en pantalla. */
export function agrupar(palabras, max = 4) {
  const g = [];
  for (const p of palabras) {
    const u = g[g.length - 1];
    if (!u || u.palabras.length >= max || u.f !== p.f || p.ini - u.fin > 0.8) g.push({ ini: p.ini, fin: p.fin, f: p.f, palabras: [p] });
    else { u.palabras.push(p); u.fin = Math.max(u.fin, p.fin); }
  }
  // Evita parpadeos: mantiene el bloque hasta el siguiente si el hueco es corto.
  g.forEach((b, i) => {
    const s = g[i + 1];
    b.fin = s ? (s.ini - b.fin < 0.35 ? s.ini : b.fin) : b.fin;
    if (b.fin - b.ini < 0.2) b.fin = Math.min(b.ini + 0.2, s ? Math.max(s.ini, b.ini + 0.05) : b.ini + 0.2);
  });
  return g;
}

/** Acepta 12.5, "12,5", "01:02.5", "00:01:02,500". Devuelve segundos o NaN. */
export function aSegundos(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(',', '.');
  if (!/^\d+(:\d+){0,2}(\.\d+)?$/.test(s)) return NaN;
  return s.split(':').reduce((a, x) => a * 60 + parseFloat(x), 0);
}
export function aReloj(s) {
  const d = Math.round(Math.max(0, s) * 10), h = Math.floor(d / 36000), m = Math.floor(d / 600) % 60;
  const seg = ((d % 600) / 10).toFixed(1).padStart(4, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${seg}` : `${m}:${seg}`;
}
const relojSrt = (s) => {
  const ms = Math.round(Math.max(0, s) * 1000), z = (n, k = 2) => String(n).padStart(k, '0');
  return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)},${z(ms % 1000, 3)}`;
};
export const generarSrt = (bloques) => bloques.map((b, i) =>
  `${i + 1}\n${relojSrt(b.ini)} --> ${relojSrt(b.fin)}\n${b.palabras.map((p) => p.t).join(' ')}\n`).join('\n');

export function leerSrt(texto) {
  const out = [];
  for (const bloque of String(texto).replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\s*\n/)) {
    const ls = bloque.split('\n'), i = ls.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = ls[i].split('-->').map((x) => aSegundos(x.trim().split(/\s/)[0]));
    const t = limpiar(ls.slice(i + 1).join(' ').replace(/<[^>]*>/g, ''));
    if (t && b > a) out.push({ ini: a, fin: b, texto: t });
  }
  return out;
}

/** Volumen (RMS por ventana) → tramos con voz [{ini,fin}]. `corte` 0..1: mayor = quita más. */
export function detectarVoz(rms, paso, { corte = 0.35, minSilencio = 0.45, margen = 0.12 } = {}) {
  const dur = rms.length * paso;
  if (!rms.length) return [];
  const db = Array.from(rms, (x) => Math.max(-60, 20 * Math.log10(x + 1e-9)));
  const ord = [...db].sort((a, b) => a - b);
  const piso = ord[Math.floor(ord.length * 0.05)], techo = ord[Math.floor(ord.length * 0.95)];
  if (techo - piso < 8) return [{ ini: 0, fin: dur }]; // volumen parejo: no hay pausas que quitar
  const umbral = piso + (techo - piso) * corte;
  const t = [];
  db.forEach((v, i) => {
    if (v < umbral) return;
    const u = t[t.length - 1], ini = i * paso;
    if (u && ini - u.fin < minSilencio) u.fin = ini + paso; else t.push({ ini, fin: ini + paso });
  });
  const largos = t.filter((s) => s.fin - s.ini >= 0.15); // descarta chasquidos
  return largos.map((s) => ({ ini: Math.max(0, s.ini - margen), fin: Math.min(dur, s.fin + margen) }));
}

/** Reparte un texto escrito a mano sobre los tramos con voz. */
export function repartir(texto, tramos, maxPalabras = 10) {
  const total = tramos.reduce((a, s) => a + s.fin - s.ini, 0);
  const frases = oraciones(texto).flatMap((o) => {
    const ps = o.split(' '), n = Math.ceil(ps.length / maxPalabras), k = Math.ceil(ps.length / n);
    return Array.from({ length: n }, (_, i) => ps.slice(i * k, (i + 1) * k).join(' ')).filter(Boolean);
  });
  const peso = frases.map((f) => f.length + 2), suma = peso.reduce((a, b) => a + b, 0);
  const enFuente = (x, esFin) => {
    for (const s of tramos) {
      const d = s.fin - s.ini;
      if (x < d || (esFin && x <= d + 1e-6)) return s.ini + Math.min(x, d);
      x -= d;
    }
    return tramos.length ? tramos[tramos.length - 1].fin : 0;
  };
  let a = 0;
  return frases.map((f, i) => {
    const b = a + (total * peso[i]) / suma;
    const r = { ini: enFuente(a, false), fin: enFuente(b, true), texto: f };
    a = b;
    return r;
  });
}

/** Punto más silencioso cerca de t. */
export function puntoQuieto(rms, paso, t, radio) {
  let mejor = t, min = Infinity;
  for (let i = Math.max(0, Math.floor((t - radio) / paso)); i < Math.min(rms.length, (t + radio) / paso); i++) {
    if (rms[i] < min) { min = rms[i]; mejor = (i + 0.5) * paso; }
  }
  return mejor;
}

/** Divide en partes de ~n segundos, cortando en pausas. */
export function partesIguales(dur, n, rms = [], paso = 0.05) {
  const total = Math.max(1, Math.round(dur / n)), out = [];
  let a = 0;
  for (let i = 1; i <= total; i++) {
    const b = i === total ? dur : puntoQuieto(rms, paso, (dur * i) / total, Math.min(3, n / 5));
    out.push({ ini: a, fin: b });
    a = b;
  }
  return out;
}

/** Ordena y corrige frases que vienen de la IA (tiempos cruzados, fuera de rango, vacías). */
export function sanearFrases(lista, desde, hasta) {
  const f = (Array.isArray(lista) ? lista : []).map((x) => ({ ini: desde + aSegundos(x?.ini), fin: desde + aSegundos(x?.fin), texto: limpiar(x?.texto) }))
    .filter((x) => x.texto && Number.isFinite(x.ini) && x.ini < hasta).sort((a, b) => a.ini - b.ini);
  f.forEach((x, i) => {
    const tope = f[i + 1] ? Math.max(f[i + 1].ini, x.ini + 0.1) : hasta;
    if (!(x.fin > x.ini)) x.fin = x.ini + duracionLectura(x.texto);
    x.fin = Math.max(x.ini + 0.1, Math.min(x.fin, tope));
  });
  return f;
}

/** Momentos elegidos por la IA → clips válidos ajustados a frases completas. */
export function sanearMomentos(lista, frases, dur) {
  return (Array.isArray(lista) ? lista : []).map((m) => {
    let ini = aSegundos(m?.ini), fin = aSegundos(m?.fin);
    if (!(fin > ini)) return null;
    const a = frases.find((f) => f.fin > ini + 0.2), b = [...frases].reverse().find((f) => f.ini < fin - 0.2);
    if (a) ini = a.ini - 0.15;
    if (b) fin = b.fin + 0.25;
    return { ini: limitar(ini, 0, dur), fin: limitar(fin, 0, dur), titulo: limpiar(m.titulo), motivo: limpiar(m.motivo) };
  }).filter((m) => m && m.fin - m.ini >= 3).sort((a, b) => a.ini - b.ini);
}

/** Conserva los tramos hasta sumar `max` segundos (0 = sin límite). */
export function limitarTramos(tramos, max) {
  if (!max) return tramos;
  const out = []; let queda = max;
  for (const s of tramos) { if (queda < 0.05) break; const d = Math.min(queda, s.fin - s.ini); out.push({ ...s, fin: s.ini + d }); queda -= d; }
  return out;
}
/**
 * Reparte un tiempo total entre partes: [{dur, min, max}] → duraciones nuevas.
 * Las fijas (voz grabada) llevan min = max = dur. Si no alcanza, se acerca lo más posible.
 */
export function repartirDuracion(partes, total) {
  const r = partes.map((p) => p.dur), libre = new Set(partes.map((_, i) => i).filter((i) => partes[i].max > partes[i].min));
  partes.forEach((p, i) => { if (!libre.has(i)) r[i] = p.dur; });
  while (libre.size) {
    const fijo = r.reduce((a, d, i) => a + (libre.has(i) ? 0 : d), 0), base = [...libre].reduce((a, i) => a + partes[i].dur, 0), f = Math.max(0, total - fijo) / base;
    const pedido = [...libre].map((i) => [i, partes[i].dur * f]), exceso = pedido.reduce((a, [i, d]) => a + limitar(d, partes[i].min, partes[i].max) - d, 0);
    let tope = false;
    for (const [i, d] of pedido) { const c = limitar(d, partes[i].min, partes[i].max); r[i] = c; if (exceso >= 0 ? c > d + 1e-9 : c < d - 1e-9) { libre.delete(i); tope = true; } }
    if (!tope) break;
  }
  return r;
}
