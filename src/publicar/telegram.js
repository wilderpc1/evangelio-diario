// Te envía al celular los videos y textos: sirve para revisar y para subir a mano donde haga falta (p. ej. TikTok).
const fs = require('fs');
const { pedir } = require('./http');

async function enviar(metodo, campos, archivo) {
  const fd = new FormData();
  fd.append('chat_id', process.env.TELEGRAM_CHAT_ID);
  for (const [k, v] of Object.entries(campos)) fd.append(k, v);
  if (archivo) fd.append(archivo.campo, new Blob([fs.readFileSync(archivo.ruta)]), archivo.nombre);
  return pedir(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/${metodo}`, { method: 'POST', body: fd });
}

module.exports = {
  requiere: ['TELEGRAM_TOKEN', 'TELEGRAM_CHAT_ID'],
  async publicar({ resumen, archivo }) {
    const a = resumen.archivos;
    await enviar('sendMessage', { text: `📅 ${resumen.fecha} — ${resumen.titulo}\nColor: ${resumen.color}\n\n${resumen.textos.descripcion}`.slice(0, 4000) });
    if (fs.statSync(archivo(a.evangelio)).size < 49e6)
      await enviar('sendVideo', { caption: resumen.textos.tiktok.slice(0, 1000), supports_streaming: 'true' }, { campo: 'video', ruta: archivo(a.evangelio), nombre: 'evangelio.mp4' });
    await enviar('sendPhoto', { caption: 'Historia del día' }, { campo: 'photo', ruta: archivo(a.historia), nombre: 'historia.png' });
  },
};
