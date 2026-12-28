// Motor de video: abre archivos, dibuja cada cuadro, previsualiza y exporta. Todo ocurre en el dispositivo.
import * as MB from '../lib/mediabunny.min.mjs';

import { FORMATOS, cargarFuentes, dibujar } from './dibujo.js';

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
/** Miniatura para la línea de tiempo. */
export async function miniatura(m) {
  const c = document.createElement('canvas'), e = 96 / Math.min(m.w, m.h); c.width = Math.round(m.w * e); c.height = Math.round(m.h * e);
  const img = m.tipo === 'imagen' ? m.bmp : (await new MB.CanvasSink(m.video, { width: c.width, height: c.height, fit: 'fill' }).getCanvas(await m.video.getFirstTimestamp() + Math.min(0.5, m.dur / 2)))?.canvas;
  if (img) c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
export async function abrirImagen(blob) {
  try { const bmp = await createImageBitmap(blob); return { tipo: 'imagen', archivo: blob, bmp, w: bmp.width, h: bmp.height }; } catch { throw new Error('No se pudo abrir esa imagen. Usa JPG, PNG o WebP.'); }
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

/** Momento dentro del archivo para el tiempo local del segmento (los clips cortos se repiten). */
const enArchivo = (s, local) => { const v = s.visual, d = v.medio.dur - 0.04; return s.sonido ? v.desde + local : (v.desde + local) % Math.max(0.1, d); };

// ---------- Vista previa ----------
export class Vista {
  constructor(canvas, alCambiar) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.alCambiar = alCambiar; this.t = 0; this.p = null; this.activo = false; this.nodos = []; this.k = -1; this.capa = {}; }
  poner(p) {
    this.pausar(); this.p = p; this.capa = {}; const f = FORMATOS[p.estilo.formato]; if (this.c.width !== f.w / 2 || this.c.height !== f.h / 2) { this.c.width = f.w / 2; this.c.height = f.h / 2; }
    this.t = Math.min(this.t, Math.max(0, p.dur - 0.01)); this.ir(this.t); }
  seg() { return this.p.segs.findLastIndex((s) => this.t >= s.ini); }
  pintar() { const s = this.p?.segs[this.seg()]; if (this.p) dibujar(this.ctx, this.p, this.t, s?.visual.tipo === 'video' && s.visual.medio.el.readyState >= 2 ? s.visual.medio.el : null, this.capa); this.alCambiar?.(this); }
  ir(t) {
    if (!this.p) return;
    const sigue = this.activo; if (sigue) this.pausar();
    this.t = t; this.capa = {}; this.pintar();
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

export async function exportar(p, { lado = 1080, fps = 30, avance, señal } = {}) {
  if (!puedeExportar()) throw new Error('Este navegador no puede crear videos. Usa Chrome o Edge actualizado.');
  await cargarFuentes();
  const fmt = FORMATOS[p.estilo.formato], alto = (fmt.h * lado) / 1080, ancho = (fmt.w * lado) / 1080, capa = {}, hz = 48000, calidad = MB.QUALITY_HIGH;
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
          dibujar(ctx, p, t, ultimo, capa);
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
