// Arma videos verticales (1080x1920) con tarjetas de texto sincronizadas con la voz.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const P = require('./plantillas');
const { prepararVoz, textoParaLeer } = require('./audio');

const W = 1080, H = 1920;
const palabras = (t) => t.split(/\s+/).filter(Boolean).length;

// Genera imágenes + audio de una lectura y devuelve los "planos" con su duración.
async function seccionVideo(ctx, l, dirTmp) {
  const { render, raiz, fecha, paleta, fechaTxt, config, datos } = ctx;
  const cuenta = config.cuentaVideo || ctx.cuenta; // en videos (TikTok/Reels/Shorts) se muestra el usuario de TikTok
  const voz = prepararVoz(raiz, fecha, l, dirTmp, config);
  const tarjeta = await render.png(P.seccion({ W, H, paleta, l, fechaTxt }), W, H, path.join(dirTmp, `v-${l.tipo}-00.png`));
  const pags = l.tipo === 'reflexion' && !l.propia
    ? [{ archivo: await render.png(P.frase({ W, H, paleta, texto: l.texto, cita: '', cuenta, fechaTxt, etiqueta: 'Para meditar', comillas: false }), W, H, path.join(dirTmp, 'v-meditar.png')), texto: l.texto }]
    : await render.paginas(P.lectura({ W, H, paleta, l, cuenta, fuente: datos.fuente, tamTexto: 50 }), W, H, l.texto, path.join(dirTmp, `v-${l.tipo}`));
  // La duración de cada plano es proporcional a las palabras que se leen en él.
  const pesoTarjeta = Math.max(palabras(textoParaLeer(l)) - palabras(l.texto), 6);
  const pesos = [pesoTarjeta, ...pags.map((p) => palabras(p.texto))];
  const total = pesos.reduce((a, b) => a + b, 0);
  const planos = [tarjeta, ...pags.map((p) => p.archivo)].map((archivo, i) => ({ archivo, seg: (voz.segundos * pesos[i]) / total }));
  return { planos, audio: voz.archivo, origen: voz.origen };
}

function montar(secciones, salida, dirTmp, musica) {
  const lista = path.join(dirTmp, path.basename(salida) + '.txt');
  const planos = secciones.flatMap((s) => s.planos);
  fs.writeFileSync(lista, planos.map((p) => `file '${p.archivo}'\nduration ${p.seg.toFixed(3)}`).join('\n') + `\nfile '${planos.at(-1).archivo}'\n`);
  const audios = secciones.map((s) => s.audio);
  const args = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista];
  audios.forEach((a) => args.push('-i', a));
  let filtro = `${audios.map((_, i) => `[${i + 1}:a]`).join('')}concat=n=${audios.length}:v=0:a=1[voz]`;
  let mapa = '[voz]';
  if (musica && fs.existsSync(musica)) {
    args.push('-stream_loop', '-1', '-i', musica);
    filtro += `;[${audios.length + 1}:a]volume=0.12[m];[voz][m]amix=inputs=2:duration=first:dropout_transition=0[mez]`;
    mapa = '[mez]';
  }
  args.push('-filter_complex', filtro, '-map', '0:v', '-map', mapa,
    '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-tune', 'stillimage',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', salida);
  execFileSync('ffmpeg', args);
  return salida;
}

async function crearVideos(ctx, dirSalida) {
  const dirTmp = path.join(dirSalida, '.tmp-video');
  fs.mkdirSync(dirTmp, { recursive: true });
  const secciones = {};
  for (const l of [...ctx.datos.lecturas, ctx.reflexion]) secciones[l.tipo] = await seccionVideo(ctx, l, dirTmp);
  const musica = path.join(ctx.raiz, 'recursos', 'musica.mp3');
  const evangelio = montar([secciones.evangelio, secciones.reflexion], path.join(dirSalida, 'evangelio.mp4'), dirTmp, musica);
  const lecturas = montar([...ctx.datos.lecturas.map((l) => secciones[l.tipo]), secciones.reflexion], path.join(dirSalida, 'lecturas.mp4'), dirTmp, musica);
  const origenes = Object.fromEntries(Object.entries(secciones).map(([k, v]) => [k, v.origen]));
  if (!ctx.config.conservarTemporales) fs.rmSync(dirTmp, { recursive: true, force: true });
  return { evangelio, lecturas, origenes };
}

module.exports = { crearVideos };
