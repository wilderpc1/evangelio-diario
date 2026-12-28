import { NOMBRE } from './config.js';
import * as C from './cuenta.js';
import * as T from './texto.js';
import * as IA from './ia.js';
import * as M from './motor.js';
import { FORMATOS, PALETAS, cargarFuentes, dibujar, estiloBase } from './dibujo.js';
import { PISTAS, crearMusica } from './musica.js';
import { PLANTILLAS, TIPOS } from './plantillas.js';
import * as P from './proyectos.js';

const $ = (id) => document.getElementById(id);
/** Crea elementos. El texto siempre entra como texto, nunca como HTML. */
function h(tag, props, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && !k.includes('-')) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false));
  if (tag === 'select' && props?.value !== undefined) e.value = props.value;
  return e;
}
const boton = (texto, onclick, extra = {}) => h('button', { type: 'button', class: 'boton', ...extra, onclick }, texto);
const suave = (texto, onclick, extra = {}) => boton(texto, onclick, { class: 'suave', ...extra });
const nota = (t, clase = '') => h('p', { class: `nota ${clase}` }, t);

let relojAviso;
function aviso(t, error) { const a = $('aviso'); a.textContent = t; a.className = error ? 'error' : ''; clearTimeout(relojAviso); relojAviso = setTimeout(() => { a.textContent = ''; }, error ? 8000 : 3500); }
function fallo(e) {
  if (e.name === 'AbortError') return;
  console.error(e); aviso(e.message || 'Algo salió mal.', true);
  if (e.faltaClave) abrirAjustes(e.message);
  if (e.faltaCuenta) abrirCuenta('entrar', e.message);
  if (e.sinSaldo) abrirCuenta('planes', 'Este video dura más que los minutos que te quedan.');
}
/** Ejecuta una tarea larga mostrando avance en el propio botón. */
async function tarea(b, texto, fn) {
  if (b.disabled) return;
  const antes = b.textContent, de = E; b.disabled = true; b.textContent = `${texto}…`;
  const abortar = new AbortController(); de.tareas.add(abortar);
  try { await fn((x) => { b.textContent = `${texto} ${Math.round(x * 100)} %`; }, abortar.signal, () => de === E); } catch (e) { if (de === E) fallo(e); } finally { de.tareas.delete(abortar); b.disabled = false; b.textContent = antes; }
}

// ---------- Estado ----------
const MODOS = { idea: ['Video nuevo', 'Guion'], montaje: ['Montaje', 'Tomas'], editar: ['Grabación mejorada', 'Cortes'], subtitulos: ['Video con subtítulos', 'Video'], cortar: ['Clips', 'Clips'] };
const porEscenas = () => E.modo === 'idea' || E.modo === 'montaje';
const nuevo = (modo) => ({ id: `p${Date.now().toString(36)}${Math.floor(performance.now() * 1000 % 1e6).toString(36)}`, modo, nombre: MODOS[modo][0], tab: 0, tareas: new Set(), abiertos: new Set(), video: null, audio: null, frases: [], escenas: [], clips: [], clip: 0, silencios: modo === 'editar', corte: 0.35, fuera: new Set(), recorte: null, maximo: 0,
  estilo: { ...estiloBase(), ...(modo === 'cortar' || modo === 'editar' || modo === 'subtitulos' ? { transicion: 'corte' } : {}) }, logo: null, musica: null, pista: '', musicaArchivo: null, nombreMusica: '', volMusica: 0.18, volVideo: 1,
  idea: '', tipo: TIPOS[0], tono: 'cercano y directo', segundos: 45, guion: '', descripcion: '', motorVoz: 'gemini', voz: 'Kore', lado: 1080, resultados: [], atras: [], adelante: [] });
let E = nuevo('idea');

/** Partes del video original que quedan, dentro de [a,b]. */
function tramos(a, b, todos) {
  if (!E.silencios || !E.audio || !E.video.audio) return [{ ini: a, fin: b, id: '0' }];
  const v = T.detectarVoz(E.audio.rms, E.audio.paso, { corte: E.corte }).map((s) => ({ ini: Math.max(a, s.ini), fin: Math.min(b, s.fin), id: s.ini.toFixed(2) })).filter((s) => s.fin - s.ini > 0.1);
  if (!v.length) return [{ ini: a, fin: b, id: '0' }];
  return todos ? v : v.filter((s) => !E.fuera.has(s.id));
}
function duracionEscena(s) {
  const voz = s.voz ? s.voz.duration + 0.25 : 0;
  if (s.medio?.tipo === 'video' && (s.sonido || E.modo === 'montaje')) return Math.max(s.hasta - s.desde, voz);
  return voz || s.dur || Math.max(E.modo === 'montaje' ? 3 : 0, T.duracionLectura(s.texto));
}
function construir(clip = E.clips[E.clip]) {
  const segs = []; let t = 0, palabras = [], est = { ...E.estilo };
  if (porEscenas()) {
    const frases = [];
    for (const s of E.escenas) {
      const dur = duracionEscena(s), v = s.medio?.tipo === 'video';
      segs.push({ ini: t, dur, voz: s.voz, sonido: v && s.sonido && dur <= s.hasta - s.desde + 0.01, visual: s.medio ? { tipo: s.medio.tipo, medio: s.medio, desde: v ? s.desde : 0 } : { tipo: 'fondo', i: s.i } });
      if (s.texto.trim()) frases.push({ ini: t + 0.05, fin: t + (s.voz ? s.voz.duration : Math.min(dur - 0.2, Math.max(dur * 0.7, T.duracionLectura(s.texto)))), texto: s.texto });
      t += dur;
    }
    palabras = T.palabrasDe(frases);
  } else if (E.video) {
    const [a, b] = E.modo === 'cortar' && clip ? [clip.ini, clip.fin] : E.recorte, ts = T.limitarTramos(tramos(a, b), E.modo === 'cortar' ? 0 : E.maximo);
    for (const s of ts) { segs.push({ ini: t, dur: s.fin - s.ini, sonido: true, corte: true, visual: { tipo: 'video', medio: E.video, desde: s.ini } }); t += s.fin - s.ini; }
    palabras = T.mapearPalabras(T.palabrasDe(E.frases), ts);
    if (E.modo === 'cortar') est.titulo = clip?.titulo || '';
  }
  return { segs, dur: t, palabras, bloques: T.agrupar(palabras, est.max), estilo: est, logo: E.logo, musica: E.musica, volMusica: E.volMusica, volVideo: E.volVideo };
}

// ---------- Vista previa ----------
let tiraEn = -1;
const vista = new M.Vista($('vista'), (v) => {
  $('play').textContent = v.activo ? '❚❚' : '▶'; $('play').setAttribute('aria-label', v.activo ? 'Pausar' : 'Reproducir');
  $('tiempo').max = v.p?.dur || 1; $('tiempo').value = v.t; $('reloj').textContent = `${T.aReloj(v.t)} / ${T.aReloj(v.p?.dur || 0)}`;
  const k = v.p?.segs.findLastIndex((s) => v.t >= s.ini); if (k !== tiraEn) { tiraEn = k; [...$('linea').children].forEach((b, i) => b.classList.toggle('aqui', i === k)); }
});
let relojRef;
function refrescar(ya) { clearTimeout(relojRef); const f = () => { vista.poner(construir()); pintarTira(); anotar(); }; ya ? f() : (relojRef = setTimeout(f, 180)); }
function pintarTira() {
  const segs = vista.p.segs; tiraEn = -1;
  $('linea').replaceChildren(...segs.map((s, i) => {
    const v = s.visual, b = h('button', { type: 'button', 'aria-label': `Parte ${i + 1}, ${s.dur.toFixed(1)} segundos`, onclick: () => { vista.ir(s.ini + 0.01); if (porEscenas() && E.tab === 0) $('panel').querySelectorAll('.escena')[i]?.scrollIntoView({ block: 'start' }); } });
    b.style.flexGrow = s.dur; if (v.tipo === 'fondo') b.style.background = `linear-gradient(120deg, ${PALETAS[v.i].join(',')})`; else if (v.medio.mini) b.style.backgroundImage = `url(${v.medio.mini})`;
    return b;
  }));
  vista.alCambiar(vista);
}

// ---------- Deshacer y guardar ----------
const ids = new WeakMap(); let cuenta = 0;
const idDe = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, ++cuenta); return ids.get(o); };
const CAMPOS = ['estilo', 'silencios', 'corte', 'recorte', 'maximo', 'clip', 'volMusica', 'volVideo', 'nombreMusica', 'pista', 'motorVoz', 'voz', 'idea', 'tipo', 'tono', 'segundos', 'guion', 'descripcion', 'lado', 'nombre', 'opClips', 'clipsTocados'];
const plano = () => JSON.parse(JSON.stringify({ ...Object.fromEntries(CAMPOS.map((k) => [k, E[k]])), frases: E.frases, clips: E.clips, fuera: [...E.fuera],
  escenas: E.escenas.map((s) => ({ ...s, medio: idDe(s.medio), voz: idDe(s.voz), vozBlob: undefined })) }));
const foto = () => { const p = plano(); return { firma: JSON.stringify([{ ...p, idea: 0, guion: 0, descripcion: 0, nombre: 0 }, idDe(E.musica), idDe(E.logo)]), p, escenas: E.escenas.map((s) => ({ ...s })), musica: E.musica, musicaArchivo: E.musicaArchivo, logo: E.logo }; };
let relojFoto, relojGuardar, pendiente = false;
const botonesHistoria = () => { $('deshacer').disabled = E.atras.length < 2; $('rehacer').disabled = !E.adelante.length; };
/** Registra el estado cuando el usuario deja de cambiarlo, para poder deshacer, y programa el guardado. */
function anotar() {
  clearTimeout(relojFoto); relojFoto = setTimeout(registrar, 450);
}
function registrar() { clearTimeout(relojFoto); relojFoto = null; const f = foto(); if (E.atras.at(-1)?.firma !== f.firma) { E.atras.push(f); if (E.atras.length > 60) E.atras.shift(); E.adelante = []; } botonesHistoria(); programarGuardado(); }
function volver(f) {
  const { frases, clips, fuera, escenas, nombre, idea, guion, descripcion, ...r } = structuredClone(f.p);
  Object.assign(E, r, { frases, clips, fuera: new Set(fuera), escenas: f.escenas.map((s) => ({ ...s })), musica: f.musica, musicaArchivo: f.musicaArchivo, logo: f.logo });
  pintar(); refrescar(true);
}
function mover(d) {
  if (exportando) return;
  if (relojFoto) registrar();
  if (d < 0) { if (E.atras.length < 2) return; E.adelante.push(E.atras.pop()); } else { if (!E.adelante.length) return; E.atras.push(E.adelante.pop()); }
  volver(E.atras.at(-1)); botonesHistoria();
}
$('deshacer').onclick = () => mover(-1); $('rehacer').onclick = () => mover(1);
addEventListener('keydown', (e) => {
  if ($('estudio').hidden || $('ajustes').open || e.target.closest?.('input:not([type=range],[type=checkbox]),textarea,select')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); mover(k === 'y' || e.shiftKey ? 1 : -1); }
  else if (k === ' ' && !e.target.closest('button,summary,a')) { e.preventDefault(); $('play').click(); }
});
const conContenido = () => E.video || E.escenas.length || E.idea.trim() || E.guion.trim();
function programarGuardado() { if (!conContenido()) return; pendiente = true; $('guardado').textContent = 'Guardando…'; clearTimeout(relojGuardar); relojGuardar = setTimeout(guardarYa, 900); }
let cola = Promise.resolve();
function guardarYa() { clearTimeout(relojGuardar); if (!conContenido()) { pendiente = false; return cola; } const de = E; cola = cola.then(() => escribir(de)); return cola; }
async function escribir(de) {
  if (de.borrado) return;
  de.escritos ||= new Set(); const usados = [], archivos = {};
  const poner = (o, blob) => { if (!o || !blob) return ''; const n = de.nombres?.get(o) || `${de.sesion ||= Date.now().toString(36)}-${idDe(o)}`; (de.nombres ||= new Map()).set(o, n); usados.push(n); if (!de.escritos.has(n)) archivos[n] = blob; return n; };
  try {
    const antes = E; E = de; let p, mini = de.miniatura || '';
    try { p = plano(); if (vista.p && de === antes) { const v = $('vista'), c = document.createElement('canvas'), x = 210 / v.height; c.height = 210; c.width = Math.round(v.width * x); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); mini = de.miniatura = c.toDataURL('image/jpeg', 0.7); } } finally { E = antes; }
    p.escenas.forEach((s, i) => { const o = de.escenas[i]; s.medio = o.medio ? { n: poner(o.medio, o.medio.archivo), tipo: o.medio.tipo } : null; s.voz = poner(o.voz, o.vozBlob); });
    p.video = poner(de.video, de.video?.archivo); p.logo = poner(de.logo, de.logo?.archivo); p.musicaArchivo = de.pista ? '' : poner(de.musica, de.musicaArchivo);
    for (const [n, b] of Object.entries(archivos)) { await P.guardarArchivo(de.id, n, b); de.escritos.add(n); }
    await P.guardar({ id: de.id, modo: de.modo, nombre: de.nombre, fecha: Date.now(), mini, datos: p }); de.usados = usados;
    if (de === E) { pendiente = false; $('guardado').textContent = 'Guardado'; if (!$('estudio').hidden && location.hash !== `#proyecto-${de.id}`) { history.replaceState(null, '', `#proyecto-${de.id}`); actual = de.id; } }
  } catch (e) {
    console.error(e); if (de === E) { $('guardado').textContent = 'Sin guardar'; if (!de.avisado) { de.avisado = true; aviso('No hay espacio para guardar este proyecto en el navegador. Puedes seguir editando, pero descarga tu video antes de salir.', true); } }
  }
}
async function abrirProyecto(id) {
  await cola; const r = await P.leer(id).catch(() => null);
  if (!r) { aviso('Ese proyecto ya no está en este navegador.', true); location.hash = 'inicio'; return; }
  preparar(r.modo); const de = E; de.id = id; de.nombre = r.nombre; de.miniatura = r.mini; de.nombres = new Map(); de.escritos = new Set();
  $('nombre-proyecto').value = r.nombre; $('guardado').textContent = 'Abriendo…'; $('panel').replaceChildren(nota('Abriendo tu proyecto…')); $('pestanas').replaceChildren(); document.querySelector('.visor').hidden = true;
  const traer = async (n, fn) => { if (!n) return null; const b = await P.leerArchivo(id, n); if (!b) throw new Error('Falta un archivo del proyecto.'); const o = await fn(b); de.nombres.set(o, n); de.escritos.add(n); return [o, b]; };
  let faltan = 0; const cache = {}; const intentar = async (n, fn) => { try { return await (cache[n] ||= traer(n, fn)); } catch (e) { console.error(e); faltan++; return null; } };
  const { escenas, video, logo, musicaArchivo, fuera, ...d } = r.datos; Object.assign(de, d, { estilo: { ...estiloBase(), ...d.estilo }, fuera: new Set(fuera), id, nombre: r.nombre });
  for (const s of escenas) {
    const m = s.medio && await intentar(s.medio.n, s.medio.tipo === 'video' ? abrirMedio : abrirFoto), v = await intentar(s.voz, M.abrirAudio);
    de.escenas.push({ ...s, medio: m?.[0] || null, voz: v?.[0] || null, vozBlob: v?.[1] || null });
  }
  de.logo = (await intentar(logo, M.abrirImagen))?.[0] || null;
  if (de.pista) de.musica = await crearMusica(de.pista); else { const m = await intentar(musicaArchivo, M.abrirAudio); de.musica = m?.[0] || null; de.musicaArchivo = m?.[1] || null; }
  const vid = await intentar(video, abrirMedio);
  if (de !== E) { de.abiertos.forEach(M.cerrarVideo); return; }
  if (vid) de.video = vid[0];
  if (faltan) aviso('No se pudieron recuperar algunos archivos de este proyecto.', true);
  pintar(); refrescar(true); if (de.video) analizar();
}
/** Abre y registra el video en el proyecto actual; se cierra al salir (así deshacer puede recuperarlo). */
async function abrirMedio(f) { const de = E, m = await M.abrirVideo(f); de.abiertos.add(m); m.mini = await M.miniatura(m).catch(() => ''); return m; }
async function abrirFoto(f) { const m = await M.abrirImagen(f); m.mini = await M.miniatura(m).catch(() => ''); return m; }
$('play').onclick = () => (vista.activo ? vista.pausar() : vista.reproducir());
$('tiempo').oninput = (e) => vista.ir(+e.target.value);
/** Lleva la vista previa a un momento del video original. */
const irAOrigen = (t) => { let x = 0; for (const s of vista.p.segs) { if (t < s.visual.desde + s.dur) { vista.ir(x + Math.max(0, t - s.visual.desde) + 0.01); return; } x += s.dur; } };

// ---------- Piezas de interfaz ----------
const campo = (texto, control) => h('label', null, texto, control);
const casilla = (texto, valor, alCambiar) => h('label', { class: 'lado' }, h('input', { type: 'checkbox', checked: valor, onchange: (e) => alCambiar(e.target.checked) }), texto);
const deslizar = (texto, min, max, step, valor, alCambiar) => campo(texto, h('input', { type: 'range', min, max, step, value: valor, oninput: (e) => alCambiar(+e.target.value) }));
const elegir = (texto, opciones, valor, alCambiar) => campo(texto, h('select', { value: valor, onchange: (e) => alCambiar(e.target.value) }, opciones.map(([v, t]) => h('option', { value: v }, t))));
const chips = (nombre, opciones, valor, alCambiar) => {
  const c = h('div', { class: 'chips', role: 'group', 'aria-label': nombre }, opciones.map(([v, t, color]) => h('button', { type: 'button', class: color ? 'color' : '', style: color ? `background:${color}` : undefined, 'aria-label': color ? t : null, title: color ? t : '', 'aria-pressed': String(v === valor), onclick: (e) => {
    c.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); alCambiar(v);
  } }, color ? '' : t)));
  return h('div', null, h('p', { style: 'margin:0 0 6px;font-weight:600;font-size:15px' }, nombre), c);
};
const archivo = (texto, accept, alElegir, clase = 'suave') => {
  const i = h('input', { type: 'file', accept, onchange: () => { const f = i.files[0]; i.value = ''; if (f) alElegir(f, l); } });
  const l = h('label', { class: `boton archivo ${clase}` }, h('span', null, texto), i);
  return l;
};
const est = (k, ya) => (v) => { E.estilo[k] = v; refrescar(ya); };

function pintar() {
  const nombres = [MODOS[E.modo][1], 'Subtítulos', 'Estilo', 'Audio', 'Exportar'];
  if (document.activeElement !== $('nombre-proyecto')) $('nombre-proyecto').value = E.nombre;
  const listo = porEscenas() ? E.escenas.length : E.video;
  document.querySelector('.visor').hidden = !listo;
  $('pestanas').replaceChildren(...nombres.map((n, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === E.tab), disabled: i > 0 && !listo, onclick: () => { E.tab = i; pintar(); $('pestanas').children[i].focus(); } }, n)));
  $('panel').replaceChildren(...[E.modo === 'idea' ? panelGuion : E.modo === 'montaje' ? panelMontaje : E.video ? { editar: panelCortes, subtitulos: panelVideo, cortar: panelClips }[E.modo] : panelSubir, panelSubtitulos, panelEstilo, panelAudio, panelExportar][E.tab]().flat().filter(Boolean));
}

// ---------- Paso 1: contenido ----------
function panelSubir() {
  const recibir = async (f) => {
    const de = E; zona.style.pointerEvents = 'none'; txt.textContent = 'Abriendo el video…';
    try {
      const v = await abrirMedio(f);
      if (de !== E) { M.cerrarVideo(v); return; }
      if (E.nombre === MODOS[E.modo][0]) E.nombre = f.name.replace(/\.\w+$/, '').slice(0, 60);
      E.video = v; E.recorte = [0, v.dur]; if (E.modo !== 'cortar' && v.w > v.h && E.modo === 'subtitulos') E.estilo.formato = 'horizontal';
      if (E.modo === 'cortar') E.clips = T.partesIguales(v.dur, 45).map((c, i) => ({ ...c, titulo: '', motivo: `Parte ${i + 1}`, sel: true }));
      if (v.avisoAudio) aviso('El video se abrió, pero este navegador no puede leer su audio.', true);
      pintar(); refrescar(true); analizar();
    } catch (e) { if (de === E) { fallo(e); pintar(); } }
  };
  const txt = h('span', null, 'Elige un video de tu dispositivo');
  const zona = h('label', { class: 'soltar', ondragover: (e) => { e.preventDefault(); zona.classList.add('sobre'); }, ondragleave: () => zona.classList.remove('sobre'), ondrop: (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) recibir(e.dataTransfer.files[0]); } },
    txt, nota('MP4, MOV, WebM o MKV. El video se edita en tu equipo.'), h('input', { type: 'file', accept: 'video/*,.mkv,.mov', onchange: (e) => e.target.files[0] && recibir(e.target.files[0]) }));
  return [zona];
}
/** El análisis del sonido corre una sola vez por video; quien lo necesite espera la misma promesa. */
function analizar() {
  const de = E;
  de.analisis ||= M.analizarAudio(de.video, (x) => { de.pct = x; const n = $('analizando'); if (n && de === E) n.textContent = `Analizando el sonido ${Math.round(x * 100)} %`; }).then((a) => {
    de.audio = a;
    if (de !== E) return a;
    if (E.modo === 'cortar' && !E.clipsTocados) E.clips = T.partesIguales(E.video.dur, 45, a.rms, a.paso).map((c, i) => ({ ...c, titulo: '', motivo: `Parte ${i + 1}`, sel: true }));
    if (E.tab === 0) pintar(); refrescar(true); return a;
  });
  de.analisis.catch((e) => { de.analisis = null; if (de === E) fallo(e); });
  return de.analisis;
}
/** Lista de tiempos frecuentes más un campo libre. */
function selectorTiempo(texto, valor, alCambiar, { libre = '', tope = 600 } = {}) {
  const fijos = [15, 20, 30, 45, 60, 90, 120, 180], ops = [...(libre ? [[0, libre]] : []), ...fijos.map((n) => [n, n < 60 ? `${n} segundos` : n % 60 ? `${Math.floor(n / 60)} min ${n % 60} s` : `${n / 60} ${n === 60 ? 'minuto' : 'minutos'}`]), ['otro', 'Otro tiempo…']];
  const propio = valor > 0 && !fijos.includes(valor), caja = h('div', { class: 'dos' });
  const campoLibre = h('input', { inputMode: 'numeric', value: valor ? T.aReloj(valor).replace('.0', '') : '', placeholder: 'Por ejemplo 1:15', onchange: (e) => { const v = Math.round(T.aSegundos(e.target.value)); if (!(v >= 5 && v <= tope)) { aviso(`Escribe un tiempo entre 5 segundos y ${tope / 60} minutos, por ejemplo 0:40.`, true); return; } alCambiar(v); } });
  const l = campo('Minutos:segundos', campoLibre); l.hidden = !propio;
  caja.append(elegir(texto, ops, propio ? 'otro' : valor, (v) => { l.hidden = v !== 'otro'; if (v === 'otro') campoLibre.focus(); else alCambiar(+v); }), l); return caja;
}
/** Estira o acorta las escenas para llegar al tiempo pedido, sin tocar la voz. */
function ajustarEscenas(total) {
  const r = T.repartirDuracion(E.escenas.map((s) => {
    const dur = duracionEscena(s), v = s.medio?.tipo === 'video' && (s.sonido || E.modo === 'montaje'), voz = s.voz ? s.voz.duration + 0.25 : 0;
    return v ? { dur, min: Math.min(dur, Math.max(1, voz)), max: Math.max(dur, s.medio.dur - s.desde) } : voz ? { dur, min: dur, max: dur } : { dur, min: 1, max: 60 };
  }), total);
  E.escenas.forEach((s, i) => { if (s.medio?.tipo === 'video' && (s.sonido || E.modo === 'montaje')) s.hasta = Math.min(s.medio.dur, s.desde + r[i]); else if (!s.voz) s.dur = r[i]; });
  const fin = E.escenas.reduce((a, s) => a + duracionEscena(s), 0); pintar(); refrescar(true);
  if (Math.abs(fin - total) > 0.6) aviso(`Lo más cerca que se puede es ${T.aReloj(fin)}: ${fin > total ? 'la voz y las tomas no se pueden acortar más' : 'no hay más material para alargar'}.`); else aviso(`Listo: tu video dura ${T.aReloj(fin)}.`);
}
const tiempoTotal = () => selectorTiempo('Duración total del video', Math.round(E.escenas.reduce((a, s) => a + duracionEscena(s), 0)), ajustarEscenas);
const tiempoMaximo = () => selectorTiempo('Duración máxima', E.maximo, (v) => { E.maximo = v; pintar(); refrescar(true); }, { libre: 'Completa', tope: 7200 });
const infoVideo = () => h('div', { class: 'fila' }, nota(`${E.video.nombre} · ${T.aReloj(E.video.dur)} · ${E.video.w}×${E.video.h}`), suave('Usar otro video', () => iniciar(E.modo)));
const esperando = () => E.video.audio && !E.audio && h('p', { class: 'nota ojo', id: 'analizando' }, 'Analizando el sonido…');

function camposTiempo(ini, fin, alCambiar) {
  const mk = (texto, valor, k) => { const i = h('input', { value: T.aReloj(valor), inputMode: 'text', onchange: () => { const v = T.aSegundos(i.value); if (!alCambiar(k, v)) aviso('Ese tiempo no es válido. Usa minutos:segundos, por ejemplo 1:05.', true); } }); return campo(texto, i); };
  return h('div', { class: 'dos' }, mk('Empieza en', ini, 0), mk('Termina en', fin, 1));
}
const recorte = () => camposTiempo(...E.recorte, (k, v) => {
  const r = [...E.recorte]; r[k] = T.limitar(v, 0, E.video.dur); const ok = r[1] - r[0] >= 0.5; if (ok) E.recorte = r; pintar(); refrescar(true); return ok;
});
function controlSilencios() {
  const total = () => { const s = construir().dur, b = E.modo === 'cortar' ? E.clips[E.clip] : { ini: E.recorte[0], fin: E.recorte[1] }; return b ? `Duración: ${T.aReloj(b.fin - b.ini)} → ${T.aReloj(s)}` : ''; };
  const n = nota(total());
  return [casilla('Quitar pausas y silencios', E.silencios, (v) => { E.silencios = v; pintar(); refrescar(true); }), E.silencios && deslizar('Qué tanto quitar', 0.15, 0.6, 0.05, E.corte, (v) => { E.corte = v; E.fuera.clear(); n.textContent = total(); clearTimeout(E.rl); E.rl = setTimeout(() => E.tab === 0 && pintar(), 500); refrescar(); }), E.silencios && n];
}
function panelCortes() {
  const lista = E.silencios && E.audio && E.video.audio ? tramos(...E.recorte, true) : [];
  return [infoVideo(), esperando(), selectorFormato(), !E.video.audio && nota('Este video no tiene sonido, así que no hay pausas que detectar.'), recorte(), tiempoMaximo(), ...controlSilencios(),
    casilla('Acercamiento suave en cortes alternos', E.estilo.zoom, est('zoom')),
    lista.length > 1 && h('h2', null, `${lista.length} partes con voz`), lista.length > 1 && nota('Toca una parte para quitarla o devolverla.'),
    lista.length > 1 && h('div', { class: 'chips cortes' }, lista.map((s) => h('button', { type: 'button', 'aria-pressed': String(!E.fuera.has(s.id)), onclick: (e) => {
      if (!E.fuera.has(s.id)) { if (tramos(...E.recorte).length < 2) { aviso('Tiene que quedar al menos una parte.', true); return; } E.fuera.add(s.id); } else E.fuera.delete(s.id);
      e.currentTarget.setAttribute('aria-pressed', String(!E.fuera.has(s.id))); refrescar(true); if (!E.fuera.has(s.id)) irAOrigen(s.ini);
    } }, `${T.aReloj(s.ini)} – ${T.aReloj(s.fin)}`))),
    boton('Seguir con los subtítulos', () => { E.tab = 1; pintar(); })];
}
const panelVideo = () => [infoVideo(), esperando(), selectorFormato(), recorte(), tiempoMaximo(), boton('Agregar subtítulos', () => { E.tab = 1; pintar(); })];

async function asegurarTranscripcion(avance, señal) {
  if (!E.video.audio) throw new Error('Este video no tiene sonido para transcribir.');
  if (!IA.clave.leer('gemini')) { const e = new Error('Para transcribir necesitas una clave de Gemini.'); e.faltaClave = true; throw e; }
  const de = E, a = await analizar(), f = await IA.transcribir(a, avance, señal);
  if (!f.length) throw new Error('No se detectaron palabras en el audio.');
  de.frases = f; return f;
}
function panelClips() {
  const op = E.opClips ||= { cantidad: 5, segundos: 45 };
  const partir = () => { E.clipsTocados = true; E.clips = T.partesIguales(E.video.dur, op.segundos, E.audio?.rms, E.audio?.paso).map((c, i) => ({ ...c, titulo: '', motivo: `Parte ${i + 1}`, sel: true })); E.clip = 0; pintar(); refrescar(true); };
  return [infoVideo(), esperando(), selectorFormato(),
    h('div', { class: 'dos' }, selectorTiempo('Duración de cada clip', op.segundos, (v) => { op.segundos = v; }),
      elegir('Clips que busca la IA', [3, 5, 8, 12].map((n) => [n, `Hasta ${n}`]), op.cantidad, (v) => { op.cantidad = +v; })),
    h('div', { class: 'fila' }, boton('Buscar los mejores momentos', (e) => tarea(e.currentTarget, 'Transcribiendo', async (av, se, vigente) => {
      const f = E.frases.length ? E.frases : await asegurarTranscripcion(av, se), c = await IA.buscarMomentos(f, E.video.dur, op);
      if (!vigente()) return;
      if (!c.length) throw new Error('No se encontraron momentos claros. Prueba con otra duración o divide en partes.');
      E.clipsTocados = true; E.clips = c.map((x) => ({ ...x, sel: true })); E.clip = 0; pintar(); refrescar(true);
    })), suave('Dividir en partes', partir)),
    ...controlSilencios(), h('h2', null, `${E.clips.length} ${E.clips.length === 1 ? 'clip' : 'clips'}`),
    ...E.clips.map((c, i) => h('div', { class: `item ${i === E.clip ? 'activo' : ''}` },
      h('div', { class: 'fila', style: 'justify-content:space-between' }, casilla(`${T.aReloj(c.ini)} – ${T.aReloj(c.fin)}`, c.sel, (v) => { c.sel = v; }), suave(i === E.clip ? 'En pantalla' : 'Ver', () => { E.clip = i; vista.t = 0; pintar(); refrescar(true); })),
      c.motivo && nota(c.motivo), campo('Título en pantalla (opcional)', h('input', { value: c.titulo, maxLength: 80, oninput: (e) => { c.titulo = e.target.value; refrescar(); } })),
      i === E.clip && camposTiempo(c.ini, c.fin, (k, v) => { const r = [c.ini, c.fin]; r[k] = T.limitar(v, 0, E.video.dur); const ok = r[1] - r[0] >= 1; if (ok) { [c.ini, c.fin] = r; E.clipsTocados = true; } pintar(); refrescar(true); return ok; }))),
    boton('Seguir con los subtítulos', () => { E.tab = 1; pintar(); })];
}

const escena = (texto, i, imagen = '') => ({ texto, imagen, i: i % PALETAS.length, medio: null, voz: null, vozBlob: null, vozDe: '', dur: 0, desde: 0, hasta: 0, sonido: false });
const selectorFormato = () => chips('Formato', Object.entries(FORMATOS).map(([k, f]) => [k, f.nombre]), E.estilo.formato, est('formato', true));
function panelGuion() {
  const poner = (textos) => { E.escenas = textos.map((x, i) => escena(x.texto, i, x.imagen)); vista.t = 0; pintar(); refrescar(true); return true; };
  const conIa = [
    campo('¿De qué trata tu video?', h('textarea', { value: E.idea, placeholder: 'Por ejemplo: presentar mi cafetería y la promoción de desayunos de esta semana', oninput: (e) => { E.idea = e.target.value; programarGuardado(); } })),
    h('div', { class: 'dos' }, elegir('Tipo de video', TIPOS.map((t) => [t, t]), E.tipo, (v) => { E.tipo = v; }), elegir('Tono', [...new Set([E.tono, 'cercano y directo', 'enérgico y convincente', 'inspirador', 'educativo y claro', 'divertido', 'serio y profesional', 'reflexivo y sereno'])].map((t) => [t, t[0].toUpperCase() + t.slice(1)]), E.tono, (v) => { E.tono = v; }),
      selectorTiempo('Duración', E.segundos, (v) => { E.segundos = v; })),
    selectorFormato(),
    boton('Escribir guion con IA', (e) => tarea(e.currentTarget, 'Escribiendo', async (_, __, vigente) => {
      if (E.idea.trim().length < 5) throw new Error('Cuéntame primero de qué trata tu video.');
      const r = await IA.escribirGuion({ ...E, formato: FORMATOS[E.estilo.formato].nombre }); if (!vigente()) return;
      poner(r.escenas); E.descripcion = r.descripcion; E.estilo.titulo = r.titulo; if (E.nombre === MODOS.idea[0]) E.nombre = r.titulo; pintar(); refrescar(true);
    })),
    h('details', { open: !E.escenas.length && !IA.clave.leer('gemini') }, h('summary', null, 'Ya tengo mi guion'),
      h('div', { style: 'display:grid;gap:12px' }, h('textarea', { 'aria-label': 'Tu guion', value: E.guion, placeholder: 'Pega aquí el texto. Cada línea será una escena.', oninput: (e) => { E.guion = e.target.value; programarGuardado(); } }),
        suave('Dividir en escenas', () => { const x = T.dividirGuion(E.guion); if (x.length) poner(x.map((texto) => ({ texto }))); else aviso('Pega primero tu guion.', true); }))),
  ];
  if (!E.escenas.length) return conIa;
  return [selectorFormato(), tiempoTotal(), h('h2', null, `${E.escenas.length} ${E.escenas.length === 1 ? 'escena' : 'escenas'}`), ...E.escenas.map(tarjetaEscena),
    suave('Añadir escena', () => { E.escenas.push(escena('', E.escenas.length)); pintar(); refrescar(true); }), h('h2', null, 'Voz'), controlVoz(),
    h('details', null, h('summary', null, 'Empezar con otro guion'), h('div', { style: 'display:grid;gap:16px' }, conIa.slice(0, 2), conIa.slice(3)))];
}
function panelMontaje() {
  const recibir = async (lista) => {
    const de = E, fs = [...lista]; txt.textContent = 'Abriendo…'; let mal = 0;
    for (const [i, f] of fs.entries()) {
      txt.textContent = `Abriendo ${i + 1} de ${fs.length}…`;
      try { const m = await abrirArchivo(f); if (de !== E) return; const s = escena('', E.escenas.length); conMedio(s, m); s.sonido = m.tipo === 'video' && !!m.audio; E.escenas.push(s); } catch (e) { if (de !== E) return; mal++; if (fs.length === 1) fallo(e); }
    }
    if (mal && fs.length > 1) aviso(`${mal} ${mal === 1 ? 'archivo no se pudo abrir' : 'archivos no se pudieron abrir'}.`, true);
    pintar(); refrescar(true);
  };
  const vacio = !E.escenas.length, txt = h('span', null, vacio ? 'Elige tus fotos y videos' : 'Añadir fotos y videos'), entrada = h('input', { type: 'file', multiple: true, accept: 'image/*,video/*,.mkv,.mov', onchange: (e) => e.target.files.length && recibir(e.target.files) });
  if (vacio) { const z = h('label', { class: 'soltar', ondragover: (e) => { e.preventDefault(); z.classList.add('sobre'); }, ondragleave: () => z.classList.remove('sobre'), ondrop: (e) => { e.preventDefault(); recibir(e.dataTransfer.files); } }, txt, nota('Puedes elegir varios a la vez. Luego los ordenas, recortas y les pones texto.'), entrada); return [selectorFormato(), z]; }
  return [selectorFormato(), tiempoTotal(), h('h2', null, `${E.escenas.length} ${E.escenas.length === 1 ? 'toma' : 'tomas'}`), ...E.escenas.map(tarjetaEscena), h('div', { class: 'fila' }, h('label', { class: 'boton archivo' }, txt, entrada), suave('Añadir texto con fondo', () => { E.escenas.push(escena('Escribe aquí tu texto', E.escenas.length)); pintar(); refrescar(true); })), h('h2', null, 'Voz'), controlVoz()];
}
const abrirArchivo = (f) => (f.type.startsWith('video') || /\.(mkv|mov|mp4|webm)$/i.test(f.name || '') ? abrirMedio(f) : abrirFoto(f));
function conMedio(s, m) { s.medio = m; s.desde = 0; s.hasta = m?.dur || 0; if (m?.tipo !== 'video') s.sonido = false; }
function controlVoz() {
  const voces = E.motorVoz === 'gemini' ? IA.VOCES_GEMINI : (E.voces11 || []);
  const pendientes = () => E.escenas.filter((s) => s.texto.trim() && (!s.voz || s.vozDe !== s.texto) && s.vozDe !== 'propia');
  return h('div', { class: 'item' }, h('div', { class: 'dos' },
    elegir('Servicio', [['gemini', 'Gemini'], ['elevenlabs', 'ElevenLabs']], E.motorVoz, async (v) => {
      E.motorVoz = v; E.voz = 'Kore';
      if (v === 'elevenlabs') { const de = E; try { if (!IA.clave.leer('elevenlabs')) { const e = new Error('Para esto necesitas una clave de ElevenLabs.'); e.faltaClave = true; throw e; } de.voces11 = await IA.vocesElevenLabs(); de.voz = de.voces11[0]?.[0] || ''; } catch (e) { de.motorVoz = 'gemini'; fallo(e); } if (de !== E) return; }
      pintar();
    }), elegir('Voz', voces, E.voz, (v) => { E.voz = v; E.escenas.forEach((s) => { if (s.vozDe !== 'propia') s.vozDe = ''; }); })),
  boton('Generar voz de todas las escenas', (e) => tarea(e.currentTarget, 'Generando', async (av, _, vigente) => {
    const p = pendientes(); if (!p.length) { aviso('Todas las escenas ya tienen voz.'); return; }
    try { for (let i = 0; i < p.length; i++) { av(i / p.length); await vozIa(p[i]); if (!vigente()) return; } } finally { if (vigente()) { pintar(); refrescar(true); } }
  })), nota('También puedes grabar tu propia voz en cada escena, o dejar el video solo con texto y música.'));
}
async function vozIa(s) { const texto = s.texto; const b = await IA.crearVoz(texto, { motor: E.motorVoz, voz: E.voz }); s.voz = await M.abrirAudio(b); s.vozBlob = b; s.vozDe = texto; }

let grabando = null;
async function grabar(s, b) {
  if (grabando) { if (grabando.s === s) grabando.r.stop(); else aviso('Termina primero la otra grabación.', true); return; }
  vista.pausar();
  try {
    const f = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(f), partes = [], de = E;
    grabando = { r, s }; r.ondataavailable = (e) => partes.push(e.data);
    r.onstop = async () => {
      f.getTracks().forEach((t) => t.stop()); grabando = null;
      try { const b = new Blob(partes, { type: r.mimeType }), voz = await M.abrirAudio(b); if (de !== E) return; s.voz = voz; s.vozBlob = b; s.vozDe = 'propia'; pintar(); refrescar(true); } catch (e) { fallo(e); pintar(); }
    };
    r.start(); b.textContent = '■ Detener grabación';
  } catch { grabando = null; aviso('No se pudo usar el micrófono. Revisa el permiso del navegador.', true); }
}
function tarjetaEscena(s, i) {
  const listo = () => { pintar(); refrescar(true); }, ponerMedio = (m) => { conMedio(s, m); listo(); }, esVideo = s.medio?.tipo === 'video';
  const estado = h('span', { class: 'nota' }), verEstado = () => { const viejo = s.voz && s.vozDe !== 'propia' && s.vozDe !== s.texto; estado.className = `nota ${viejo ? 'ojo' : ''}`; estado.textContent = !s.voz ? '' : viejo ? 'El texto o la voz elegida cambió: vuelve a generarla' : `Voz lista, ${s.voz.duration.toFixed(1)} s`; };
  verEstado();
  const ordenar = (d) => { const [x] = E.escenas.splice(i, 1); E.escenas.splice(i + d, 0, x); listo(); };
  const tarjeta = h('div', { class: 'item escena', onfocusin: () => { const x = vista.p?.segs[i]; if (x && !vista.activo && (vista.t < x.ini || vista.t >= x.ini + x.dur)) vista.ir(x.ini + Math.min(0.7, x.dur / 2)); } },
    campo(E.modo === 'montaje' ? `Toma ${i + 1}: texto (opcional)` : `Escena ${i + 1}`, h('textarea', { value: s.texto, oninput: (e) => { s.texto = e.target.value; verEstado(); refrescar(); } })),
    h('div', { class: 'fila' }, archivo(s.medio ? 'Cambiar imagen o video' : 'Poner imagen o video', 'image/*,video/*,.mkv,.mov', async (f, l) => {
      const de = E; l.firstChild.textContent = 'Abriendo…';
      try { const m = await abrirArchivo(f); if (de === E) ponerMedio(m); } catch (e) { if (de === E) { fallo(e); pintar(); } }
    }), s.medio ? suave('Quitar', () => ponerMedio(null)) : suave('Cambiar color', () => { s.i = (s.i + 1) % PALETAS.length; refrescar(true); vista.ir(vista.p.segs[i].ini + Math.min(0.7, vista.p.segs[i].dur / 2)); })),
    esVideo && camposTiempo(s.desde, s.hasta, (k, v) => { const r = [s.desde, s.hasta]; r[k] = T.limitar(v, 0, s.medio.dur); const ok = r[1] - r[0] >= 0.3; if (ok) [s.desde, s.hasta] = r; listo(); return ok; }),
    esVideo && s.medio.audio && casilla('Usar el sonido del video', s.sonido, (v) => { s.sonido = v; listo(); }),
    !esVideo && !s.voz && deslizar(`Duración: ${duracionEscena(s).toFixed(1)} s`, 1, Math.max(15, Math.ceil(duracionEscena(s))), 0.5, duracionEscena(s), (v) => { s.dur = v; tarjeta.querySelector('input[type=range]').parentElement.firstChild.data = `Duración: ${v.toFixed(1)} s`; refrescar(); }),
    h('div', { class: 'fila' }, suave('Generar voz', (e) => tarea(e.currentTarget, 'Generando', async (_, __, vigente) => { if (!s.texto.trim()) throw new Error('Escribe el texto de la escena.'); await vozIa(s); if (vigente()) listo(); })), suave('Grabar mi voz', (e) => grabar(s, e.currentTarget)),
      s.voz && suave('Quitar voz', () => { s.voz = s.vozBlob = null; s.vozDe = ''; listo(); }), estado),
    h('details', null, h('summary', null, 'Crear imagen con IA'), h('div', { style: 'display:grid;gap:10px' }, h('textarea', { 'aria-label': 'Descripción de la imagen', value: s.imagen, placeholder: 'Describe la imagen', oninput: (e) => { s.imagen = e.target.value; programarGuardado(); } }),
      suave('Crear imagen', (e) => tarea(e.currentTarget, 'Creando', async (_, __, vigente) => { if (!s.imagen.trim()) throw new Error('Describe primero la imagen.'); const m = await abrirFoto(await IA.crearImagen(s.imagen, FORMATOS[E.estilo.formato].ratio)); if (vigente()) ponerMedio(m); })))),
    h('div', { class: 'fila' }, i > 0 && suave('Subir', () => ordenar(-1)), i < E.escenas.length - 1 && suave('Bajar', () => ordenar(1)), suave('Duplicar', () => { E.escenas.splice(i + 1, 0, { ...s }); listo(); }), E.escenas.length > 1 && suave('Eliminar', () => { E.escenas.splice(i, 1); listo(); })));
  return tarjeta;
}

// ---------- Subtítulos ----------
const COLORES = [['#ffd23f', 'Amarillo'], ['#ff5f42', 'Coral'], ['#5cf28a', 'Verde'], ['#4fd8ff', 'Celeste'], ['#ff7ac6', 'Rosado'], ['#ffffff', 'Blanco']];
function colorMarca(nombre) {
  const g = chips(nombre, COLORES.map(([v, t]) => [v, t, v]), E.estilo.color, est('color', true));
  g.querySelector('.chips').append(h('input', { type: 'color', value: E.estilo.color, 'aria-label': 'Otro color', title: 'Otro color', oninput: (ev) => est('color')(ev.target.value) }));
  return g;
}
function panelSubtitulos() {
  const e = E.estilo, aspecto = [
    chips('Diseño', [['impacto', 'Impacto'], ['moderno', 'Resaltado'], ['karaoke', 'Karaoke'], ['cinta', 'Cinta'], ['neon', 'Neón'], ['limpio', 'Limpio'], ['ninguno', 'Sin subtítulos']], e.sub, est('sub', true)),
    chips('Animación', [['rebote', 'Rebote'], ['subir', 'Subir'], ['palabra', 'Palabra por palabra'], ['ninguna', 'Sin animación']], e.anim, est('anim', true)),
    colorMarca('Color'),
    h('div', { class: 'dos' }, deslizar('Tamaño', 56, 150, 2, e.tam, est('tam')), deslizar('Altura en pantalla', 0.15, 0.85, 0.01, e.pos, est('pos')), elegir('Palabras a la vez', [1, 2, 3, 4, 6, 8].map((n) => [n, n]), e.max, (v) => est('max')(+v)))];
  const bajar = suave('Descargar SRT', () => { const p = construir(); if (!p.palabras.length) { aviso('Todavía no hay subtítulos.', true); return; } descargar(new Blob([T.generarSrt(T.agrupar(p.palabras, 8))], { type: 'application/x-subrip' }), 'subtitulos.srt'); });
  if (porEscenas()) return [nota(`El texto sale de cada escena. Para corregirlo, edítalo en ${MODOS[E.modo][1]}.`), ...aspecto, bajar];
  let manual = '';
  return [h('div', { class: 'fila' }, boton(E.frases.length ? 'Volver a transcribir' : 'Transcribir con IA', (ev) => tarea(ev.currentTarget, 'Transcribiendo', async (av, se, vigente) => { await asegurarTranscripcion(av, se); if (vigente()) { pintar(); refrescar(true); } })),
    archivo('Importar SRT', '.srt,text/plain', async (f) => { const x = T.leerSrt(await f.text()); if (!x.length) { aviso('Ese archivo no tiene subtítulos SRT válidos.', true); return; } E.frases = x; pintar(); refrescar(true); }), bajar),
  h('details', null, h('summary', { style: 'padding:8px 0;cursor:pointer;font-weight:600' }, 'Escribir el texto a mano'), h('div', { style: 'display:grid;gap:10px' }, h('textarea', { 'aria-label': 'Texto hablado', placeholder: 'Pega lo que se dice en el video. Se reparte sobre las partes con voz.', oninput: (ev) => { manual = ev.target.value; } }),
    suave('Repartir en el video', (ev) => tarea(ev.currentTarget, 'Repartiendo', async (_, __, vigente) => { if (!manual.trim()) throw new Error('Escribe primero el texto.'); const a = await analizar(); if (!vigente()) return; E.frases = T.repartir(manual, E.video.audio ? T.detectarVoz(a.rms, a.paso) : [{ ini: 0, fin: E.video.dur }]); pintar(); refrescar(true); })))),
  ...aspecto,
  E.frases.length > 0 && h('h2', null, 'Corrige el texto'), E.frases.length > 0 && nota('Los tiempos son aproximados: ajústalos si una frase se adelanta o se atrasa.'),
  ...E.frases.map((f) => {
    const tiempo = (k, n) => h('input', { 'aria-label': n, value: T.aReloj(f[k]), onfocus: () => irAOrigen(f.ini), onchange: (ev) => { const v = T.aSegundos(ev.target.value), x = { ...f, [k]: v }; if (x.fin > x.ini) f[k] = v; else aviso('El final debe ir después del inicio.', true); ev.target.value = T.aReloj(f[k]); refrescar(true); } });
    return h('div', { class: 'frase' }, tiempo('ini', 'Inicio'), tiempo('fin', 'Fin'), h('input', { 'aria-label': 'Texto', value: f.texto, onfocus: () => irAOrigen(f.ini), oninput: (ev) => { f.texto = ev.target.value; refrescar(); } }), h('button', { type: 'button', 'aria-label': 'Eliminar frase', onclick: () => { E.frases.splice(E.frases.indexOf(f), 1); pintar(); refrescar(true); } }, '×'));
  })];
}

// ---------- Estilo, audio y exportación ----------
function panelEstilo() {
  const e = E.estilo, medios = !porEscenas() || E.escenas.some((s) => s.medio), fotos = porEscenas() && E.escenas.some((s) => s.medio?.tipo === 'imagen'), lisos = porEscenas() && E.escenas.some((s) => !s.medio);
  return [E.modo === 'idea' && h('details', null, h('summary', null, 'Aplicar el estilo de una plantilla'), h('div', { class: 'chips' }, PLANTILLAS.map((p) => h('button', { type: 'button', onclick: async () => { const { titulo, ...x } = p.estilo; Object.assign(E.estilo, estiloParcial(x)); E.escenas.forEach((s, i) => { s.i = p.paletas[i % p.paletas.length]; }); await ponerPista(p.musica); pintar(); refrescar(true); aviso(`Estilo ${p.nombre} aplicado.`); } }, p.nombre)))),
    h('h2', null, 'Título'), E.modo !== 'cortar' && campo('Texto en pantalla', h('input', { value: e.titulo, maxLength: 80, placeholder: 'Una frase que enganche', oninput: (ev) => est('titulo')(ev.target.value) })),
    chips('Diseño del título', [['tarjeta', 'Tarjeta blanca'], ['marca', 'Tarjeta de color'], ['grande', 'Letras grandes']], e.tituloEstilo, est('tituloEstilo', true)), casilla('Mantenerlo todo el video (si no, 4 segundos)', e.tituloSiempre, est('tituloSiempre')),
    h('h2', null, 'Marca'), colorMarca('Color de marca'), campo('Tu usuario o negocio', h('input', { value: e.firma, maxLength: 40, placeholder: '@tunegocio', oninput: (ev) => est('firma')(ev.target.value) })),
    h('div', { class: 'fila' }, archivo(E.logo ? 'Cambiar logo' : 'Agregar logo', 'image/*', async (f) => { const de = E; try { const m = await M.abrirImagen(f); if (de !== E) return; E.logo = m; pintar(); refrescar(true); } catch (x) { fallo(x); } }), E.logo && suave('Quitar logo', () => { E.logo = null; pintar(); refrescar(true); })),
    E.logo && chips('Lugar del logo', [['izq', 'Arriba izquierda'], ['der', 'Arriba derecha'], ['abajo-izq', 'Abajo izquierda'], ['abajo-der', 'Abajo derecha']], e.logoPos, est('logoPos', true)), E.logo && deslizar('Tamaño del logo', 0.08, 0.4, 0.01, e.logoTam, est('logoTam')),
    casilla('Barra de avance', e.progreso, est('progreso')),
    h('h2', null, 'Imagen'),
    porEscenas() && chips('Transición entre escenas', [['fundido', 'Fundido'], ['deslizar', 'Deslizar'], ['subir', 'Subir'], ['zoom', 'Zoom'], ['barrido', 'Barrido'], ['destello', 'Destello'], ['corte', 'Corte directo']], e.transicion, (v) => { est('transicion', true)(v); const s = vista.p.segs[1]; if (s) { vista.ir(Math.max(0, s.ini - 0.6)); vista.reproducir(); clearTimeout(E.muestra); E.muestra = setTimeout(() => vista.pausar(), 1700); } }),
    lisos && chips('Fondo animado', [['luces', 'Luces'], ['ondas', 'Ondas'], ['bandas', 'Bandas'], ['formas', 'Formas'], ['liso', 'Liso']], e.fondo, est('fondo', true)),
    medios && chips('Encuadre', [['llenar', 'Llenar pantalla'], ['completo', 'Mostrar completo']], e.encuadre, est('encuadre', true)), medios && deslizar('Centro horizontal al llenar', 0, 1, 0.01, e.centro, est('centro')),
    fotos && casilla('Dar movimiento a las fotos', e.movimiento !== 'quieto', (v) => est('movimiento', true)(v ? 'dinamico' : 'quieto')),
    medios && 'filter' in CanvasRenderingContext2D.prototype && chips('Color', [['natural', 'Natural'], ['vivo', 'Vivo'], ['calido', 'Cálido'], ['frio', 'Frío'], ['cine', 'Cine'], ['retro', 'Retro'], ['byn', 'Blanco y negro']], e.filtro, est('filtro', true))];
}
const estiloParcial = (x) => { const b = estiloBase(); return { ...Object.fromEntries(['sub', 'anim', 'color', 'tam', 'pos', 'max', 'filtro', 'fondo', 'transicion', 'tituloEstilo', 'progreso'].map((k) => [k, b[k]])), ...x }; };
async function ponerPista(id) { const de = E, b = id ? await crearMusica(id) : null; if (de !== E) return; E.musica = b; E.pista = id; E.musicaArchivo = null; E.nombreMusica = ''; }
function panelAudio() {
  return [!porEscenas() && E.video.audio && deslizar('Volumen del video', 0, 1, 0.05, E.volVideo, (v) => { E.volVideo = v; refrescar(); }), porEscenas() && E.escenas.some((s) => s.sonido) && deslizar('Volumen de tus videos', 0, 1, 0.05, E.volVideo, (v) => { E.volVideo = v; refrescar(); }),
    chips('Música original', [['', 'Sin música'], ...Object.entries(PISTAS)], E.musica && !E.pista ? null : E.pista, async (v) => { const de = E; await ponerPista(v); if (de !== E) return; pintar(); refrescar(true); if (v) { vista.ir(0); vista.reproducir(); } }),
    nota('La app compone estas pistas en tu dispositivo, sin usar canciones de otros.'),
    h('div', { class: 'fila' }, archivo('Usar mi propia música', 'audio/*', async (f) => { const de = E; try { const b = await M.abrirAudio(f); if (de !== E) return; Object.assign(E, { musica: b, musicaArchivo: f, nombreMusica: f.name, pista: '' }); pintar(); refrescar(true); } catch (e) { fallo(e); } }), E.nombreMusica && nota(E.nombreMusica)),
    E.musica && deslizar('Volumen de la música', 0, 1, 0.02, E.volMusica, (v) => { E.volMusica = v; refrescar(); }), nota('Si usas una canción, comprueba que tengas permiso para publicarla.')];
}
function descargar(blob, nombre) { const u = URL.createObjectURL(blob); h('a', { href: u, download: nombre }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
const limpiarResultados = () => { E.resultados.forEach((r) => URL.revokeObjectURL(r.url)); E.resultados = []; };
let exportando = null;
function panelExportar() {
  if (!M.puedeExportar()) return [nota('Este navegador no puede crear videos. Abre la app en Chrome o Edge actualizado.', 'ojo')];
  const clips = E.modo === 'cortar' ? E.clips.filter((c) => c.sel) : [null], barra = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': 'Avance' }), texto = nota('');
  const cancelar = suave('Cancelar', () => exportando?.abort(), { hidden: true });
  const crear = boton(clips.length > 1 ? `Crear ${clips.length} clips` : 'Crear video', async () => {
    const de = E, ab = new AbortController(); exportando = ab; vista.pausar(); limpiarResultados(); lista.replaceChildren();
    crear.disabled = true; barra.hidden = cancelar.hidden = false; const t0 = performance.now(); document.querySelector('.mesa .pestanas').inert = true;
    try {
      for (let i = 0; i < clips.length; i++) {
        const p = construir(clips[i] || undefined), permiso = C.activas() ? await C.reservar(p.dur) : null; let bien = false;
        const r = await M.exportar(p, { lado: E.lado, señal: ab.signal, avance: (x) => { const g = (i + x) / clips.length; barra.value = g; const falta = g > 0.05 ? ((performance.now() - t0) / 1000 / g) * (1 - g) : 0; texto.textContent = `${clips.length > 1 ? `Clip ${i + 1} de ${clips.length} · ` : ''}${Math.round(g * 100)} %${falta > 1 ? ` · faltan unos ${falta > 90 ? `${Math.round(falta / 60)} min` : `${Math.ceil(falta)} s`}` : ''}. Deja esta pantalla abierta.`; } }).then((x) => { bien = true; return x; }).finally(() => { if (permiso) C.cerrar(permiso, bien).catch(() => {}).then(verSaldo); });
        if (de !== E) return;
        const nombre = `${(E.modo === 'cortar' && p.estilo.titulo || E.nombre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'video'}${clips.length > 1 ? `-${i + 1}` : ''}.${r.ext}`;
        E.resultados.push({ ...r, nombre, url: URL.createObjectURL(r.blob) }); lista.append(resultado(E.resultados.at(-1)));
      }
      texto.textContent = '¡Listo! Descarga tu video y publícalo.';
    } catch (e) { texto.textContent = e.name === 'AbortError' ? 'Exportación cancelada.' : ''; if (de === E) fallo(e); } finally { exportando = null; crear.disabled = false; barra.hidden = cancelar.hidden = true; document.querySelector('.mesa .pestanas').inert = false; }
  }, { disabled: !clips.length });
  const saldo = nota(''); saldo.hidden = !C.activas();
  const verSaldo = async () => {
    if (!C.activas()) return; const usa = clips.reduce((a, c) => a + Math.ceil(construir(c || undefined).dur), 0);
    if (!C.conSesion()) { saldo.textContent = 'Entra o crea tu cuenta gratis para descargar tu video.'; return; }
    try { const a = await C.acceso(); saldo.textContent = a.disponible === null ? 'Tu plan no tiene límite de minutos.' : `Usará ${T.aReloj(usa)} de los ${T.aReloj(a.disponible)} que te quedan.`; saldo.className = `nota ${a.disponible !== null && a.disponible < usa ? 'ojo' : ''}`; } catch (e) { saldo.textContent = e.message; }
  };
  verSaldo(); E.verSaldo = verSaldo;
  const lista = h('div', { style: 'display:grid;gap:16px' }, E.resultados.map(resultado));
  return [chips('Calidad', [[1080, 'Alta, 1080p'], [720, 'Rápida, 720p']], E.lado, (v) => { E.lado = v; anotar(); }), selectorFormato(), !clips.length && nota('Marca al menos un clip en la pestaña Clips.', 'ojo'),
    saldo, h('div', { class: 'fila' }, crear, cancelar), barra, texto, lista,
    E.modo === 'idea' && E.descripcion && h('div', { class: 'item' }, campo('Texto para publicar', h('textarea', { value: E.descripcion, oninput: (e) => { E.descripcion = e.target.value; programarGuardado(); } })), suave('Copiar', () => navigator.clipboard.writeText(E.descripcion).then(() => aviso('Texto copiado.'), () => aviso('No se pudo copiar. Selecciónalo a mano.', true))))];
}
function resultado(r) {
  const f = new File([r.blob], r.nombre, { type: r.blob.type });
  return h('div', { class: 'item resultado' }, h('video', { src: r.url, controls: true, playsInline: true }), nota(`${r.nombre} · ${(r.blob.size / 1048576).toFixed(1)} MB`),
    !r.compatible && nota('Tu equipo no pudo usar el formato estándar (H.264 y AAC). El video se ve en el navegador, pero alguna red social podría rechazarlo: créalo desde Chrome o Edge en Android o Windows.', 'ojo'),
    h('div', { class: 'fila' }, boton('Descargar', () => descargar(r.blob, r.nombre)), navigator.canShare?.({ files: [f] }) && suave('Compartir', () => navigator.share({ files: [f] }).catch(() => {}))));
}

// ---------- Ajustes ----------
function abrirAjustes(motivo = '') { for (const n of ['gemini', 'elevenlabs']) $(`clave-${n}`).value = IA.clave.leer(n); $('estado-claves').textContent = motivo; if (!$('ajustes').open) $('ajustes').showModal(); }
$('abrir-ajustes').onclick = () => abrirAjustes();
$('guardar-claves').onclick = async () => {
  const b = $('guardar-claves'), s = $('estado-claves'), g = $('clave-gemini').value.trim(), e = $('clave-elevenlabs').value.trim(), msj = [];
  IA.clave.guardar('gemini', g); IA.clave.guardar('elevenlabs', e); b.disabled = true; s.textContent = 'Probando…';
  if (g) msj.push(await IA.probarGemini().then((n) => (n ? 'Gemini funciona.' : 'Gemini respondió, pero sin modelos disponibles.'), (x) => x.message));
  if (e) msj.push(await IA.vocesElevenLabs().then((v) => `ElevenLabs funciona (${v.length} voces).`, (x) => x.message));
  s.textContent = msj.join(' ') || 'Claves borradas de este navegador.'; b.disabled = false;
};

// ---------- Cuenta y suscripción ----------
const soles = (n) => `S/ ${Number(n).toFixed(2).replace('.00', '')}`;
const minutosPlan = (p) => (p.minutos ? `${p.minutos} minutos de video cada ${p.dias} días` : 'Videos sin límite de minutos');
const botonCuenta = () => { $('abrir-cuenta').hidden = !C.activas(); $('abrir-cuenta').textContent = C.conSesion() ? 'Mi cuenta' : 'Entrar'; };
async function abrirCuenta(vista = C.conSesion() ? 'saldo' : 'entrar', motivo = '') {
  const c = $('cuenta-vista'), poner = (...x) => c.replaceChildren(...x.filter(Boolean)), ir = (v, m) => () => abrirCuenta(v, m), msj = h('p', { class: 'nota ojo', role: 'status' }, motivo); if (!$('cuenta').open) $('cuenta').showModal();
  const formulario = (titulo, campos, accion, enviar, ...extra) => h('form', { onsubmit: async (e) => { e.preventDefault(); const b = e.target.querySelector('.boton'); b.disabled = true; msj.textContent = ''; try { await enviar(Object.fromEntries(new FormData(e.target))); } catch (x) { msj.textContent = x.message; } b.disabled = false; } }, h('h2', null, titulo), msj, ...campos, h('button', { class: 'boton' }, accion), ...extra);
  const correo = campo('Correo', h('input', { type: 'email', name: 'correo', required: true, autocomplete: 'email', value: C.correo() })), clave = (nueva) => campo(nueva ? 'Crea una contraseña (8 o más caracteres)' : 'Contraseña', h('input', { type: 'password', name: 'clave', required: true, minLength: nueva ? 8 : 1, autocomplete: nueva ? 'new-password' : 'current-password' }));
  const dentro = () => { botonCuenta(); E.verSaldo?.(); return abrirCuenta('saldo'); };
  if (vista === 'entrar') c.replaceChildren(formulario('Entra a tu cuenta', [correo, clave()], 'Entrar', async (d) => { await C.entrar(d.correo.trim(), d.clave); await dentro(); }, suave('Crear cuenta gratis', ir('crear')), suave('Olvidé mi contraseña', ir('olvide'))));
  else if (vista === 'crear') c.replaceChildren(formulario('Crea tu cuenta gratis', [correo, clave(true)], 'Crear cuenta', async (d) => { if (await C.registrar(d.correo.trim(), d.clave)) await dentro(); else abrirCuenta('entrar', 'Te enviamos un correo. Abre el enlace para activar tu cuenta y luego entra.'); }, suave('Ya tengo cuenta', ir('entrar'))));
  else if (vista === 'olvide') c.replaceChildren(formulario('Recupera tu contraseña', [correo], 'Enviarme el enlace', async (d) => { await C.olvidar(d.correo.trim()); abrirCuenta('entrar', 'Si ese correo tiene cuenta, recibirás un enlace para cambiar la contraseña.'); }, suave('Volver', ir('entrar'))));
  else if (vista === 'clave') c.replaceChildren(formulario('Elige una contraseña nueva', [clave(true)], 'Guardar', async (d) => { await C.cambiarClave(d.clave); await dentro(); }));
  else {
    poner(h('h2', null, 'Un momento…'));
    try {
      if (vista === 'saldo') {
        const a = await C.acceso(), parte = a.tope ? Math.min(100, (a.usado / a.tope) * 100) : 0;
        poner(h('h2', null, a.plan ? `Plan ${a.plan}` : 'Minutos de prueba'), msj, nota(C.correo()),
          h('p', { class: 'yape' }, a.disponible === null ? 'Sin límite' : `${T.aReloj(a.disponible).replace('.0', '')} disponibles`), a.tope !== null && h('span', { class: 'saldo', role: 'img', 'aria-label': `${Math.round(parte)} % usado` }, h('i', { style: `width:${parte}%` })),
          a.vence && nota(`Tu suscripción dura hasta el ${new Date(a.vence).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}.`), a.pendiente && nota('Tu pago está en revisión. Te activaremos el plan al confirmarlo.', 'ojo'), nota('Solo cuentan los minutos de los videos que terminas de crear. Editar no gasta.'),
          !a.pendiente && boton(a.plan ? 'Renovar o cambiar de plan' : 'Ver planes', ir('planes')), a.admin && suave('Revisar pagos', ir('admin')), suave('Cerrar sesión', async () => { await C.salir(); botonCuenta(); E.verSaldo?.(); $('cuenta').close(); }));
      } else if (vista === 'planes') {
        const { planes, ajustes } = await C.planes();
        poner(h('h2', null, 'Elige tu plan'), msj, ...(planes.length ? planes.map((p) => h('div', { class: 'plan' }, h('b', null, p.nombre), h('strong', null, soles(p.precio)), h('span', null, minutosPlan(p)), boton('Elegir', () => (C.conSesion() ? vistaPago(p, ajustes) : abrirCuenta('crear', 'Crea tu cuenta para suscribirte.'))))) : [nota('Los planes estarán disponibles muy pronto.')]), suave('Volver', ir()));
      } else if (vista === 'admin') {
        const l = await C.porRevisar();
        poner(h('h2', null, 'Pagos por revisar'), msj, nota('Antes de aprobar, busca el número de operación en tu Yape o en tu pasarela y compara el monto.'), ...(l.length ? l.map((p) => {
          const decidir = (si) => async (e) => { e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => { b.disabled = true; }); try { await C.revisar(p.id, si); abrirCuenta('admin', si ? 'Plan activado.' : 'Pago rechazado.'); } catch (x) { abrirCuenta('admin', x.message); } };
          return h('div', { class: 'item' }, h('b', null, p.correo), h('span', null, `${p.plan} · ${soles(p.monto)} · ${p.metodo === 'yape' ? 'Yape' : 'Tarjeta'}`), h('span', null, `Operación ${p.operacion} · ${new Date(p.creado).toLocaleString('es')}`), h('div', { class: 'fila' }, boton('Aprobar', decidir(true)), suave('Rechazar', decidir(false))));
        }) : [nota('No hay pagos pendientes.')]), suave('Volver', ir('saldo')));
      }
    } catch (e) { if (e.faltaCuenta) { botonCuenta(); abrirCuenta('entrar', e.message); } else poner(h('h2', null, 'No se pudo abrir'), nota(e.message), boton('Reintentar', ir(vista))); }
  }
}
function vistaPago(p, aj) {
  const c = $('cuenta-vista'), zona = h('div', { style: 'display:grid;gap:12px' }), msj = h('p', { class: 'nota ojo', role: 'status' }), op = h('input', { name: 'op', required: true, minLength: 4, maxLength: 40, autocomplete: 'off', placeholder: 'Aparece en tu comprobante' }), medios = [aj.yape_numero && ['yape', 'Yape'], /^https:\/\//.test(aj.enlace_tarjeta) && ['tarjeta', 'Tarjeta']].filter(Boolean); let metodo = medios[0]?.[0];
  if (!metodo) { c.replaceChildren(h('h2', null, p.nombre), nota(`Los pagos se activarán pronto.${aj.contacto ? ` Escríbenos: ${aj.contacto}` : ''}`), suave('Volver', () => abrirCuenta('planes'))); return; }
  const ver = () => zona.replaceChildren(...(metodo === 'yape' ? [h('span', null, `1. Yapea ${soles(p.precio)} a este número:`), h('p', { class: 'yape' }, aj.yape_numero), nota(`A nombre de ${aj.yape_titular}`)] : [h('span', null, `1. Paga ${soles(p.precio)} con tu tarjeta en la página segura:`), h('a', { class: 'boton', href: aj.enlace_tarjeta, target: '_blank', rel: 'noopener' }, 'Pagar con tarjeta')])); ver();
  c.replaceChildren(h('form', { onsubmit: async (e) => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await C.pagar(p.id, metodo, op.value); abrirCuenta('saldo', 'Recibimos tu pago. Lo revisaremos y activaremos tu plan.'); } catch (x) { msj.textContent = x.message; b.disabled = false; } } },
    h('h2', null, `${p.nombre}, ${soles(p.precio)}`), nota(`${minutosPlan(p)}. No se renueva solo: pagas de nuevo cuando quieras seguir.`), chips('¿Cómo pagas?', medios, metodo, (v) => { metodo = v; ver(); }), zona, campo('2. Escribe el número de operación', op), msj, h('button', { class: 'boton' }, 'Enviar para activar'), suave('Volver', () => abrirCuenta('planes'))));
}
$('abrir-cuenta').onclick = () => abrirCuenta(); $('cuenta').querySelector('.cerrar').onclick = () => $('cuenta').close(); botonCuenta();
if (C.activas()) {
  C.desdeEnlace().then((t) => { if (!t) return; botonCuenta(); if (t === 'recovery') abrirCuenta('clave'); else if (t === 'error') abrirCuenta('entrar', 'Ese enlace ya venció. Pide uno nuevo.'); else abrirCuenta('saldo', 'Tu cuenta está activa.'); }).catch(fallo);
  C.planes().then(({ planes, ajustes }) => {
    if (!planes.length) return; $('precios').hidden = false; $('precio-prueba').textContent = `Crea tu cuenta y descarga hasta ${T.aReloj(ajustes.segundos_prueba).replace('.0', '')} minutos de video gratis, sin tarjeta.`;
    $('lista-planes').replaceChildren(...planes.map((p) => h('div', { class: 'plan' }, h('b', null, p.nombre), h('span', null, p.detalle), h('strong', null, soles(p.precio)), h('span', null, minutosPlan(p)), boton('Elegir', () => (C.conSesion() ? abrirCuenta('planes') : abrirCuenta('crear'))))));
  }).catch(() => {});
}

// ---------- Navegación ----------
function preparar(modo) {
  exportando?.abort(); grabando?.r.stop(); clearTimeout(relojRef); clearTimeout(relojFoto); relojFoto = null; E.tareas.forEach((a) => a.abort()); vista.pausar(); vista.p = null; limpiarResultados(); E.abiertos.forEach(M.cerrarVideo);
  if (E.usados) P.limpiar(E.id, E.usados).catch(() => {});
  E = nuevo(modo); vista.t = 0; pendiente = false; $('guardado').textContent = ''; botonesHistoria();
}
async function salir() { if (relojFoto) registrar(); if (pendiente) await guardarYa(); }
async function iniciar(modo, plantilla) {
  await salir(); preparar(modo);
  if (plantilla) {
    Object.assign(E, { nombre: plantilla.nombre, tipo: plantilla.tipo, tono: plantilla.tono, estilo: { ...E.estilo, ...plantilla.estilo } });
    E.escenas = plantilla.guion.map((t, i) => ({ ...escena(t, 0), i: plantilla.paletas[i % plantilla.paletas.length] })); await ponerPista(plantilla.musica); vista.t = 0.9;
  }
  actual = `nuevo-${modo}`; if (location.hash !== `#estudio-${modo}`) location.hash = `estudio-${modo}`;
  mostrar(true); pintar(); refrescar(true);
}
const mostrar = (en) => { $('estudio').hidden = !en; $('inicio').hidden = en; document.body.classList.toggle('editando', en); scrollTo(0, 0); };
let actual = '';
async function ruta() {
  const x = location.hash.slice(1); if (/access_token=|error_description=/.test(x)) return;
  const m = x.match(/^estudio-(\w+)$/)?.[1], id = x.match(/^proyecto-(\w+)$/)?.[1];
  if (MODOS[m]) { if (actual !== `nuevo-${m}`) await iniciar(m); return; }
  if (id) { if (actual !== id) { await salir(); actual = id; mostrar(true); await abrirProyecto(id); } return; }
  if (actual) { actual = ''; await salir(); preparar('idea'); }
  const estaba = !$('inicio').hidden; if (!estaba) mostrar(false);
  await pintarProyectos(); if (x && x !== 'inicio') $(x)?.scrollIntoView(); else if (!estaba) scrollTo(0, 0);
}
async function pintarProyectos() {
  const l = await P.listar().catch(() => []); $('proyectos').hidden = !l.length;
  $('lista-proyectos').replaceChildren(...l.map((p) => {
    const b = h('button', { type: 'button', 'aria-label': `Abrir ${p.nombre}`, onclick: () => { location.hash = `proyecto-${p.id}`; } }); if (p.mini) b.style.backgroundImage = `url(${p.mini})`;
    let seguro = false; const x = h('button', { type: 'button', onclick: async () => { if (!seguro) { seguro = true; x.textContent = '¿Eliminar?'; setTimeout(() => { seguro = false; x.textContent = 'Eliminar'; }, 3500); return; } await P.borrar(p.id).catch(fallo); pintarProyectos(); } }, 'Eliminar');
    return h('div', { class: 'proyecto' }, b, h('b', null, p.nombre), h('div', null, new Date(p.fecha).toLocaleDateString('es', { day: 'numeric', month: 'short' }), x));
  }));
}
$('nombre-proyecto').oninput = (e) => { E.nombre = e.target.value.trim() || MODOS[E.modo][0]; programarGuardado(); };
addEventListener('hashchange', () => ruta().catch(fallo));
document.addEventListener('visibilitychange', () => { if (document.hidden && !$('estudio').hidden) { if (relojFoto) registrar(); if (pendiente) guardarYa(); } });
addEventListener('beforeunload', (e) => { if (!$('estudio').hidden && (exportando || pendiente)) e.preventDefault(); });
document.querySelectorAll('[data-modo]').forEach((b) => { b.onclick = () => iniciar(b.dataset.modo).catch(fallo); });
document.querySelectorAll('[data-nombre]').forEach((e) => { e.textContent = NOMBRE; });
document.title = `${NOMBRE}, editor de videos con IA`;

// ---------- Portada: la prueba y las plantillas usan el mismo motor que la app ----------
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const muestra = (frases, estilo, paletas) => {
  let t = 0; const segs = [], fr = []; frases.forEach((texto, i) => { const dur = Math.max(2.4, T.duracionLectura(texto)); segs.push({ ini: t, dur, visual: { tipo: 'fondo', i: paletas[i % paletas.length] } }); fr.push({ ini: t + 0.1, fin: t + dur - 0.3, texto }); t += dur; });
  const e = { ...estiloBase(), ...estilo }; return { segs, dur: t, bloques: T.agrupar(T.palabrasDe(fr), e.max), estilo: e };
};
const DEMOS = { Negocio: PLANTILLAS[0], Tecnología: PLANTILLAS[6], Viajes: PLANTILLAS[5], Titulares: PLANTILLAS[3], Karaoke: PLANTILLAS[2] };
const demo = { formato: 'vertical', estilo: 'Negocio', capa: {}, desde: 0 };
function armarDemo() {
  const p = DEMOS[demo.estilo], tx = $('demo-texto').value.trim() || 'Escribe tu frase', f = FORMATOS[demo.formato], ps = tx.split(/\s+/), m = Math.ceil(ps.length / 2);
  demo.p = muestra(ps.length > 5 ? [ps.slice(0, m).join(' '), ps.slice(m).join(' ')] : [tx, tx], { ...p.estilo, titulo: '', formato: demo.formato, tam: 140, pos: 0.52, transicion: p.estilo.transicion === 'corte' ? 'zoom' : p.estilo.transicion }, p.paletas);
  const c = $('demo'); if (c.width !== f.w / 2 || c.height !== f.h / 2) { c.width = f.w / 2; c.height = f.h / 2; } demo.capa = {}; demo.desde = performance.now(); if (quieto) dibujar(c.getContext('2d'), demo.p, 0.9, null, {});
}
const llenar = (id, ops, k) => $(id).replaceChildren(...ops.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(demo[k] === v), onclick: (e) => { demo[k] = v; [...$(id).children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); armarDemo(); } }, t)));
llenar('demo-formato', Object.entries(FORMATOS).map(([k, f]) => [k, f.ratio]), 'formato'); llenar('demo-estilo', Object.keys(DEMOS).map((k) => [k, k]), 'estilo');
$('demo-texto').oninput = armarDemo;
const visibles = new Set(), ojo = new IntersectionObserver((es) => es.forEach((x) => (x.isIntersecting ? visibles.add(x.target) : visibles.delete(x.target))));
$('galeria').replaceChildren(...PLANTILLAS.map((p) => {
  const c = h('canvas', { width: 270, height: 480 }); c.muestra = { p: muestra(p.guion, p.estilo, p.paletas), capa: {} }; c.setAttribute('aria-hidden', 'true'); ojo.observe(c);
  return h('button', { type: 'button', 'data-grupo': p.grupo, onclick: () => iniciar('idea', p).catch(fallo) }, c, h('b', null, p.nombre), h('span', null, p.tipo));
}));
ojo.observe($('demo'));
const GRUPOS = ['Todas', ...new Set(PLANTILLAS.map((p) => p.grupo))];
$('grupos').replaceChildren(...GRUPOS.map((g, i) => h('button', { type: 'button', 'aria-pressed': String(!i), onclick: (e) => { [...$('grupos').children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); [...$('galeria').children].forEach((b) => { b.hidden = i > 0 && b.dataset.grupo !== g; }); $('galeria').scrollTo({ left: 0 }); } }, g)));
document.querySelectorAll('[data-mover]').forEach((b) => { b.onclick = () => $('galeria').scrollBy({ left: b.dataset.mover * 480, behavior: quieto ? 'auto' : 'smooth' }); });
await cargarFuentes().catch(() => {});
armarDemo(); $('galeria').querySelectorAll('canvas').forEach((c) => dibujar(c.getContext('2d'), c.muestra.p, 1.4, null, {}));
let turno = 0;
const animar = (ms) => {
  requestAnimationFrame(animar); if ($('inicio').hidden || document.hidden) return; turno++;
  if (visibles.has($('demo'))) dibujar($('demo').getContext('2d'), demo.p, Math.max(0, (ms - demo.desde) / 1000) % demo.p.dur, null, demo.capa);
  if (turno % 2) visibles.forEach((c) => { if (c.muestra) dibujar(c.getContext('2d'), c.muestra.p, (ms / 1000) % c.muestra.p.dur, null, c.muestra.capa); });
};
if (!quieto) requestAnimationFrame(animar);

// El guion guardado por la versión anterior pasa a ser un proyecto.
try {
  const b = JSON.parse(localStorage.getItem('vertia-borrador') || 'null');
  if (b?.escenas?.length) { const n = nuevo('idea'); await P.guardar({ id: n.id, modo: 'idea', nombre: b.estilo?.titulo || 'Mi primer guion', fecha: Date.now(), mini: '', datos: { idea: b.idea || '', guion: b.guion || '', descripcion: b.descripcion || '', estilo: { ...estiloBase(), ...b.estilo }, frases: [], clips: [], fuera: [], escenas: b.escenas.map((s, i) => ({ ...escena(s.texto, s.i ?? i, s.imagen), voz: '' })) } }); }
  localStorage.removeItem('vertia-borrador');
} catch (e) { console.error(e); }
await ruta().catch(fallo);

let instalar;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalar = e; $('instalar').hidden = false; });
$('instalar').onclick = () => { instalar?.prompt(); $('instalar').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
