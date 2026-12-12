// Publica en cada red configurada. Cada red se salta si faltan sus credenciales (secrets).
// URL_PUBLICA: dirección donde quedaron publicados los archivos (GitHub Pages); Instagram y Facebook la necesitan.
const path = require('path');
const redes = {
  telegram: require('./telegram'),
  instagram: require('./instagram'),
  facebook: require('./facebook'),
  youtube: require('./youtube'),
  tiktok: require('./tiktok'),
};

async function publicarTodo(resumen, dir, config, solo) {
  const base = (process.env.URL_PUBLICA || '').replace(/\/$/, '');
  const ctx = {
    resumen, config, dir,
    archivo: (rel) => path.join(dir, rel),
    url: (rel) => `${base}/${resumen.fecha}/${rel}`,
    tieneUrl: !!base,
  };
  let errores = 0;
  for (const [nombre, red] of Object.entries(redes)) {
    if (solo && !solo.includes(nombre)) continue;
    if (!config.publicar?.[nombre]) continue;
    const falta = red.requiere.filter((v) => !process.env[v]);
    if (falta.length) { console.log(`⏭️  ${nombre}: sin configurar (${falta.join(', ')})`); continue; }
    try { console.log(`📤 ${nombre}…`); await red.publicar(ctx); console.log(`   ✔ ${nombre} publicado`); }
    catch (e) { errores++; console.error(`   ✖ ${nombre}: ${e.message}`); }
  }
  return errores;
}
module.exports = { publicarTodo };
