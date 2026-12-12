// Carrusel 4:5 (Instagram/Facebook) e historia 9:16.
const fs = require('fs');
const path = require('path');
const P = require('./plantillas');

async function crearDisenos(ctx, dirSalida) {
  const { render, paleta, info, datos, cuenta, fechaTxt, frase, reflexion } = ctx;
  const dir = path.join(dirSalida, 'carrusel');
  fs.mkdirSync(dir, { recursive: true });
  const W = 1080, H = 1350;
  const grupos = { portada: [], frase: [], reflexion: [] };
  grupos.portada.push(await render.png(P.portada({ W, H, paleta, info, datos, cuenta, fechaTxt }), W, H, path.join(dir, '00-portada.jpg')));
  let n = 1;
  for (const l of datos.lecturas) {
    const pags = await render.paginas(P.lectura({ W, H, paleta, l, cuenta, fuente: datos.fuente }), W, H, l.texto, path.join(dir, `${n++}0-${l.tipo}`), 'jpg');
    grupos[l.tipo] = pags.map((p) => p.archivo);
  }
  const evangelio = datos.lecturas.find((l) => l.tipo === 'evangelio');
  grupos.frase.push(await render.png(P.frase({ W, H, paleta, texto: frase, cita: evangelio.cita, cuenta, fechaTxt }), W, H, path.join(dir, '90-frase.jpg')));
  // Reflexión propia (paginada) o pregunta "Para meditar".
  if (reflexion.propia) {
    grupos.reflexion = (await render.paginas(P.lectura({ W, H, paleta, l: reflexion, cuenta, fuente: '' }), W, H, reflexion.texto, path.join(dir, '95-reflexion'), 'jpg')).map((p) => p.archivo);
  } else {
    grupos.reflexion.push(await render.png(P.frase({ W, H, paleta, texto: reflexion.texto, cita: '', cuenta, fechaTxt, etiqueta: 'Para meditar', comillas: false }), W, H, path.join(dir, '95-meditar.jpg')));
  }
  const historia = await render.png(P.frase({ W, H: 1920, paleta, texto: frase, cita: evangelio.cita, cuenta, fechaTxt }), W, 1920, path.join(dirSalida, 'historia.jpg'));

  // Instagram admite 20 imágenes por carrusel: si sobran, se recortan primero la 2ª y la 1ª lectura.
  const orden = ['portada', 'primera', 'salmo', 'segunda', 'evangelio', 'frase', 'reflexion'];
  const recorte = ['segunda', 'primera'];
  const cuenta_ = () => orden.reduce((a, k) => a + (grupos[k]?.length || 0), 0);
  for (const k of recorte) while (cuenta_() > 20 && grupos[k]?.length > 1) grupos[k].pop();
  const carrusel = orden.flatMap((k) => grupos[k] || []);
  return { carrusel, historia };
}
module.exports = { crearDisenos };
