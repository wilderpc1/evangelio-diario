// Todo lo que se ve en el video: fondos, medios, transiciones, títulos y subtítulos.
export const FORMATOS = {
  vertical: { w: 1080, h: 1920, nombre: 'Vertical 9:16', uso: 'TikTok, Reels, Shorts, Estados', ratio: '9:16' },
  retrato: { w: 1080, h: 1350, nombre: 'Retrato 4:5', uso: 'Publicación de Instagram y Facebook', ratio: '4:5' },
  cuadrado: { w: 1080, h: 1080, nombre: 'Cuadrado 1:1', uso: 'Anuncios y catálogos', ratio: '1:1' },
  horizontal: { w: 1920, h: 1080, nombre: 'Horizontal 16:9', uso: 'YouTube, web y televisores', ratio: '16:9' },
};
export const PALETAS = [
  ['#2a1470', '#8b5cff', '#f7c548'], ['#0b3b5c', '#17a2b8', '#ffe08a'], ['#5c1130', '#e0486f', '#ffb870'], ['#123d2c', '#2fa36b', '#e9f28a'],
  ['#40210f', '#d9702e', '#ffe0a3'], ['#17181f', '#4d5268', '#f1efe8'], ['#7a1204', '#ff5436', '#ffc2a8'], ['#06215e', '#2f6bff', '#9fe3ff'], ['#3a0a4a', '#d23bd6', '#ffb3e6'], ['#0a0a0c', '#26262e', '#ff5436'],
];
export const FILTROS = { natural: 'none', vivo: 'saturate(1.45) contrast(1.06)', calido: 'sepia(.22) saturate(1.25) contrast(1.04)', frio: 'hue-rotate(-10deg) saturate(.9) brightness(1.04) contrast(1.05)', cine: 'contrast(1.16) saturate(.82) brightness(.95)', retro: 'sepia(.45) contrast(.95) brightness(1.05)', byn: 'grayscale(1) contrast(1.12)' };
export const FUENTES = { impacto: '400 {}px Anton', limpio: '700 {}px "DM Sans"', moderno: '700 {}px "Space Grotesk"' };
const FUENTE_SUB = { impacto: 'impacto', moderno: 'moderno', limpio: 'limpio', neon: 'moderno', karaoke: 'impacto', cinta: 'limpio' };
export const cargarFuentes = () => Promise.all(Object.values(FUENTES).map((f) => document.fonts.load(f.replace('{}', 40), 'Áñ')));
export const estiloBase = () => ({ formato: 'vertical', sub: 'impacto', anim: 'rebote', color: '#ffd23f', tam: 96, pos: 0.7, max: 4, filtro: 'natural', encuadre: 'llenar', centro: 0.5, zoom: true, fondo: 'luces', transicion: 'fundido', movimiento: 'dinamico',
  titulo: '', tituloEstilo: 'tarjeta', tituloSiempre: false, firma: '', progreso: false, logoPos: 'der', logoTam: 0.16 });

const DUR_TRANS = 0.45;
let W = 1080, H = 1920;
const mini = document.createElement('canvas'), mctx = mini.getContext('2d');
const suave = (q) => 1 - (1 - q) ** 3;
const rebote = (q) => 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2;
const caja = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
/** Negro o blanco, lo que mejor se lea sobre un color. */
export const contraste = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#0b0b0f' : '#ffffff'; };

function fondo(ctx, i, t, tipo) {
  const [a, b, c] = PALETAS[i % PALETAS.length], R = Math.max(W, H);
  ctx.fillStyle = a; ctx.fillRect(0, 0, W, H);
  if (tipo === 'ondas') {
    [[b, 0.55, 0.9], [c, 0.75, 0.55], [b, 0.88, 1]].forEach(([color, y, alfa], k) => {
      ctx.globalAlpha = alfa; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * y + Math.sin(x / (W / (4 + k)) + t * (0.9 + k * 0.3) + i) * H * 0.045);
      ctx.lineTo(W, H); ctx.fill();
    });
  } else if (tipo === 'bandas') {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.42);
    const paso = R / 5, d = (t * 55) % (paso * 2);
    for (let k = -6; k < 7; k++) { ctx.fillStyle = k % 2 ? b : a; ctx.globalAlpha = 0.85; ctx.fillRect(-R, k * paso + (d - paso), R * 2, paso); }
    ctx.globalAlpha = 1; ctx.fillStyle = c; ctx.fillRect(-R, R * 0.36 + Math.sin(t) * 20, R * 2, R * 0.03); ctx.restore();
  } else if (tipo === 'formas') {
    for (let k = 0; k < 7; k++) {
      const x = W * (0.5 + 0.55 * Math.sin(k * 2.4 + t * 0.22 + i)), y = H * (0.5 + 0.55 * Math.cos(k * 1.7 + t * 0.18)), r = R * (0.05 + 0.035 * (k % 4));
      ctx.fillStyle = k % 3 ? b : c; ctx.globalAlpha = 0.9; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.3 + k);
      if (k % 2) caja(ctx, -r, -r, r * 2, r * 2, r * 0.3); else { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); } ctx.fill(); ctx.restore();
    }
  } else if (tipo !== 'liso') {
    const mancha = (x, y, r, color, alfa) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, `${color}00`); ctx.globalAlpha = alfa; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
    mancha(W * (0.25 + 0.2 * Math.sin(t * 0.5 + i)), H * (0.25 + 0.1 * Math.cos(t * 0.4)), R * 0.47, b, 0.95);
    mancha(W * (0.85 + 0.15 * Math.cos(t * 0.45)), H * (0.8 + 0.08 * Math.sin(t * 0.6 + i)), R * 0.375, c, 0.5);
  }
  ctx.globalAlpha = 1;
}
function cubrir(ctx, img, w, h, zoom, fx, fy = 0.5) {
  const e = Math.max(W / w, H / h) * zoom, dw = w * e, dh = h * e;
  ctx.drawImage(img, (W - dw) * fx, (H - dh) * fy, dw, dh);
}
const MOVS = ['acercar', 'derecha', 'alejar', 'izquierda'];
function visual(ctx, p, k, t, cuadro) {
  const s = p.segs[k], v = s.visual, e = p.estilo, q = Math.min(1, (t - s.ini) / s.dur);
  if (v.tipo === 'fondo') return fondo(ctx, v.i, t, e.fondo);
  const img = v.tipo === 'imagen' ? v.medio.bmp : cuadro, { w, h } = v.medio;
  if (!img) return undefined;
  let zoom = 1, fx = e.centro;
  if (v.tipo === 'imagen' && e.movimiento !== 'quieto') {
    const m = MOVS[k % 4]; zoom = m === 'acercar' ? 1.02 + 0.14 * q : m === 'alejar' ? 1.16 - 0.14 * q : 1.14;
    if (m === 'derecha') fx = q; if (m === 'izquierda') fx = 1 - q;
  } else if (v.tipo === 'video' && e.zoom && s.corte && k % 2) zoom = 1.12;
  if (ctx.filter !== undefined) ctx.filter = FILTROS[e.filtro] || 'none';
  if (e.encuadre === 'completo' && Math.abs(w / h - W / H) > 0.02) {
    mini.width = Math.round(W / 30); mini.height = Math.round(H / 30); // desenfoque barato: reducir y volver a ampliar
    const m = Math.max(mini.width / w, mini.height / h);
    mctx.drawImage(img, (mini.width - w * m) / 2, (mini.height - h * m) / 2, w * m, h * m);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(mini, -60, -60, W + 120, H + 120);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H);
    const c = Math.min(W / w, H / h) * (v.tipo === 'imagen' ? 1 : zoom); ctx.drawImage(img, (W - w * c) / 2, (H - h * c) / 2, w * c, h * c);
  } else cubrir(ctx, img, w, h, zoom, fx);
  if (ctx.filter !== undefined) ctx.filter = 'none';
  return undefined;
}
/** Dibuja la escena entrando sobre el último cuadro de la anterior (previo). */
function transicion(ctx, tipo, q, previo, nueva) {
  const e = suave(q), pon = (x = 0, y = 0, w = W, h = H) => ctx.drawImage(previo, x, y, w, h);
  if (tipo === 'deslizar' || tipo === 'subir') {
    const dx = tipo === 'deslizar' ? W : 0, dy = tipo === 'subir' ? H : 0;
    ctx.save(); ctx.translate(dx * (1 - e), dy * (1 - e)); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); nueva(); ctx.restore(); pon(-dx * e, -dy * e); return;
  }
  nueva(); ctx.save();
  if (tipo === 'zoom') { const z = 1 + e * 0.6; ctx.globalAlpha = 1 - e; pon((W - W * z) / 2, (H - H * z) / 2, W * z, H * z); }
  else if (tipo === 'barrido') { ctx.beginPath(); ctx.moveTo((W + H * 0.3) * e, 0); ctx.lineTo(W + H, 0); ctx.lineTo(W + H, H); ctx.lineTo((W + H * 0.3) * e - H * 0.3, H); ctx.clip(); pon(); }
  else if (tipo === 'destello') { if (q < 0.35) pon(); ctx.globalAlpha = q < 0.35 ? q / 0.35 : 1 - (q - 0.35) / 0.65; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  else { ctx.globalAlpha = 1 - q; pon(); }
  ctx.restore();
}

function ajustar(ctx, piezas, fuente, tam, max, maxLineas) {
  for (; ; tam -= 6) {
    ctx.font = fuente.replace('{}', tam);
    const esp = ctx.measureText(' ').width, ls = [{ w: 0, ps: [] }];
    for (const p of piezas) {
      const w = ctx.measureText(p.t).width; let l = ls[ls.length - 1];
      if (l.ps.length && l.w + esp + w > max) { l = { w: 0, ps: [] }; ls.push(l); }
      l.ps.push({ ...p, x: l.w ? l.w + esp : 0, w }); l.w = l.w ? l.w + esp + w : w;
    }
    if (tam <= 34 || (ls.length <= maxLineas && ls.every((l) => l.w <= max))) return { ls, tam };
  }
}
function subtitulo(ctx, b, t, e) {
  const may = FUENTE_SUB[e.sub] === 'impacto', ps = b.palabras.map((p) => ({ ...p, t: may ? p.t.toUpperCase() : p.t }));
  const { ls, tam } = ajustar(ctx, ps, FUENTES[FUENTE_SUB[e.sub]] || FUENTES.impacto, e.tam, W - 170, 3);
  const alto = tam * (e.sub === 'cinta' ? 1.42 : 1.25), total = ls.length * alto, y0 = Math.max(50, Math.min(H - 60 - total, H * e.pos - total / 2));
  const q = Math.min(1, Math.max(0, (t - b.ini) / 0.2)), cy = y0 + total / 2;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  if (e.anim === 'rebote') { const z = 0.75 + 0.25 * rebote(q); ctx.translate(W / 2, cy); ctx.scale(z, z); ctx.translate(-W / 2, -cy); }
  if (e.anim === 'subir') { ctx.globalAlpha = q; ctx.translate(0, 60 * (1 - suave(q))); }
  if (e.sub === 'limpio') { const w = Math.max(...ls.map((l) => l.w)) + 72; ctx.fillStyle = 'rgba(10,10,14,.8)'; caja(ctx, (W - w) / 2, y0 - 22, w, total + 44, 28); ctx.fill(); }
  ls.forEach((l, i) => {
    const y = y0 + alto * (i + 0.5), x0 = (W - l.w) / 2;
    if (e.sub === 'cinta') { ctx.fillStyle = e.color; ctx.fillRect(x0 - 26, y - alto / 2, l.w + 52, alto + 1); }
    for (const p of l.ps) {
      const x = x0 + p.x, activa = t >= p.ini && t < p.fin, dicha = t >= p.ini;
      if (e.anim === 'palabra' && !dicha) continue;
      if (e.sub === 'moderno' && activa) { ctx.fillStyle = e.color; caja(ctx, x - 14, y - tam * 0.62, p.w + 28, tam * 1.2, 16); ctx.fill(); }
      if (e.sub === 'neon') { ctx.shadowColor = e.color; ctx.shadowBlur = activa ? 46 : 22; ctx.strokeStyle = e.color; ctx.lineWidth = 5; ctx.strokeText(p.t, x, y); }
      if (['impacto', 'karaoke'].includes(e.sub) || (e.sub === 'moderno' && !activa)) { ctx.strokeStyle = 'rgba(0,0,0,.92)'; ctx.lineWidth = tam * 0.16; ctx.strokeText(p.t, x, y); }
      ctx.fillStyle = e.sub === 'cinta' ? contraste(e.color) : e.sub === 'neon' ? '#fff' : e.sub === 'karaoke' ? (dicha ? e.color : '#fff') : activa ? (e.sub === 'moderno' ? contraste(e.color) : e.color) : '#fff';
      if (e.sub === 'cinta' && !activa) { const g = ctx.globalAlpha; ctx.globalAlpha = g * 0.72; ctx.fillText(p.t, x, y); ctx.globalAlpha = g; } else ctx.fillText(p.t, x, y);
      ctx.shadowBlur = 0;
    }
  });
  ctx.restore();
}
function titulo(ctx, e, t) {
  const grande = e.tituloEstilo === 'grande', q = suave(Math.min(1, t / 0.4));
  const { ls, tam } = ajustar(ctx, e.titulo.trim().split(/\s+/).map((x) => ({ t: grande ? x.toUpperCase() : x })), grande ? FUENTES.impacto : FUENTES.moderno, grande ? 150 : 76, W - (grande ? 140 : 240), 3);
  const alto = tam * (grande ? 1.16 : 1.2), w = Math.max(...ls.map((l) => l.w)) + 80, h = ls.length * alto + 48, y0 = H * 0.115;
  ctx.save(); ctx.globalAlpha = q; ctx.translate(0, -50 * (1 - q)); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  const base = e.tituloEstilo === 'marca' ? e.color : '#ffffff';
  if (!grande) { ctx.fillStyle = base; caja(ctx, (W - w) / 2, y0, w, h, 30); ctx.fill(); }
  ls.forEach((l, i) => l.ps.forEach((p) => {
    const x = (W - l.w) / 2 + p.x, y = y0 + 26 + alto * (i + 0.5);
    if (grande) { ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.lineWidth = tam * 0.14; ctx.strokeText(p.t, x, y); }
    ctx.fillStyle = grande ? '#fff' : contraste(base); ctx.fillText(p.t, x, y);
  }));
  ctx.restore();
}

/**
 * p: { segs:[{ini,dur,visual,voz?,sonido?,corte?}], dur, bloques, estilo, logo, ... }
 * capa: memoria de quien dibuja (vista previa o exportación); guarda el último cuadro para las transiciones.
 */
export function dibujar(ctx, p, t, cuadro, capa = {}) {
  const e = p.estilo, f = FORMATOS[e.formato] || FORMATOS.vertical, cv = ctx.canvas; W = f.w; H = f.h;
  const k = Math.max(0, p.segs.findLastIndex((s) => t >= s.ini)), s = p.segs[k];
  if (capa.k !== k) { capa.usar = capa.k === k - 1 && capa.lista === k - 1; capa.k = k; if (capa.usar) [capa.a, capa.b] = [capa.b, capa.a]; }
  ctx.save(); ctx.scale(cv.width / W, cv.height / H); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (s) {
    const q = (t - s.ini) / Math.min(DUR_TRANS, s.dur / 2), nueva = () => visual(ctx, p, k, t, cuadro);
    if (q < 1 && capa.usar && e.transicion !== 'corte' && !s.corte) transicion(ctx, e.transicion, Math.max(0, q), capa.a, nueva); else nueva();
    if (e.transicion !== 'corte' && t > s.ini + s.dur - 0.15) {
      const c = (capa.b ||= document.createElement('canvas')); if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; }
      c.getContext('2d').drawImage(cv, 0, 0); capa.lista = k;
    }
  }
  if (e.titulo?.trim() && (e.tituloSiempre || t < 4)) titulo(ctx, e, t);
  if (e.sub !== 'ninguno') { const b = p.bloques.find((x) => t >= x.ini && t < x.fin); if (b) subtitulo(ctx, b, t, e); }
  if (p.logo) {
    const w = Math.min(W, H) * e.logoTam, h = (w * p.logo.h) / p.logo.w, m = 48;
    ctx.drawImage(p.logo.bmp, e.logoPos.includes('izq') ? m : W - w - m, e.logoPos.startsWith('abajo') ? H - h - m : m, w, h);
  }
  if (e.firma?.trim()) {
    ctx.save(); ctx.font = FUENTES.moderno.replace('{}', 36); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = '#000'; ctx.shadowBlur = 12; ctx.fillStyle = '#fff';
    ctx.fillText(e.firma, W / 2, H * (W > H ? 0.94 : 0.9), W - 160); ctx.restore();
  }
  if (e.progreso && p.dur) { ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(0, H - 14, W, 14); ctx.fillStyle = e.color; ctx.fillRect(0, H - 14, W * Math.min(1, t / p.dur), 14); }
  ctx.restore();
}
