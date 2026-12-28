import { NOMBRE } from './config.js';
import * as T from './texto.js';
import * as IA from './ia.js';
import * as M from './motor.js';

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
}
/** Ejecuta una tarea larga mostrando avance en el propio botón. */
async function tarea(b, texto, fn) {
  if (b.disabled) return;
  const antes = b.textContent, de = E; b.disabled = true; b.textContent = `${texto}…`;
  const abortar = new AbortController(); de.tareas.add(abortar);
  try { await fn((x) => { b.textContent = `${texto} ${Math.round(x * 100)} %`; }, abortar.signal, () => de === E); } catch (e) { if (de === E) fallo(e); } finally { de.tareas.delete(abortar); b.disabled = false; b.textContent = antes; }
}

// ---------- Estado ----------
const MODOS = { idea: ['Crear video con IA', 'Guion'], editar: ['Edición inteligente', 'Cortes'], subtitulos: ['Solo subtítulos', 'Video'], cortar: ['Cortar video largo', 'Clips'] };
const estilo0 = () => ({ sub: 'impacto', color: '#f7c548', tam: 96, pos: 0.7, max: 4, filtro: 'natural', encuadre: 'llenar', centro: 0.5, zoom: true, titulo: '', tituloSiempre: false, firma: '' });
const nuevo = (modo) => ({ modo, tab: 0, tareas: new Set(), video: null, audio: null, frases: [], escenas: [], clips: [], clip: 0, silencios: modo === 'editar', corte: 0.35, fuera: new Set(), recorte: null,
  estilo: estilo0(), musica: null, nombreMusica: '', volMusica: 0.15, volVideo: 1, idea: '', tono: 'cercano y directo', segundos: 40, guion: '', descripcion: '', motorVoz: 'gemini', voz: 'Kore', ancho: 1080, resultados: [] });
let E = nuevo('idea');
const BORRADOR = 'vertia-borrador';
const guardarBorrador = () => {
  if (E.modo !== 'idea') return;
  try { localStorage.setItem(BORRADOR, JSON.stringify({ idea: E.idea, guion: E.guion, tono: E.tono, segundos: E.segundos, descripcion: E.descripcion, estilo: E.estilo, escenas: E.escenas.map((s) => ({ texto: s.texto, imagen: s.imagen, i: s.i })) })); } catch { /* sin espacio */ }
};

const palabrasMax = () => E.estilo.max;
/** Partes del video original que quedan, dentro de [a,b]. */
function tramos(a, b, todos) {
  if (!E.silencios || !E.audio || !E.video.audio) return [{ ini: a, fin: b, id: '0' }];
  const v = T.detectarVoz(E.audio.rms, E.audio.paso, { corte: E.corte }).map((s) => ({ ini: Math.max(a, s.ini), fin: Math.min(b, s.fin), id: s.ini.toFixed(2) })).filter((s) => s.fin - s.ini > 0.1);
  if (!v.length) return [{ ini: a, fin: b, id: '0' }];
  return todos ? v : v.filter((s) => !E.fuera.has(s.id));
}
function construir(clip = E.clips[E.clip]) {
  const segs = []; let t = 0, palabras = [], est = { ...E.estilo };
  if (E.modo === 'idea') {
    const frases = [];
    for (const s of E.escenas) {
      const dur = s.voz ? s.voz.duration + 0.25 : T.duracionLectura(s.texto);
      segs.push({ ini: t, dur, voz: s.voz, visual: s.medio ? { tipo: s.medio.tipo, medio: s.medio, desde: 0 } : { tipo: 'fondo', i: s.i } });
      if (s.texto.trim()) frases.push({ ini: t + 0.05, fin: t + dur - 0.25, texto: s.texto });
      t += dur;
    }
    palabras = T.palabrasDe(frases);
  } else if (E.video) {
    const [a, b] = E.modo === 'cortar' && clip ? [clip.ini, clip.fin] : E.recorte, ts = tramos(a, b);
    for (const s of ts) { segs.push({ ini: t, dur: s.fin - s.ini, sonido: true, visual: { tipo: 'video', medio: E.video, desde: s.ini } }); t += s.fin - s.ini; }
    palabras = T.mapearPalabras(T.palabrasDe(E.frases), ts);
    if (E.modo === 'cortar') est.titulo = clip?.titulo || '';
  }
  return { segs, dur: t, palabras, bloques: T.agrupar(palabras, palabrasMax()), estilo: est, musica: E.musica, volMusica: E.volMusica, volVideo: E.volVideo };
}

// ---------- Vista previa ----------
const vista = new M.Vista($('vista'), (v) => {
  $('play').textContent = v.activo ? '❚❚' : '▶'; $('play').setAttribute('aria-label', v.activo ? 'Pausar' : 'Reproducir');
  $('tiempo').max = v.p?.dur || 1; $('tiempo').value = v.t; $('reloj').textContent = `${T.aReloj(v.t)} / ${T.aReloj(v.p?.dur || 0)}`;
});
let relojRef;
function refrescar(ya) { clearTimeout(relojRef); const f = () => { vista.poner(construir()); guardarBorrador(); }; ya ? f() : (relojRef = setTimeout(f, 180)); }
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
  $('nombre-modo').textContent = MODOS[E.modo][0];
  const listo = E.modo === 'idea' ? E.escenas.length : E.video;
  document.querySelector('.visor').hidden = !listo;
  $('pestanas').replaceChildren(...nombres.map((n, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === E.tab), disabled: i > 0 && !listo, onclick: () => { E.tab = i; pintar(); $('pestanas').children[i].focus(); } }, n)));
  $('panel').replaceChildren(...[E.modo === 'idea' ? panelGuion : E.video ? { editar: panelCortes, subtitulos: panelVideo, cortar: panelClips }[E.modo] : panelSubir, panelSubtitulos, panelEstilo, panelAudio, panelExportar][E.tab]().flat().filter(Boolean));
}

// ---------- Paso 1: contenido ----------
function panelSubir() {
  const recibir = async (f) => {
    const de = E; zona.style.pointerEvents = 'none'; txt.textContent = 'Abriendo el video…';
    try {
      const v = await M.abrirVideo(f);
      if (de !== E) { M.cerrarVideo(v); return; }
      E.video = v; E.recorte = [0, v.dur]; if (v.w / v.h <= 1) E.estilo.encuadre = 'llenar';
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
const infoVideo = () => h('div', { class: 'fila' }, nota(`${E.video.nombre} · ${T.aReloj(E.video.dur)} · ${E.video.w}×${E.video.h}`), suave('Cambiar video', () => { if (confirm('Se perderán los cambios de este video. ¿Continuar?')) iniciar(E.modo); }));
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
  return [infoVideo(), esperando(), !E.video.audio && nota('Este video no tiene sonido, así que no hay pausas que detectar.'), recorte(), ...controlSilencios(),
    casilla('Acercamiento suave en cortes alternos', E.estilo.zoom, est('zoom')),
    lista.length > 1 && h('h2', null, `${lista.length} partes con voz`), lista.length > 1 && nota('Toca una parte para quitarla o devolverla.'),
    lista.length > 1 && h('div', { class: 'chips cortes' }, lista.map((s) => h('button', { type: 'button', 'aria-pressed': String(!E.fuera.has(s.id)), onclick: (e) => {
      if (!E.fuera.has(s.id)) { if (tramos(...E.recorte).length < 2) { aviso('Tiene que quedar al menos una parte.', true); return; } E.fuera.add(s.id); } else E.fuera.delete(s.id);
      e.currentTarget.setAttribute('aria-pressed', String(!E.fuera.has(s.id))); refrescar(true); if (!E.fuera.has(s.id)) irAOrigen(s.ini);
    } }, `${T.aReloj(s.ini)} – ${T.aReloj(s.fin)}`))),
    boton('Seguir con los subtítulos', () => { E.tab = 1; pintar(); })];
}
const panelVideo = () => [infoVideo(), esperando(), recorte(), boton('Agregar subtítulos', () => { E.tab = 1; pintar(); })];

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
  return [infoVideo(), esperando(),
    h('div', { class: 'dos' }, elegir('Duración de cada clip', [[20, '20 segundos'], [30, '30 segundos'], [45, '45 segundos'], [60, '1 minuto'], [90, '1 minuto y medio']], op.segundos, (v) => { op.segundos = +v; }),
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

const escena = (texto, i, imagen = '') => ({ texto, imagen, i: i % M.PALETAS.length, medio: null, voz: null, vozDe: '' });
function panelGuion() {
  const poner = (textos) => {
    if (E.escenas.some((s) => s.voz || s.medio) && !confirm('Se reemplazarán las escenas actuales. ¿Continuar?')) return false;
    E.escenas.forEach((s) => M.cerrarVideo(s.medio)); E.escenas = textos.map((x, i) => escena(x.texto, i, x.imagen)); vista.t = 0; pintar(); refrescar(true); return true;
  };
  const conIa = [
    campo('Tu idea', h('textarea', { value: E.idea, placeholder: 'Por ejemplo: tres errores al empezar a vender por internet y cómo evitarlos', oninput: (e) => { E.idea = e.target.value; guardarBorrador(); } })),
    h('div', { class: 'dos' }, elegir('Tono', ['cercano y directo', 'inspirador', 'educativo y claro', 'divertido', 'serio y profesional', 'reflexivo y espiritual'].map((t) => [t, t[0].toUpperCase() + t.slice(1)]), E.tono, (v) => { E.tono = v; }),
      elegir('Duración', [[20, '20 segundos'], [40, '40 segundos'], [60, '1 minuto'], [90, '1 minuto y medio']], E.segundos, (v) => { E.segundos = +v; })),
    boton('Escribir guion con IA', (e) => tarea(e.currentTarget, 'Escribiendo', async (_, __, vigente) => {
      if (E.idea.trim().length < 5) throw new Error('Escribe primero tu idea.');
      const r = await IA.escribirGuion(E); if (vigente() && poner(r.escenas)) { E.descripcion = r.descripcion; E.estilo.titulo = r.titulo; pintar(); refrescar(true); }
    })),
    h('details', { open: !E.escenas.length && !IA.clave.leer('gemini') }, h('summary', { style: 'padding:10px 0;cursor:pointer;font-weight:600' }, 'Ya tengo mi guion'),
      h('div', { style: 'display:grid;gap:12px' }, h('textarea', { 'aria-label': 'Tu guion', value: E.guion, placeholder: 'Pega aquí el texto. Cada línea será una escena.', oninput: (e) => { E.guion = e.target.value; guardarBorrador(); } }),
        suave('Dividir en escenas', () => { const x = T.dividirGuion(E.guion); if (x.length) poner(x.map((texto) => ({ texto }))); else aviso('Pega primero tu guion.', true); }))),
  ];
  if (!E.escenas.length) return conIa;
  return [h('details', null, h('summary', { style: 'padding:10px 0;cursor:pointer;font-weight:600' }, 'Escribir otro guion'), h('div', { style: 'display:grid;gap:16px' }, conIa)),
    h('h2', null, 'Voz'), controlVoz(), h('h2', null, `${E.escenas.length} escenas`), ...E.escenas.map(tarjetaEscena),
    suave('Añadir escena', () => { E.escenas.push(escena('', E.escenas.length)); pintar(); refrescar(true); }), boton('Seguir con el estilo', () => { E.tab = 2; pintar(); })];
}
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
async function vozIa(s) { const texto = s.texto; s.voz = await M.abrirAudio(await IA.crearVoz(texto, { motor: E.motorVoz, voz: E.voz })); s.vozDe = texto; }

let grabando = null;
async function grabar(s, b) {
  if (grabando) { if (grabando.s === s) grabando.r.stop(); else aviso('Termina primero la otra grabación.', true); return; }
  vista.pausar();
  try {
    const f = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(f), partes = [], de = E;
    grabando = { r, s }; r.ondataavailable = (e) => partes.push(e.data);
    r.onstop = async () => {
      f.getTracks().forEach((t) => t.stop()); grabando = null;
      try { const voz = await M.abrirAudio(new Blob(partes, { type: r.mimeType })); if (de !== E) return; s.voz = voz; s.vozDe = 'propia'; pintar(); refrescar(true); } catch (e) { fallo(e); pintar(); }
    };
    r.start(); b.textContent = '■ Detener grabación';
  } catch { grabando = null; aviso('No se pudo usar el micrófono. Revisa el permiso del navegador.', true); }
}
function tarjetaEscena(s, i) {
  const ponerMedio = (m) => { M.cerrarVideo(s.medio); s.medio = m; pintar(); refrescar(true); };
  const estado = h('span', { class: 'nota' }), verEstado = () => { const viejo = s.voz && s.vozDe !== 'propia' && s.vozDe !== s.texto; estado.className = `nota ${viejo ? 'ojo' : ''}`; estado.textContent = !s.voz ? 'Sin voz' : viejo ? 'El texto o la voz elegida cambió: vuelve a generarla' : `Voz lista, ${s.voz.duration.toFixed(1)} s`; };
  verEstado();
  const ordenar = (d) => { const [x] = E.escenas.splice(i, 1); E.escenas.splice(i + d, 0, x); pintar(); refrescar(true); };
  return h('div', { class: 'item' },
    campo(`Escena ${i + 1}`, h('textarea', { value: s.texto, oninput: (e) => { s.texto = e.target.value; verEstado(); refrescar(); } })),
    h('div', { class: 'fila' }, suave('Generar voz', (e) => tarea(e.currentTarget, 'Generando', async (_, __, vigente) => { if (!s.texto.trim()) throw new Error('Escribe el texto de la escena.'); await vozIa(s); if (vigente()) { pintar(); refrescar(true); } })), suave('Grabar mi voz', (e) => grabar(s, e.currentTarget)),
      s.voz && suave('Quitar voz', () => { s.voz = null; s.vozDe = ''; pintar(); refrescar(true); }), estado),
    h('div', { class: 'fila' }, archivo(s.medio ? 'Cambiar imagen o video' : 'Poner imagen o video', 'image/*,video/*', async (f, l) => {
      const de = E; l.firstChild.textContent = 'Abriendo…';
      try { const m = f.type.startsWith('video') ? await M.abrirVideo(f) : await M.abrirImagen(f); if (de === E) ponerMedio(m); else M.cerrarVideo(m); } catch (e) { fallo(e); if (de === E) pintar(); }
    }), s.medio ? suave('Quitar', () => ponerMedio(null)) : suave('Cambiar color', () => { s.i = (s.i + 1) % M.PALETAS.length; refrescar(true); vista.ir(construir().segs[i].ini + 0.1); })),
    h('details', null, h('summary', { style: 'padding:8px 0;cursor:pointer' }, 'Crear imagen con IA'), h('div', { style: 'display:grid;gap:10px' }, h('textarea', { 'aria-label': 'Descripción de la imagen', value: s.imagen, placeholder: 'Describe la imagen', oninput: (e) => { s.imagen = e.target.value; guardarBorrador(); } }),
      suave('Crear imagen', (e) => tarea(e.currentTarget, 'Creando', async (_, __, vigente) => { if (!s.imagen.trim()) throw new Error('Describe primero la imagen.'); const m = await M.abrirImagen(await IA.crearImagen(s.imagen)); if (vigente()) ponerMedio(m); })))),
    h('div', { class: 'fila' }, i > 0 && suave('Subir', () => ordenar(-1)), i < E.escenas.length - 1 && suave('Bajar', () => ordenar(1)), E.escenas.length > 1 && suave('Eliminar', () => { M.cerrarVideo(s.medio); E.escenas.splice(i, 1); pintar(); refrescar(true); })));
}

// ---------- Subtítulos ----------
function panelSubtitulos() {
  const e = E.estilo, aspecto = [
    chips('Diseño', [['impacto', 'Impacto'], ['moderno', 'Resaltado'], ['limpio', 'Limpio'], ['ninguno', 'Sin subtítulos']], e.sub, est('sub', true)),
    chips('Color de la palabra activa', [['#f7c548', 'Amarillo', '#f7c548'], ['#5cf28a', 'Verde', '#5cf28a'], ['#4fd8ff', 'Celeste', '#4fd8ff'], ['#ff8a3d', 'Naranja', '#ff8a3d'], ['#ff7ac6', 'Rosado', '#ff7ac6'], ['#ffffff', 'Blanco', '#ffffff']], e.color, est('color', true)),
    h('div', { class: 'dos' }, deslizar('Tamaño', 56, 150, 2, e.tam, est('tam')), deslizar('Altura en pantalla', 0.15, 0.85, 0.01, e.pos, est('pos')), elegir('Palabras a la vez', [1, 2, 3, 4, 6, 8].map((n) => [n, n]), e.max, (v) => est('max')(+v)))];
  const bajar = suave('Descargar SRT', () => { const p = construir(); if (!p.palabras.length) { aviso('Todavía no hay subtítulos.', true); return; } descargar(new Blob([T.generarSrt(T.agrupar(p.palabras, 8))], { type: 'application/x-subrip' }), 'subtitulos.srt'); });
  if (E.modo === 'idea') return [nota('El texto sale de tus escenas. Para corregirlo, edítalo en Guion.'), ...aspecto, bajar];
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
  const e = E.estilo, medios = E.modo !== 'idea' || E.escenas.some((s) => s.medio);
  return [E.modo !== 'cortar' && campo('Título en pantalla', h('input', { value: e.titulo, maxLength: 80, placeholder: 'Un gancho corto', oninput: (ev) => est('titulo')(ev.target.value) })),
    casilla('Mantener el título todo el video (si no, 4 segundos)', e.tituloSiempre, est('tituloSiempre')), campo('Tu usuario o marca', h('input', { value: e.firma, maxLength: 40, placeholder: '@tucuenta', oninput: (ev) => est('firma')(ev.target.value) })),
    medios && chips('Encuadre de videos e imágenes', [['llenar', 'Llenar pantalla'], ['completo', 'Mostrar completo']], e.encuadre, est('encuadre', true)),
    medios && deslizar('Centro horizontal al llenar', 0, 1, 0.01, e.centro, est('centro')),
    medios && 'filter' in CanvasRenderingContext2D.prototype && chips('Color', [['natural', 'Natural'], ['calido', 'Cálido'], ['vivo', 'Vivo'], ['cine', 'Cine'], ['byn', 'Blanco y negro']], e.filtro, est('filtro', true)),
    boton('Seguir con el audio', () => { E.tab = 3; pintar(); })];
}
function panelAudio() {
  return [E.modo !== 'idea' && E.video.audio && deslizar('Volumen del video', 0, 1, 0.05, E.volVideo, (v) => { E.volVideo = v; refrescar(); }),
    h('div', { class: 'fila' }, archivo(E.musica ? 'Cambiar música' : 'Agregar música', 'audio/*', async (f) => { const de = E; try { const b = await M.abrirAudio(f); if (de !== E) return; E.musica = b; E.nombreMusica = f.name; pintar(); refrescar(true); } catch (e) { fallo(e); } }), E.musica && suave('Quitar', () => { E.musica = null; pintar(); refrescar(true); }), E.musica && nota(E.nombreMusica)),
    E.musica && deslizar('Volumen de la música', 0, 1, 0.05, E.volMusica, (v) => { E.volMusica = v; refrescar(); }), nota('Usa música que tengas permiso de publicar. Se repite hasta cubrir el video.'), boton('Ir a exportar', () => { E.tab = 4; pintar(); })];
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
        const p = construir(clips[i] || undefined);
        const r = await M.exportar(p, { ancho: E.ancho, señal: ab.signal, avance: (x) => { const g = (i + x) / clips.length; barra.value = g; const falta = g > 0.05 ? ((performance.now() - t0) / 1000 / g) * (1 - g) : 0; texto.textContent = `${clips.length > 1 ? `Clip ${i + 1} de ${clips.length} · ` : ''}${Math.round(g * 100)} %${falta > 1 ? ` · faltan unos ${falta > 90 ? `${Math.round(falta / 60)} min` : `${Math.ceil(falta)} s`}` : ''}. Deja esta pantalla abierta.`; } });
        if (de !== E) return;
        const nombre = `${(p.estilo.titulo || MODOS[E.modo][0]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'video'}${clips.length > 1 ? `-${i + 1}` : ''}.${r.ext}`;
        E.resultados.push({ ...r, nombre, url: URL.createObjectURL(r.blob) }); lista.append(resultado(E.resultados.at(-1)));
      }
      texto.textContent = '¡Listo! Descarga tu video y publícalo.';
    } catch (e) { texto.textContent = e.name === 'AbortError' ? 'Exportación cancelada.' : ''; if (de === E) fallo(e); } finally { exportando = null; crear.disabled = false; barra.hidden = cancelar.hidden = true; document.querySelector('.mesa .pestanas').inert = false; }
  }, { disabled: !clips.length });
  const lista = h('div', { style: 'display:grid;gap:16px' }, E.resultados.map(resultado));
  return [chips('Calidad', [[1080, '1080 × 1920'], [720, '720 × 1280, más rápido']], E.ancho, (v) => { E.ancho = v; }), !clips.length && nota('Marca al menos un clip en la pestaña Clips.', 'ojo'),
    h('div', { class: 'fila' }, crear, cancelar), barra, texto, lista,
    E.modo === 'idea' && E.descripcion && h('div', { class: 'item' }, campo('Texto para publicar', h('textarea', { value: E.descripcion, oninput: (e) => { E.descripcion = e.target.value; guardarBorrador(); } })), suave('Copiar', () => navigator.clipboard.writeText(E.descripcion).then(() => aviso('Texto copiado.'), () => aviso('No se pudo copiar. Selecciónalo a mano.', true))))];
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

// ---------- Navegación ----------
const hayTrabajo = () => !$('estudio').hidden && (E.video || E.escenas.some((s) => s.voz || s.medio) || E.resultados.length);
function cerrar() { exportando?.abort(); grabando?.r.stop(); E.tareas.forEach((a) => a.abort()); vista.pausar(); vista.p = null; limpiarResultados(); M.cerrarVideo(E.video); E.escenas.forEach((s) => M.cerrarVideo(s.medio)); }
function iniciar(modo) {
  cerrar(); E = nuevo(modo);
  if (modo === 'idea') { try { const b = JSON.parse(localStorage.getItem(BORRADOR)); if (b) { const { escenas, estilo, ...r } = b; Object.assign(E, r, { estilo: { ...estilo0(), ...estilo }, escenas: escenas.map((s) => ({ ...escena(s.texto, s.i, s.imagen) })) }); } } catch { /* borrador dañado: empieza vacío */ } }
  vista.t = 0; pintar(); refrescar(true); if (location.hash !== `#estudio-${modo}`) location.hash = `estudio-${modo}`;
}
let actual = '';
function ruta() {
  const x = location.hash.slice(1), m = x.match(/^estudio-(\w+)$/)?.[1], en = !!MODOS[m];
  if (!en && actual && hayTrabajo() && !confirm('Si sales se perderá lo que no hayas descargado. ¿Salir?')) { history.pushState(null, '', `#estudio-${actual}`); return; }
  $('estudio').hidden = !en; $('inicio').hidden = en; document.body.classList.toggle('editando', en);
  if (en) { if (actual !== m) { actual = m; if (E.modo !== m || !vista.p) iniciar(m); } scrollTo(0, 0); } else { if (actual) { cerrar(); E = nuevo('idea'); } actual = ''; if (x && x !== 'inicio') $(x)?.scrollIntoView(); else scrollTo(0, 0); }
}
addEventListener('hashchange', ruta);
addEventListener('beforeunload', (e) => { if (hayTrabajo()) e.preventDefault(); });
document.querySelectorAll('[data-modo]').forEach((b) => { b.onclick = () => { location.hash = `estudio-${b.dataset.modo}`; }; });
document.querySelectorAll('[data-nombre]').forEach((e) => { e.textContent = NOMBRE; });
document.title = `${NOMBRE}, editor de video vertical con IA`;

// ---------- Ejemplo animado de la portada (usa el mismo motor que la app) ----------
const demoFrases = ['Tu próxima idea ya puede ser un video.', 'Escríbela, dale voz y ponle subtítulos.', 'Tú solo publícala.'].map((texto, i) => ({ texto, ini: i * 3 + 0.1, fin: i * 3 + 2.8 }));
const demo = { segs: [0, 2, 1].map((i, k) => ({ ini: k * 3, dur: 3, visual: { tipo: 'fondo', i } })), dur: 9, bloques: T.agrupar(T.palabrasDe(demoFrases), 3), estilo: { ...estilo0(), tam: 128, pos: 0.52 } };
await M.cargarFuentes().catch(() => {});
const dctx = $('demo').getContext('2d'), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const animar = (ms) => { if (!$('inicio').hidden && !document.hidden) M.dibujar(dctx, demo, (ms / 1000) % 9); if (!quieto) requestAnimationFrame(animar); };
animar(1000); if (quieto) M.dibujar(dctx, demo, 1);
ruta();

let instalar;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalar = e; $('instalar').hidden = false; });
$('instalar').onclick = () => { instalar?.prompt(); $('instalar').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
