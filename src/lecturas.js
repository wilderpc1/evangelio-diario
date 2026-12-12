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

// "Is 7,10-14.8,10." → "Is 7, 10-14. 8, 10"; "Ps" → "Sal"
function limpiarCita(c) {
  return c.replace(/^Ps\b/, 'Sal').replace(/\.\s*$/, '').replace(/,(?=\d)/g, ', ').replace(/\.(?=\d)/g, '. ').trim();
}

// Encabezado litúrgico para la voz: "Libro de Isaías" → "Lectura del libro de Isaías"
function encabezadoLiturgico(e, tipo) {
  e = e.replace(/\s*[\d,.\-–()a-z]*\d[\d,.\-–()a-z]*\.?\s*$/i, '').trim(); // quita la cita final
  if (!e) return '';
  if (tipo === 'evangelio') return 'Lectura del santo Evangelio ' + e.replace(/^Evangelio\s*/i, '').replace(/San /, 'san ');
  if (/^Libro/i.test(e)) return 'Lectura del ' + e.charAt(0).toLowerCase() + e.slice(1);
  if (/^(Carta|Primera carta|Segunda carta|Tercera carta)/i.test(e)) return 'Lectura de la ' + (e.charAt(0).toLowerCase() + e.slice(1)).replace(/\bSan /g, 'san ');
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
