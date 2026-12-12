// Descripciones (captions) y títulos para cada red.
function crearTextos(ctx) {
  const { datos, frase, fechaTxt, config, reflexion } = ctx;
  const ev = datos.lecturas.find((l) => l.tipo === 'evangelio');
  const refs = datos.lecturas.map((l) => `• ${l.nombre}: ${l.cita}`).join('\n');
  const tags = (config.hashtags || []).join(' ');
  const fuente = datos.fuente === 'manual' ? (config.fuenteManual || '')
    : `Texto bíblico: ${datos.traduccion || 'Biblia'} (vía ${datos.fuente})`;
  const Fecha = fechaTxt;
  const medita = reflexion.propia
    ? `✍️ Reflexión:\n${reflexion.texto.length > 900 ? reflexion.texto.slice(0, 900).replace(/\s\S*$/, '') + '…' : reflexion.texto}`
    : `💭 Para meditar: ${reflexion.texto}\nCuéntanos en los comentarios 👇`;
  const descripcion = `📖 ${datos.titulo}\n🗓️ ${Fecha}\n\n«${frase}» (${ev.cita})\n\n${medita}\n\n${refs}\n\n${config.llamado || ''}\n\n${fuente}\n${tags}`.replace(/\n{3,}/g, '\n\n').trim();
  return {
    descripcion,
    tituloEvangelio: `Evangelio de hoy ${ctx.fecha.split('-').reverse().join('/')} · ${ev.cita} #shorts`.slice(0, 100),
    tituloLecturas: `Lecturas de la Misa de hoy · ${Fecha} · ${datos.titulo}`.slice(0, 100),
    tiktok: `Evangelio de hoy ${ev.cita} · ${datos.titulo}\n«${frase}»\n${reflexion.propia ? '' : '💭 ' + reflexion.texto + '\n'}${tags}`.slice(0, 2200),
  };
}
module.exports = { crearTextos };
