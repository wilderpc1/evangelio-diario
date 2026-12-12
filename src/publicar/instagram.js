// Instagram Graph API (cuenta profesional vinculada a una página de Facebook).
const { pedir, esperar, form } = require('./http');
const V = process.env.META_API_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${V}`;

async function crear(campos) {
  const { json } = await pedir(`${G}/${process.env.IG_USER_ID}/media`, { method: 'POST', body: form({ ...campos, access_token: process.env.META_TOKEN }) });
  return json.id;
}
async function listo(id) {
  for (let i = 0; i < 60; i++) {
    const { json } = await pedir(`${G}/${id}?fields=status_code&access_token=${process.env.META_TOKEN}`);
    if (json.status_code === 'FINISHED') return;
    if (json.status_code === 'ERROR') throw new Error('Instagram no pudo procesar el archivo');
    await esperar(10000);
  }
  throw new Error('Instagram tardó demasiado en procesar');
}
async function publicarContenedor(id) {
  await listo(id);
  await pedir(`${G}/${process.env.IG_USER_ID}/media_publish`, { method: 'POST', body: form({ creation_id: id, access_token: process.env.META_TOKEN }) });
}

module.exports = {
  requiere: ['META_TOKEN', 'IG_USER_ID', 'URL_PUBLICA'],
  async publicar({ resumen, config, url }) {
    const op = config.publicar.instagram;
    const a = resumen.archivos;
    if (op.carrusel) {
      const hijos = [];
      for (const img of a.carrusel) hijos.push(await crear({ image_url: url(img), is_carousel_item: 'true' }));
      await publicarContenedor(await crear({ media_type: 'CAROUSEL', children: hijos.join(','), caption: resumen.textos.descripcion }));
    }
    if (op.reel) await publicarContenedor(await crear({ media_type: 'REELS', video_url: url(a.evangelio), caption: resumen.textos.descripcion, share_to_feed: 'true' }));
    if (op.historia) await publicarContenedor(await crear({ media_type: 'STORIES', image_url: url(a.historia) }));
  },
};
