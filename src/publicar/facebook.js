// Página de Facebook: álbum con el carrusel y video del evangelio.
const { pedir, form } = require('./http');
const V = process.env.META_API_VERSION || 'v23.0';
const G = `https://graph.facebook.com/${V}`;

module.exports = {
  requiere: ['META_TOKEN', 'FB_PAGE_ID', 'URL_PUBLICA'],
  async publicar({ resumen, config, url }) {
    const op = config.publicar.facebook;
    const pagina = process.env.FB_PAGE_ID;
    const token = process.env.FB_PAGE_TOKEN || process.env.META_TOKEN;
    const a = resumen.archivos;
    if (op.carrusel) {
      const ids = [];
      for (const img of a.carrusel) {
        const { json } = await pedir(`${G}/${pagina}/photos`, { method: 'POST', body: form({ url: url(img), published: 'false', access_token: token }) });
        ids.push(json.id);
      }
      const adjuntos = Object.fromEntries(ids.map((id, i) => [`attached_media[${i}]`, JSON.stringify({ media_fbid: id })]));
      await pedir(`${G}/${pagina}/feed`, { method: 'POST', body: form({ message: resumen.textos.descripcion, ...adjuntos, access_token: token }) });
    }
    if (op.video) {
      await pedir(`https://graph-video.facebook.com/${V}/${pagina}/videos`, { method: 'POST',
        body: form({ file_url: url(a.lecturas), title: resumen.textos.tituloLecturas, description: resumen.textos.descripcion, access_token: token }) });
    }
  },
};
