// Motor de video: abre archivos, dibuja cada cuadro, previsualiza y exporta. Todo ocurre en el dispositivo.
import * as MB from '../lib/mediabunny.min.mjs';

export const W = 1080, H = 1920;
export const PALETAS = [
  ['#2a1470', '#8b5cff', '#f7c548'], ['#0b3b5c', '#17a2b8', '#ffe08a'], ['#5c1130', '#e0486f', '#ffb870'],
  ['#123d2c', '#2fa36b', '#e9f28a'], ['#40210f', '#d9702e', '#ffe0a3'], ['#17181f', '#4d5268', '#f1efe8'],
];
export const FILTROS = { natural: 'none', calido: 'sepia(.22) saturate(1.25) contrast(1.04)', cine: 'contrast(1.16) saturate(.82) brightness(.95)', vivo: 'saturate(1.45) contrast(1.06)', byn: 'grayscale(1) contrast(1.12)' };
export const FUENTES = { impacto: '400 {}px Anton', limpio: '700 {}px "DM Sans"', moderno: '700 {}px "Space Grotesk"' };

export const cargarFuentes = () => Promise.all(Object.values(FUENTES).map((f) => document.fonts.load(f.replace('{}', 40), 'Áñ')));

// ---------- Archivos ----------
export async function abrirVideo(archivo) {
  const input = new MB.Input({ source: new MB.BlobSource(archivo), formats: MB.ALL_FORMATS });
  let video;
  try { video = await input.getPrimaryVideoTrack(); } catch { throw new Error('No se pudo leer el archivo. Usa MP4, MOV, WebM o MKV.'); }
  if (!video) throw new Error('Ese archivo no tiene video.');
  if (!(await video.canDecode())) throw new Error(`Este navegador no puede leer el formato de ese video (${await video.getCodec() || 'desconocido'}). Conviértelo a MP4 H.264 o prueba con Chrome o Edge actualizados.`);
  let audio = await input.getPrimaryAudioTrack();
  const avisoAudio = audio && !(await audio.canDecode());
  if (avisoAudio) audio = null;
  const el = document.createElement('video');
  Object.assign(el, { playsInline: true, preload: 'auto', src: URL.createObjectURL(archivo) });
  return { tipo: 'video', nombre: archivo.name, archivo, video, audio, avisoAudio, el, dur: await video.computeDuration(), w: await video.getDisplayWidth(), h: await video.getDisplayHeight() };
}
export function cerrarVideo(m) {
  if (m?.tipo !== 'video') return;
  m.el.pause(); URL.revokeObjectURL(m.el.src); m.el.removeAttribute('src'); m.video.input.dispose();
}
export async function abrirImagen(blob) {
  try { const bmp = await createImageBitmap(blob); return { tipo: 'imagen', bmp, w: bmp.width, h: bmp.height }; } catch { throw new Error('No se pudo abrir esa imagen. Usa JPG, PNG o WebP.'); }
}
let ctxAudio;
export const contextoAudio = () => (ctxAudio ||= new AudioContext());
export async function abrirAudio(blob) {
  try { return await contextoAudio().decodeAudioData(await blob.arrayBuffer()); } catch { throw new Error('No se pudo leer ese audio. Usa MP3, WAV, M4A u OGG.'); }
}

/** Una sola pasada: volumen cada 50 ms (para pausas) y voz a 16 kHz (para transcribir). */
export async function analizarAudio(m, avance) {
  const hz = 16000, paso = 0.05, n = Math.ceil(m.dur * hz), pcm = new Int16Array(n), rms = new Float32Array(Math.ceil(m.dur / paso));
  if (m.audio) {
    for await (const { buffer, timestamp } of new MB.AudioBufferSink(m.audio).buffers(0, m.dur)) {
      const cs = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), r = buffer.sampleRate / hz;
      const j0 = Math.max(0, Math.ceil(timestamp * hz)), j1 = Math.min(n, Math.ceil((timestamp + buffer.duration) * hz));
      for (let j = j0; j < j1; j++) {
        const a = Math.max(0, Math.floor((j / hz - timestamp) * buffer.sampleRate)), b = Math.min(buffer.length, Math.max(a + 1, Math.floor(a + r)));
        let s = 0;
        for (const c of cs) for (let k = a; k < b; k++) s += c[k];
        pcm[j] = Math.max(-1, Math.min(1, s / (cs.length * Math.max(1, b - a)))) * 32767;
      }
      avance?.(timestamp / m.dur);
    }
    const v = hz * paso;
    for (let i = 0; i < rms.length; i++) {
      let s = 0; const f = Math.min(n, (i + 1) * v);
      for (let k = i * v; k < f; k++) s += (pcm[k] / 32767) ** 2;
      rms[i] = Math.sqrt(s / Math.max(1, f - i * v));
    }
  }
  return { pcm, hz, rms, paso, dur: m.dur };
}

// ---------- Dibujo ----------
const mini = document.createElement('canvas'); mini.width = 36; mini.height = 64;
const mctx = mini.getContext('2d');

function cubrir(ctx, img, w, h, zoom, fx = 0.5, fy = 0.5) {
  const e = Math.max(W / w, H / h) * zoom, dw = w * e, dh = h * e;
  ctx.drawImage(img, (W - dw) * fx, (H - dh) * fy, dw, dh);
}
function fondo(ctx, i, t) {
  const [a, b, c] = PALETAS[i % PALETAS.length];
  ctx.fillStyle = a; ctx.fillRect(0, 0, W, H);
  const mancha = (x, y, r, color, alfa) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, `${color}00`);
    ctx.globalAlpha = alfa; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };
  mancha(W * (0.25 + 0.2 * Math.sin(t * 0.5 + i)), H * (0.25 + 0.1 * Math.cos(t * 0.4)), 900, b, 0.95);
  mancha(W * (0.85 + 0.15 * Math.cos(t * 0.45)), H * (0.8 + 0.08 * Math.sin(t * 0.6 + i)), 720, c, 0.5);
  ctx.globalAlpha = 1;
}
const rect = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

function lineas(ctx, piezas, max) {
  const esp = ctx.measureText(' ').width, ls = [{ w: 0, ps: [] }];
  for (const p of piezas) {
    const w = ctx.measureText(p.t).width; let l = ls[ls.length - 1];
    if (l.ps.length && l.w + esp + w > max) { l = { w: 0, ps: [] }; ls.push(l); }
    l.ps.push({ ...p, x: l.w ? l.w + esp : 0, w }); l.w = l.w ? l.w + esp + w : w;
  }
  return ls;
}
function ajustar(ctx, piezas, fuente, tam, max, maxLineas) {
  for (; ; tam -= 6) {
    ctx.font = fuente.replace('{}', tam);
    const ls = lineas(ctx, piezas, max);
    if (tam <= 34 || (ls.length <= maxLineas && ls.every((l) => l.w <= max))) return { ls, tam };
  }
}
function subtitulo(ctx, b, t, e) {
  const may = e.sub === 'impacto', ps = b.palabras.map((p) => ({ ...p, t: may ? p.t.toUpperCase() : p.t }));
  const { ls, tam } = ajustar(ctx, ps, FUENTES[e.sub] || FUENTES.impacto, e.tam, W - 180, 3);
  const alto = tam * (may ? 1.22 : 1.28), total = ls.length * alto;
  const y0 = Math.max(120, Math.min(H - 200 - total, H * e.pos - total / 2));
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  if (e.sub === 'limpio') {
    const w = Math.max(...ls.map((l) => l.w)) + 72;
    ctx.fillStyle = 'rgba(10,10,14,.78)'; rect(ctx, (W - w) / 2, y0 - 22, w, total + 44, 28); ctx.fill();
  }
  ls.forEach((l, i) => {
    const y = y0 + alto * (i + 0.5);
    for (const p of l.ps) {
      const x = (W - l.w) / 2 + p.x, activa = t >= p.ini && t < p.fin;
      if (e.sub === 'moderno' && activa) { ctx.fillStyle = e.color; rect(ctx, x - 14, y - tam * 0.62, p.w + 28, tam * 1.2, 16); ctx.fill(); }
      if (e.sub !== 'limpio' && !(e.sub === 'moderno' && activa)) { ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.lineWidth = tam * 0.16; ctx.strokeText(p.t, x, y); }
      ctx.fillStyle = activa ? (e.sub === 'moderno' ? '#0b0b0f' : e.color) : '#fff';
      ctx.fillText(p.t, x, y);
    }
  });
}
function titulo(ctx, texto) {
  const { ls, tam } = ajustar(ctx, texto.trim().split(/\s+/).map((t) => ({ t })), FUENTES.moderno, 76, W - 240, 3);
  const alto = tam * 1.2, w = Math.max(...ls.map((l) => l.w)) + 80, h = ls.length * alto + 48;
  ctx.fillStyle = '#fff'; rect(ctx, (W - w) / 2, 220, w, h, 30); ctx.fill();
  ctx.fillStyle = '#0b0b0f'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ls.forEach((l, i) => l.ps.forEach((p) => ctx.fillText(p.t, (W - l.w) / 2 + p.x, 246 + alto * (i + 0.5))));
}

/**
 * Proyecto listo para dibujar:
 * { segs:[{ini,dur,visual:{tipo,medio?,desde?,i?},voz?,sonido?}], dur, bloques, estilo, musica, volMusica, volVideo }
 */
export function dibujar(ctx, p, t, cuadro) {
  const k = Math.max(0, p.segs.findLastIndex((s) => t >= s.ini)), s = p.segs[k], e = p.estilo;
  ctx.save(); ctx.scale(ctx.canvas.width / W, ctx.canvas.height / H);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (s) {
    const v = s.visual, local = t - s.ini;
    if (v.tipo === 'fondo') fondo(ctx, v.i, t);
    else {
      const img = v.tipo === 'imagen' ? v.medio.bmp : cuadro, { w, h } = v.medio;
      const zoom = v.tipo === 'imagen' ? 1.04 + 0.1 * (local / s.dur) : e.zoom && k % 2 ? 1.12 : 1;
      if (img) {
        if (ctx.filter !== undefined) ctx.filter = FILTROS[e.filtro] || 'none';
        if (e.encuadre === 'completo' && w / h > W / H + 0.01) {
          const m = Math.max(36 / w, 64 / h); // fondo desenfocado barato: reducir y volver a ampliar
          mctx.drawImage(img, (36 - w * m) / 2, (64 - h * m) / 2, w * m, h * m);
          ctx.imageSmoothingQuality = 'high'; ctx.drawImage(mini, -60, -100, W + 120, H + 200);
          ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H);
          const dw = W * zoom, dh = (W * h * zoom) / w; ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        } else cubrir(ctx, img, w, h, zoom, e.centro);
        if (ctx.filter !== undefined) ctx.filter = 'none';
      }
    }
  }
  if (e.titulo?.trim() && (e.tituloSiempre || t < 4)) titulo(ctx, e.titulo);
  if (e.sub !== 'ninguno') { const b = p.bloques.find((x) => t >= x.ini && t < x.fin); if (b) subtitulo(ctx, b, t, e); }
  if (e.firma?.trim()) {
    ctx.font = FUENTES.moderno.replace('{}', 36); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.85; ctx.shadowColor = '#000'; ctx.shadowBlur = 10; ctx.fillStyle = '#fff'; ctx.fillText(e.firma, W / 2, H * 0.9, W - 160);
  }
  ctx.restore();
}
/** Momento dentro del archivo para el tiempo local del segmento (los clips cortos se repiten). */
const enArchivo = (s, local) => { const v = s.visual, d = v.medio.dur - 0.04; return s.sonido ? v.desde + local : (v.desde + local) % Math.max(0.1, d); };

// ---------- Vista previa ----------
export class Vista {
  constructor(canvas, alCambiar) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.alCambiar = alCambiar; this.t = 0; this.p = null; this.activo = false; this.nodos = []; this.k = -1; }
  poner(p) { this.pausar(); this.p = p; this.t = Math.min(this.t, Math.max(0, p.dur - 0.01)); this.ir(this.t); }
  seg() { return this.p.segs.findLastIndex((s) => this.t >= s.ini); }
  pintar() { const s = this.p?.segs[this.seg()]; if (this.p) dibujar(this.ctx, this.p, this.t, s?.visual.tipo === 'video' && s.visual.medio.el.readyState >= 2 ? s.visual.medio.el : null); this.alCambiar?.(this); }
  ir(t) {
    if (!this.p) return;
    const sigue = this.activo; if (sigue) this.pausar();
    this.t = t; this.pintar();
    const s = this.p.segs[this.seg()];
    if (s?.visual.tipo === 'video') { const el = s.visual.medio.el; el.onseeked = el.onloadeddata = () => { if (!this.activo) this.pintar(); }; el.currentTime = enArchivo(s, this.t - s.ini); }
    if (sigue) this.reproducir();
  }
  async reproducir() {
    if (!this.p?.segs.length || this.activo) return;
    if (this.t >= this.p.dur - 0.05) this.t = 0;
    const a = contextoAudio(); this.activo = true; this.k = -1; await a.resume();
    if (!this.activo) return;
    if (this.p.musica) this.sonar(this.p.musica, this.p.volMusica, this.t % this.p.musica.duration, true);
    this.previo = performance.now();
    const paso = (ahora) => {
      if (!this.activo) return;
      const dt = Math.min(0.1, (ahora - this.previo) / 1000); this.previo = ahora;
      const s = this.p.segs[this.k], el = s?.visual.tipo === 'video' ? s.visual.medio.el : null;
      // El video manda el reloj cuando lleva el sonido original; así la voz y los subtítulos no se separan.
      if (el && s.sonido) { if (!el.seeking && !el.paused) this.t = Math.max(this.t, s.ini + el.currentTime - s.visual.desde); if (el.ended) this.t = s.ini + s.dur; } else this.t += dt;
      if (this.t >= this.p.dur) { this.t = this.p.dur; this.pausar(); this.pintar(); return; }
      const k = this.seg(); if (k !== this.k) this.entrar(k);
      this.pintar(); requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  entrar(k) {
    const antes = this.p.segs[this.k]?.visual.medio?.el, s = this.p.segs[k], el = s.visual.tipo === 'video' ? s.visual.medio.el : null;
    if (antes && antes !== el) antes.pause();
    this.k = k; const local = this.t - s.ini;
    if (el) {
      el.muted = !s.sonido; el.loop = !s.sonido; el.volume = Math.min(1, this.p.volVideo);
      const d = enArchivo(s, local); if (Math.abs(el.currentTime - d) > 0.06) el.currentTime = d;
      el.play().catch(() => { this.pausar(); this.alCambiar?.(this); });
    }
    if (s.voz && local < s.voz.duration) this.sonar(s.voz, 1, local);
  }
  sonar(buffer, vol, desde, bucle) {
    const a = contextoAudio(), n = a.createBufferSource(), g = a.createGain();
    n.buffer = buffer; n.loop = !!bucle; g.gain.value = vol; n.connect(g).connect(a.destination); n.start(0, desde); this.nodos.push(n);
  }
  pausar() {
    this.activo = false; this.nodos.forEach((n) => { try { n.stop(); } catch { /* ya terminó */ } }); this.nodos = [];
    this.p?.segs.forEach((s) => s.visual.tipo === 'video' && s.visual.medio.el.pause()); this.alCambiar?.(this);
  }
}

// ---------- Exportar ----------
export const puedeExportar = () => 'VideoEncoder' in window && 'AudioEncoder' in window;

/** Mezcla [t0,t1) del audio final: video original + voces + música. */
async function mezclar(p, t0, t1, hz) {
  const n = Math.round(t1 * hz) - Math.round(t0 * hz), o = new OfflineAudioContext(2, n, hz);
  const poner = (buffer, cuando, vol, desde = 0, dur) => {
    const s = o.createBufferSource(), g = o.createGain(); s.buffer = buffer; g.gain.value = vol; s.connect(g).connect(o.destination);
    if (cuando < 0) { desde -= cuando; if (dur !== undefined) dur += cuando; cuando = 0; }
    if (desde < buffer.duration && (dur === undefined || dur > 0)) s.start(cuando, desde, dur);
  };
  for (const s of p.segs) {
    if (s.ini >= t1 || s.ini + s.dur <= t0) continue;
    if (s.voz) poner(s.voz, s.ini - t0, 1, 0, s.dur);
    if (s.sonido && s.visual.medio.audio && p.volVideo > 0) {
      const a = Math.max(t0, s.ini), b = Math.min(t1, s.ini + s.dur), fa = s.visual.desde + a - s.ini, fb = s.visual.desde + b - s.ini;
      for await (const { buffer, timestamp } of new MB.AudioBufferSink(s.visual.medio.audio).buffers(fa, fb)) {
        const ini = Math.max(fa, timestamp), fin = Math.min(fb, timestamp + buffer.duration);
        if (fin > ini) poner(buffer, a - t0 + ini - fa, p.volVideo, ini - timestamp, fin - ini);
      }
    }
  }
  if (p.musica && p.volMusica > 0) {
    const d = p.musica.duration;
    for (let c = Math.floor(t0 / d) * d; c < t1; c += d) poner(p.musica, c - t0, p.volMusica);
  }
  return o.startRendering();
}

export async function exportar(p, { ancho = 1080, fps = 30, avance, señal } = {}) {
  if (!puedeExportar()) throw new Error('Este navegador no puede crear videos. Usa Chrome o Edge actualizado.');
  await cargarFuentes();
  const alto = (ancho * 16) / 9, hz = 48000, calidad = MB.QUALITY_HIGH;
  const vc = await MB.getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], { width: ancho, height: alto, quality: calidad });
  const ac = await MB.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: hz, quality: calidad });
  if (!vc) throw new Error('Tu equipo no puede codificar video a esta calidad. Prueba con 720p.');
  const mp4 = vc !== 'vp8', canvas = document.createElement('canvas'); canvas.width = ancho; canvas.height = alto;
  const ctx = canvas.getContext('2d', { alpha: false });
  const out = new MB.Output({ format: mp4 ? new MB.Mp4OutputFormat({ fastStart: 'in-memory' }) : new MB.WebMOutputFormat(), target: new MB.BufferTarget() });
  const vs = new MB.CanvasSource(canvas, { codec: vc, quality: calidad });
  out.addVideoTrack(vs, { frameRate: fps });
  const conAudio = ac && (p.musica || p.segs.some((s) => s.voz || (s.sonido && s.visual.medio.audio)));
  const as = conAudio ? new MB.AudioBufferSource({ codec: ac, quality: calidad }) : null;
  if (as) out.addAudioTrack(as);
  const total = Math.max(1, Math.round(p.dur * fps)); let sonado = 0, f = 0;
  const bloqueado = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    await out.start();
    for (let k = 0; k < p.segs.length && f < total; k++) {
      const s = p.segs[k], hasta = k === p.segs.length - 1 ? total : Math.min(total, Math.ceil((s.ini + s.dur) * fps - 1e-6)), f0 = f;
      let cuadros = null, ultimo = null;
      if (s.visual.tipo === 'video') {
        const inicio = await s.visual.medio.video.getFirstTimestamp();
        const tiempos = (function* () { for (let i = f0; i < hasta; i++) yield Math.max(inicio, enArchivo(s, Math.max(0, i / fps - s.ini))); }());
        cuadros = new MB.CanvasSink(s.visual.medio.video, { poolSize: 3 }).canvasesAtTimestamps(tiempos);
      }
      try {
        for (; f < hasta; f++) {
          if (señal?.aborted) throw new DOMException('Cancelado', 'AbortError');
          const t = f / fps;
          if (as && t >= sonado) { const fin = Math.min(p.dur, sonado + 10); if (fin > sonado) await as.add(await mezclar(p, sonado, fin, hz)); sonado = fin >= p.dur ? Infinity : fin; }
          if (cuadros) ultimo = (await cuadros.next()).value?.canvas || ultimo;
          dibujar(ctx, p, t, ultimo);
          await vs.add(t, 1 / fps);
          if (f % 5 === 0) { avance?.(f / total); if (f % 15 === 0) await new Promise((r) => setTimeout(r)); }
        }
      } finally { await cuadros?.return?.(); }
    }
    await out.finalize(); avance?.(1);
    return { blob: new Blob([out.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm', compatible: vc === 'avc' && (!conAudio || ac === 'aac') };
  } catch (e) {
    if (out.state !== 'finalized') await out.cancel().catch(() => {});
    throw e;
  } finally { bloqueado?.release(); }
}
