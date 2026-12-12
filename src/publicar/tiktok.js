// TikTok Content Posting API: envía el video a tu bandeja/borradores de TikTok (scope video.upload).
// Abres la notificación en la app, pegas el texto y publicas. La publicación directa exige la auditoría de TikTok.
const fs = require('fs');
const { pedir, form } = require('./http');

module.exports = {
  requiere: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REFRESH_TOKEN'],
  async publicar({ resumen, archivo }) {
    const { json: tk } = await pedir('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ client_key: process.env.TIKTOK_CLIENT_KEY, client_secret: process.env.TIKTOK_CLIENT_SECRET,
        grant_type: 'refresh_token', refresh_token: process.env.TIKTOK_REFRESH_TOKEN }) });
    const ruta = archivo(resumen.archivos.evangelio); const tam = fs.statSync(ruta).size;
    const { json } = await pedir('https://open.tiktokapis.com/v2/post/publish/inbox/video/init/', { method: 'POST',
      headers: { Authorization: `Bearer ${tk.access_token}`, 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ source_info: { source: 'FILE_UPLOAD', video_size: tam, chunk_size: tam, total_chunk_count: 1 } }) });
    await pedir(json.data.upload_url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(tam),
      'Content-Range': `bytes 0-${tam - 1}/${tam}` }, body: fs.readFileSync(ruta) });
  },
};
