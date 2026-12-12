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
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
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
  const lecturas = [];
  for (const tipo of ['primera', 'salmo', 'segunda', 'evangelio']) {
    const texto = await feed(fecha, 'reading', CODIGOS[tipo]);
    if (!texto) continue;
    const encabezado = await feed(fecha, 'reading_lt', CODIGOS[tipo]);
    const cita = await feed(fecha, 'reading_st', CODIGOS[tipo]);
    const l = { tipo, nombre: NOMBRES[tipo], encabezado, cita, texto };
    if (tipo === 'salmo') l.respuesta = respuestaSalmo(texto);
    lecturas.push(l);
  }
  if (!lecturas.find((l) => l.tipo === 'evangelio')) throw new Error('Evangelizo no devolvió el evangelio para ' + fecha);
  return { fecha, titulo, lecturas, fuente: 'evangelizo.org' };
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

module.exports = { obtenerLecturas, fraseClave, NOMBRES };
