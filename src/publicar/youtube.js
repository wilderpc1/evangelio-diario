// YouTube Data API v3: sube el evangelio (Short) y las lecturas completas.
const fs = require('fs');
const { pedir, form } = require('./http');

async function token() {
  const { json } = await pedir('https://oauth2.googleapis.com/token', { method: 'POST', body: form({
    client_id: process.env.YT_CLIENT_ID, client_secret: process.env.YT_CLIENT_SECRET,
    refresh_token: process.env.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }) });
  return json.access_token;
}

async function subir(acceso, ruta, titulo, descripcion, privacidad) {
  const meta = { snippet: { title: titulo, description: descripcion, categoryId: '29', defaultLanguage: 'es', tags: ['evangelio', 'evangelio de hoy', 'lecturas de hoy', 'católico'] },
    status: { privacyStatus: privacidad, selfDeclaredMadeForKids: false } };
  const tam = fs.statSync(ruta).size;
  const { headers } = await pedir('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', headers: { Authorization: `Bearer ${acceso}`, 'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(tam), 'X-Upload-Content-Type': 'video/mp4' }, body: JSON.stringify(meta) });
  const { json } = await pedir(headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(tam) }, body: fs.readFileSync(ruta) });
  console.log(`   https://youtu.be/${json.id}`);
}

module.exports = {
  requiere: ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'],
  async publicar({ resumen, config, archivo }) {
    const op = config.publicar.youtube; const acceso = await token(); const t = resumen.textos;
    if (op.evangelio) await subir(acceso, archivo(resumen.archivos.evangelio), t.tituloEvangelio, t.descripcion, op.privacidad);
    if (op.lecturas) await subir(acceso, archivo(resumen.archivos.lecturas), t.tituloLecturas, t.descripcion, op.privacidad);
  },
};
