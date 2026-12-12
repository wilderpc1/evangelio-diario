// Obtiene las lecturas del día. Prioridad:
//   1) lecturas/AAAA-MM-DD.json (manual: para corregir o pegar el texto autorizado)
//   2) Evangelizo (feed.evangelizo.org, lang=SP). Revisa sus condiciones de uso y cítalo.
const fs = require('fs');
const path = require('path');

const NOMBRES = { primera: 'Primera lectura', salmo: 'Salmo responsorial', segunda: 'Segunda lectura', evangelio: 'Evangelio' };
const CODIGOS = { primera: 'FR', salmo: 'PS', segunda: 'SR', evangelio: 'GSP' };

function limpiar(html) {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’')
    .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n\s*\n+/g, '\n').trim();
}

// Evangelizo añade al final de cada lectura la traducción y una invitación a suscribirse: se quitan.
const PIE = /\n?\s*(Extra[ií]do de la Biblia:[^\n]*|Para recibir cada ma[nñ]ana el Evangelio[^\n]*)/gi;
function sinPie(texto) {
  const traduccion = (texto.match(/Extra[ií]do de la Biblia:\s*([^\n]+?)\.?\s*(\n|$)/i) || [])[1];
  return { texto: texto.replace(PIE, '').trim(), traduccion };
}

// Abreviaturas que la fuente da en inglés → forma española usada en el Leccionario.
const LIBROS = { Gen: 'Gn', Ps: 'Sal', Jg: 'Jue', Jdg: 'Jue', S: 'Sam', Sm: 'Sam', K: 'Re', Kgs: 'Re', Ch: 'Cr', Chr: 'Cr', Tb: 'Tob', M: 'Mac', Mc: 'Mac',
  Jb: 'Job', Pr: 'Prov', Prv: 'Prov', Qo: 'Ecl', Eccl: 'Ecl', Ec: 'Ecl', Sg: 'Cant', Song: 'Cant', Wis: 'Sab', Ws: 'Sab', Sir: 'Eclo', Si: 'Eclo',
  Jr: 'Jer', Jer: 'Jer', Lm: 'Lam', Ba: 'Bar', Ho: 'Os', Hos: 'Os', Jl: 'Jl', Ob: 'Abd', Mi: 'Miq', Na: 'Nah', Zep: 'Sof', Zp: 'Sof', Hag: 'Ag', Hg: 'Ag',
  Zc: 'Zac', Zec: 'Zac', Ml: 'Mal', Mk: 'Mc', Lk: 'Lc', Ac: 'Hch', Acts: 'Hch', Rm: 'Rom', Rom: 'Rom', Co: 'Cor', Cor: 'Cor', Ga: 'Gál', Gal: 'Gál',
  Ep: 'Ef', Eph: 'Ef', Ph: 'Flp', Phil: 'Flp', Th: 'Tes', Thes: 'Tes', Tm: 'Tim', Tim: 'Tim', Ti: 'Tit', Tit: 'Tit', Phm: 'Flm', He: 'Heb', Heb: 'Heb',
  Jm: 'Sant', Jas: 'Sant', P: 'Pe', Pt: 'Pe', Jude: 'Jds', Rv: 'Ap', Rev: 'Ap', Jon: 'Jon', Est: 'Est', Neh: 'Neh', Dn: 'Dn', Ez: 'Ez', Ex: 'Ex', Lv: 'Lv', Nm: 'Nm', Dt: 'Dt' };

// "1_Th 5,16-24." → "1 Tes 5, 16-24"; "Ps 67(66),2-3.5." → "Sal 67(66), 2-3. 5"
function limpiarCita(c) {
  return c.replace(/^(\d)?_?\s*([A-Za-z]+)\b/, (t, n, libro) => (n ? n + ' ' : '') + (LIBROS[libro] || libro)).replace(/\.\s*$/, '').replace(/,(?=\d)/g, ', ').replace(/\.(?=\d)/g, '. ').trim();
}

// Encabezado litúrgico para la voz: "Libro de Isaías" → "Lectura del libro de Isaías"
function encabezadoLiturgico(e, tipo) {
  e = e.replace(/\s*[\d,.\-–()a-z]*\d[\d,.\-–()a-z]*\.?\s*$/i, '').trim(); // quita la cita final
  if (!e) return '';
  if (tipo === 'evangelio') return 'Lectura del santo Evangelio ' + e.replace(/^Evangelio\s*/i, '').replace(/San /, 'san ');
  if (/^Libro/i.test(e)) return 'Lectura del ' + e.charAt(0).toLowerCase() + e.slice(1);
  if (/^(Carta|Primera carta|Segunda carta|Tercera carta)/i.test(e)) return 'Lectura de la ' + e.toLowerCase().replace(/\b(pablo|pedro|juan|santiago|judas|romanos|corintios|gálatas|efesios|filipenses|colosenses|tesalonicenses|timoteo|tito|filemón|hebreos)\b/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
  if (/^Hechos/i.test(e)) return 'Lectura de los ' + e;
  if (/^(Apocalipsis|Cantar)/i.test(e)) return 'Lectura del libro del ' + e;
  return 'Lectura: ' + e;
}

async function feed(fecha, type, content) {
  const url = `https://feed.evangelizo.org/v2/reader.php?date=${fecha.replace(/-/g, '')}&type=${type}&lang=SP${content ? '&content=' + content : ''}`;
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'evangelio-diario/1.0' } });
      if (r.ok) return limpiar(await r.text());
    } catch (e) { if (intento === 3) throw e; }
    await new Promise((s) => setTimeout(s, 2000 * intento));
  }
  return '';
}

function respuestaSalmo(texto) {
  const m = texto.match(/R\/?\.?\s*[:.]?\s*([^\n]+)/);
  return m ? m[1].replace(/^\(?[\d.,\s]*\)?/, '').trim() : '';
}

async function desdeEvangelizo(fecha) {
  const titulo = await feed(fecha, 'liturgic_t');
  const lecturas = []; let traduccion = '';
  for (const tipo of ['primera', 'salmo', 'segunda', 'evangelio']) {
    const crudo = await feed(fecha, 'reading', CODIGOS[tipo]);
    const { texto, traduccion: tr } = sinPie(crudo);
    if (tr) traduccion = tr;
    if (!texto || texto.split(/\s+/).length < 5) continue; // p. ej. días sin segunda lectura
    const encabezado = encabezadoLiturgico(await feed(fecha, 'reading_lt', CODIGOS[tipo]), tipo);
    const cita = limpiarCita(await feed(fecha, 'reading_st', CODIGOS[tipo]));
    const l = { tipo, nombre: NOMBRES[tipo], encabezado, cita, texto };
    if (tipo === 'salmo') l.respuesta = respuestaSalmo(texto);
    lecturas.push(l);
  }
  if (!lecturas.find((l) => l.tipo === 'evangelio')) throw new Error('Evangelizo no devolvió el evangelio para ' + fecha);
  return { fecha, titulo, lecturas, fuente: 'evangelizo.org', traduccion };
}

async function obtenerLecturas(fecha, raiz) {
  const manual = path.join(raiz, 'lecturas', fecha + '.json');
  if (fs.existsSync(manual)) {
    const datos = JSON.parse(fs.readFileSync(manual, 'utf8'));
    datos.lecturas.forEach((l) => { l.nombre ||= NOMBRES[l.tipo]; if (l.tipo === 'salmo') l.respuesta ||= respuestaSalmo(l.texto); });
    return { fecha, fuente: 'manual', ...datos };
  }
  return desdeEvangelizo(fecha);
}

// Frase clave para historias y miniaturas: una frase de Jesús (entre « ») de 6 a 30 palabras, o la última oración.
function fraseClave(evangelio) {
  const t = evangelio.texto.replace(/\n/g, ' ');
  const citas = [...t.matchAll(/[«“"]([^»”"]{20,260})[»”"]/g)].map((m) => m[1].trim())
    .flatMap((c) => c.split(/(?<=[.!?])\s+/)).filter((c) => { const n = c.split(/\s+/).length; return n >= 6 && n <= 30; });
  if (citas.length) return citas.sort((a, b) => b.length - a.length)[0];
  const oraciones = t.split(/(?<=[.!?])\s+/).filter((o) => o.split(/\s+/).length >= 6);
  return oraciones[oraciones.length - 1] || t.slice(0, 160);
}

module.exports = { obtenerLecturas, fraseClave, NOMBRES, limpiar, sinPie, limpiarCita, encabezadoLiturgico };
