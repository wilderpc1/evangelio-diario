// Plantillas HTML de los diseños. Todo se adapta al color litúrgico del día.
const path = require('path');
const F = path.join(__dirname, '..', 'node_modules', '@fontsource');
const url = (p) => 'file://' + path.join(F, p);
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const fuentes = `
@font-face{font-family:Titulo;font-weight:600;src:url(${url('cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2')})}
@font-face{font-family:Titulo;font-weight:700;src:url(${url('cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff2')})}
@font-face{font-family:Titulo;font-style:italic;font-weight:500;src:url(${url('cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2')})}
@font-face{font-family:Texto;font-weight:400;src:url(${url('lora/files/lora-latin-400-normal.woff2')})}
@font-face{font-family:Texto;font-weight:500;src:url(${url('lora/files/lora-latin-500-normal.woff2')})}
@font-face{font-family:Texto;font-style:italic;font-weight:400;src:url(${url('lora/files/lora-latin-400-italic.woff2')})}`;

// Recursos opcionales: recursos/logo.png y recursos/fondo.jpg (o .png)
const recursos = { logo: null, fondo: null };
function configurar(r) { Object.assign(recursos, r); }
const imgLogo = (alto) => `<img src="file://${recursos.logo}" style="height:${alto}px;max-width:70%;object-fit:contain;filter:drop-shadow(0 ${alto / 40}px ${alto / 15}px rgba(0,0,0,.35))">`;
// Logo grande si existe; si no, la cruz.
const marca = (c, s, alto) => (recursos.logo ? imgLogo(alto || s * 4.5) : cruz(c, s));
const pieCuenta = (cuenta, u) => recursos.logo
  ? `<span style="display:flex;align-items:center;gap:${12 * u}px">${imgLogo(58 * u)}${esc(cuenta)}</span>` : `<span>${esc(cuenta)}</span>`;

const cruz = (c, s = 44) => `<svg width="${s}" height="${s * 1.35}" viewBox="0 0 20 27"><path d="M8.5 0h3v7h7v3h-7v17h-3V10h-7V7h7z" fill="${c}"/></svg>`;

function base({ W, H, paleta }, cuerpo, extraCss = '') {
  const claro = paleta.claro;
  const tinta = claro ? '#2b2116' : '#f7f0e2';
  const suave = claro ? 'rgba(43,33,22,.62)' : 'rgba(247,240,226,.7)';
  const u = W / 1080; // unidad de escala
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fuentes}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:radial-gradient(ellipse at 50% 0%, ${claro ? '#fffdf7' : 'rgba(255,255,255,.10)'} 0%, transparent 60%), ${paleta.fondo}${recursos.fondo ? ` url(file://${recursos.fondo}) center/cover` : ''};
  background-blend-mode:normal,${claro ? 'soft-light' : 'multiply'};
  color:${tinta};font-family:Texto,serif;position:relative}
.marco{position:absolute;inset:${36 * u}px;border:${2 * u}px solid ${paleta.acento};opacity:.75;border-radius:${6 * u}px}
.marco:after{content:'';position:absolute;inset:${10 * u}px;border:${1 * u}px solid ${paleta.acento};opacity:.5}
.contenido{position:absolute;inset:${90 * u}px ${100 * u}px;display:flex;flex-direction:column}
.etiqueta{font-family:Texto;font-weight:500;letter-spacing:${6 * u}px;text-transform:uppercase;font-size:${26 * u}px;color:${paleta.acento}}
.titulo{font-family:Titulo;font-weight:700;line-height:1.05;color:${tinta}}
.cita{font-family:Titulo;font-style:italic;font-weight:500;color:${paleta.acento};font-size:${44 * u}px}
.suave{color:${suave}}
.pie{display:flex;justify-content:space-between;align-items:flex-end;font-size:${24 * u}px;color:${suave};margin-top:auto;padding-top:${20 * u}px}
.cuerpo{flex:1;overflow:hidden;position:relative}
.cuerpo p{margin-bottom:.55em;text-wrap:pretty;hyphens:auto}
.respuesta{font-family:Titulo;font-style:italic;font-weight:500;color:${paleta.acento}}
.filete{width:${120 * u}px;height:${2 * u}px;background:${paleta.acento};margin:${26 * u}px 0}
${extraCss}</style></head><body lang="es"><div class="marco"></div><div class="contenido">${cuerpo}</div></body></html>`;
}

function portada(o) {
  const { W, paleta, info, datos, cuenta, fechaTxt } = o; const u = W / 1080;
  const refs = datos.lecturas.map((l) => `<div style="display:flex;justify-content:space-between;border-bottom:1px solid ${paleta.acento}55;padding:${14 * u}px 0">
    <span>${esc(l.nombre)}</span><span class="cita" style="font-size:${36 * u}px">${esc(l.cita)}</span></div>`).join('');
  return base(o, `
    <div style="text-align:center">${marca(paleta.acento, 40 * u, 190 * u)}</div>
    <div class="etiqueta" style="text-align:center;margin-top:${20 * u}px">Lecturas de la Misa</div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center">
      <div class="suave" style="font-size:${34 * u}px">${esc(fechaTxt)}</div>
      <div class="titulo" style="font-size:${(datos.titulo.length > 60 ? 70 : 88) * u}px;margin:${30 * u}px 0">${esc(datos.titulo)}</div>
      <div class="suave" style="font-size:${28 * u}px">${info.tiempo === 'ordinario' ? 'Tiempo Ordinario' : 'Tiempo de ' + esc(nombreTiempo(info.tiempo))} · Ciclo ${info.ciclo.dominical} · Año ${info.ciclo.ferial} · Color ${paleta.nombre.toLowerCase()}</div>
    </div>
    <div style="font-size:${32 * u}px;margin-bottom:${30 * u}px">${refs}</div>
    <div class="pie"><span>${esc(cuenta)}</span><span>Desliza →</span></div>`);
}

// Página de lectura: el cuerpo se rellena después (paginación en el navegador).
function lectura(o) {
  const { W, l, cuenta, fuente, tamTexto = 40 } = o; const u = W / 1080;
  const resp = l.tipo === 'salmo' && l.respuesta
    ? `<div class="respuesta" style="font-size:${46 * u}px;margin-bottom:${24 * u}px">R. ${esc(l.respuesta)}</div>` : '';
  return base(o, `
    <div class="etiqueta">${esc(l.nombre)}</div>
    ${l.cita ? `<div class="cita" style="margin-top:${8 * u}px">${esc(l.cita)}</div>` : ''}
    <div class="filete"></div>
    ${resp}
    <div class="cuerpo" id="cuerpo" style="font-size:${tamTexto * u}px;line-height:1.5"></div>
    <div class="pie">${pieCuenta(cuenta, u)}<span id="pagina"></span><span>${esc(fuente === 'manual' ? '' : fuente)}</span></div>`);
}

function frase(o) {
  const { W, H, paleta, texto, cita, cuenta, fechaTxt, etiqueta = 'Evangelio del día', comillas = true } = o; const u = W / 1080;
  const tam = (texto.length > 180 ? 58 : texto.length > 110 ? 70 : 84) * (H > 1500 ? 1.3 : 1);
  return base(o, `
    <div class="etiqueta" style="text-align:center">${esc(etiqueta)}</div>
    <div class="suave" style="text-align:center;font-size:${28 * u}px;margin-top:${10 * u}px">${esc(fechaTxt)}</div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center">
      ${marca(paleta.acento, 38 * u, (H > 1500 ? 260 : 180) * u)}
      <div class="titulo" style="font-weight:600;font-size:${tam * u}px;margin:${40 * u}px 0;line-height:1.15">${comillas ? `«${esc(texto)}»` : esc(texto)}</div>
      ${cita ? `<div class="cita">${esc(cita)}</div>` : ''}
    </div>
    <div class="pie" style="justify-content:center"><span>${esc(cuenta)}</span></div>`);
}

function seccion(o) { // tarjeta de título para el video
  const { W, paleta, l, fechaTxt, titulo } = o; const u = W / 1080;
  return base(o, `
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center">
      ${marca(paleta.acento, 50 * u, 300 * u)}
      <div class="suave" style="font-size:${32 * u}px;margin-top:${40 * u}px">${esc(fechaTxt)}</div>
      <div class="titulo" style="font-size:${96 * u}px;margin:${30 * u}px 0">${esc(l ? l.nombre : titulo)}</div>
      ${l && l.tipo !== 'reflexion' ? `<div class="cita" style="font-size:${56 * u}px">${esc(l.cita)}</div>
      <div class="suave" style="font-size:${32 * u}px;margin-top:${30 * u}px;font-style:italic">${esc(l.encabezado)}</div>` : ''}
    </div>`);
}

const nombreTiempo = (t) => ({ adviento: 'Adviento', navidad: 'Navidad', cuaresma: 'Cuaresma', triduo: 'Triduo Pascual', pascua: 'Pascua', ordinario: 'Ordinario' }[t]);

module.exports = { configurar, portada, lectura, frase, seccion, nombreTiempo };
