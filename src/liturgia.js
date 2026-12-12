// Calcula tiempo litúrgico, ciclo y color para una fecha (calendario romano, ajustes para Perú).
const DIA = 86400000;
const d = (y, m, day) => new Date(Date.UTC(y, m - 1, day));
const iso = (f) => f.toISOString().slice(0, 10);

function pascua(y) { // Computus (algoritmo de Meeus/Jones/Butcher)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return d(y, mes, dia);
}
function inicioAdviento(y) { // 4 domingos antes de Navidad
  const nav = d(y, 12, 25);
  const domAntes = new Date(nav - ((nav.getUTCDay() || 7) * DIA));
  return new Date(domAntes - 21 * DIA);
}
function bautismo(y) { // Epifanía trasladada al domingo entre el 2 y el 8 de enero
  const ene2 = d(y, 1, 2);
  const epif = new Date(+ene2 + ((7 - ene2.getUTCDay()) % 7) * DIA);
  return epif.getUTCDate() >= 7 ? new Date(+epif + DIA) : new Date(+epif + 7 * DIA);
}

function tiempo(f) {
  const y = f.getUTCFullYear(), p = pascua(y);
  const ceniza = new Date(p - 46 * DIA), jueves = new Date(p - 3 * DIA), pentecostes = new Date(+p + 49 * DIA);
  if (f >= inicioAdviento(y) && f < d(y, 12, 25)) return 'adviento';
  if (f >= d(y, 12, 25) || f <= bautismo(y)) return 'navidad';
  if (f >= ceniza && f < jueves) return 'cuaresma';
  if (f >= jueves && f < p) return 'triduo';
  if (f >= p && f <= pentecostes) return 'pascua';
  return 'ordinario';
}

function ciclo(f) {
  const y = f.getUTCFullYear();
  const fin = f >= inicioAdviento(y) ? y + 1 : y; // año en que termina el año litúrgico
  return { dominical: { 1: 'A', 2: 'B', 0: 'C' }[fin % 3], ferial: fin % 2 ? 'I' : 'II' };
}

const COLORES = {
  morado: { fondo: '#3b1f4a', acento: '#c9a5e0', nombre: 'Morado' },
  blanco: { fondo: '#f6f1e6', acento: '#b08d3c', nombre: 'Blanco', claro: true },
  verde: { fondo: '#1f3d2b', acento: '#d8c27a', nombre: 'Verde' },
  rojo: { fondo: '#5c1515', acento: '#f0c879', nombre: 'Rojo' },
  rosa: { fondo: '#a35a7a', acento: '#fbe3ec', nombre: 'Rosa' },
};

// Color según el título de la celebración (en español) y el tiempo litúrgico.
function color(titulo, t) {
  const s = (titulo || '').toLowerCase();
  const fiesta = /solemnidad|fiesta/.test(s);
  if (/pentecost[eé]s|ramos|pasi[oó]n|viernes santo|m[aá]rtir|ap[oó]stol|santa cruz|inocentes/.test(s)
      && !/juan,? ap[oó]stol y evangelista/.test(s)) return 'rojo';
  if (/difuntos/.test(s)) return 'morado';
  if (/(iii|3).{0,4}domingo de adviento|domingo (iii|3).{0,5}adviento|gaudete|(iv|4).{0,4}domingo de cuaresma|domingo (iv|4).{0,5}cuaresma|laetare/.test(s)) return 'rosa';
  const santo = /\b(san|santa|santo|santos|beat[oa]|virgen|mar[ií]a|nuestra se[nñ]ora|inmaculada|sagrad[oa]|cristo rey|trinidad|corpus|ascensi[oó]n|epifan[ií]a|bautismo del se[nñ]or|transfiguraci[oó]n|presentaci[oó]n|anunciaci[oó]n|navidad|todos los santos)\b/.test(s);
  if (t === 'cuaresma' && !fiesta) return 'morado';
  if (santo && !/feria|semana/.test(s)) return 'blanco';
  return { adviento: 'morado', cuaresma: 'morado', triduo: 'blanco', navidad: 'blanco', pascua: 'blanco', ordinario: 'verde' }[t];
}

function infoLiturgica(fechaISO, titulo, ajuste = {}) {
  const f = new Date(fechaISO + 'T00:00:00Z');
  const t = tiempo(f), c = ciclo(f);
  const nombreColor = ajuste.color || color(titulo, t);
  return { fecha: fechaISO, tiempo: t, ciclo: c, color: nombreColor, paleta: COLORES[nombreColor], domingo: f.getUTCDay() === 0 };
}

function hoyEnLima(offsetDias = 0) {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  return iso(new Date(+new Date(s + 'T00:00:00Z') + offsetDias * DIA));
}

function fechaLarga(fechaISO) {
  return new Intl.DateTimeFormat('es-PE', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(fechaISO + 'T00:00:00Z')).replace(/^./, (c) => c.toUpperCase());
}

module.exports = { infoLiturgica, hoyEnLima, fechaLarga, pascua, tiempo, ciclo, COLORES };
