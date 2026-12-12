#!/usr/bin/env node
// Uso: node src/index.js [--fecha=AAAA-MM-DD | --manana] [--publicar] [--solo=instagram,youtube,...]
const fs = require('fs');
const path = require('path');
const { obtenerLecturas, fraseClave } = require('./lecturas');
const { infoLiturgica, hoyEnLima, fechaLarga } = require('./liturgia');
const { Render } = require('./render');
const { crearDisenos } = require('./disenos');
const { crearVideos } = require('./video');
const { crearTextos } = require('./textos');
const { publicarTodo } = require('./publicar');
const { cargarReflexion } = require('./reflexion');
const P = require('./plantillas');

const raiz = path.join(__dirname, '..');
// --nombre o --nombre=valor (coincidencia exacta: --solo no confunde a --solo-publicar)
const arg = (n) => { const a = process.argv.find((x) => x === `--${n}` || x.startsWith(`--${n}=`)); return a ? (a.split('=')[1] ?? true) : undefined; };

(async () => {
  const fecha = arg('fecha') || hoyEnLima(arg('manana') ? 1 : 0);
  const config = JSON.parse(fs.readFileSync(path.join(raiz, 'config.json'), 'utf8'));
  if (arg('solo-publicar')) { // publica lo ya generado (lo usa GitHub Actions después de subir los archivos a Pages)
    const dir = path.join(raiz, 'salida', fecha);
    const resumen = JSON.parse(fs.readFileSync(path.join(dir, 'publicacion.json'), 'utf8'));
    const solo = typeof arg('solo') === 'string' ? arg('solo').split(',') : null;
    if (await publicarTodo(resumen, dir, config, solo)) process.exitCode = 1;
    return;
  }
  const ajustes = JSON.parse(fs.readFileSync(path.join(raiz, 'ajustes.json'), 'utf8'))[fecha] || {};
  console.log(`📅 ${fecha}`);

  const datos = await obtenerLecturas(fecha, raiz);
  if (ajustes.titulo) datos.titulo = ajustes.titulo;
  datos.titulo ||= 'Lecturas del día';
  const info = infoLiturgica(fecha, datos.titulo, ajustes);
  const evangelio = datos.lecturas.find((l) => l.tipo === 'evangelio');
  const ctx = { raiz, fecha, config, datos, info, paleta: info.paleta, cuenta: config.cuenta, fechaTxt: fechaLarga(fecha),
    frase: ajustes.frase || fraseClave(evangelio), reflexion: cargarReflexion(raiz, fecha) };
  const recurso = (...n) => n.map((x) => path.join(raiz, 'recursos', x)).find((f) => fs.existsSync(f)) || null;
  P.configurar({ logo: recurso('logo.png', 'logo.jpg', 'logo.svg'), fondo: recurso('fondo.jpg', 'fondo.png', 'fondo.webp') });
  datos.lecturas.forEach((l) => console.log(`   · ${l.nombre}: ${l.cita} — ${l.encabezado || ''} (${l.texto.split(/\s+/).length} palabras)`));
  console.log(`   · Frase del día: «${ctx.frase}»`);
  console.log(`⛪ ${datos.titulo} · color ${info.color} · ciclo ${info.ciclo.dominical}/${info.ciclo.ferial} · fuente ${datos.fuente} · ${ctx.reflexion.propia ? 'reflexión propia' : 'pregunta para meditar'}`);

  const dirSalida = path.join(raiz, 'salida', fecha);
  fs.rmSync(dirSalida, { recursive: true, force: true });
  fs.mkdirSync(dirSalida, { recursive: true });

  ctx.render = await new Render().abrir();
  let disenos, videos;
  try {
    disenos = await crearDisenos(ctx, dirSalida);
    console.log(`🖼️  ${disenos.carrusel.length} imágenes de carrusel + historia`);
    videos = await crearVideos(ctx, dirSalida);
    console.log(`🎬 videos listos (voz: ${JSON.stringify(videos.origenes)})`);
  } finally { await ctx.render.cerrar(); }

  const textos = crearTextos(ctx);
  const rel = (f) => path.relative(dirSalida, f);
  const resumen = { fecha, titulo: datos.titulo, color: info.color, frase: ctx.frase, textos,
    archivos: { carrusel: disenos.carrusel.map(rel), historia: rel(disenos.historia), evangelio: rel(videos.evangelio), lecturas: rel(videos.lecturas) } };
  fs.writeFileSync(path.join(dirSalida, 'publicacion.json'), JSON.stringify(resumen, null, 2));
  fs.writeFileSync(path.join(dirSalida, 'descripcion.txt'), textos.descripcion);
  console.log(`✅ Archivos en salida/${fecha}/`);

  if (arg('publicar')) {
    const solo = typeof arg('solo') === 'string' ? arg('solo').split(',') : null;
    const errores = await publicarTodo(resumen, dirSalida, config, solo);
    if (errores) process.exitCode = 1;
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
