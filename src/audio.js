// Voz de cada lectura. Prioridad: 1) tu grabación  2) voz IA gratuita (edge-tts, voz peruana)  3) sin voz.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const EXT = ['mp3', 'm4a', 'wav', 'ogg', 'opus', 'aac', 'mp4'];
const CIERRE = { primera: 'Palabra de Dios.', segunda: 'Palabra de Dios.', evangelio: 'Palabra del Señor.', salmo: '', reflexion: '' };

function duracion(f) {
  return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
}

function buscarGrabacion(raiz, fecha, tipo) {
  for (const dir of [path.join(raiz, 'voz', fecha), path.join(raiz, 'voz')]) {
    for (const e of EXT) {
      for (const nombre of [`${tipo}.${e}`, `${fecha}-${tipo}.${e}`]) {
        const f = path.join(dir, nombre);
        if (fs.existsSync(f)) return f;
      }
    }
  }
  return null;
}

function textoParaLeer(l) {
  const cuerpo = l.texto.replace(/R\/?\.\s*/g, '').replace(/\s+/g, ' ');
  const inicio = l.tipo === 'salmo' ? 'Salmo responsorial.' : (l.encabezado || l.nombre) + '.';
  if (l.tipo === 'reflexion' && !l.propia) return `Para meditar. ${cuerpo} Que tengas un día bendecido.`;
  return `${inicio} ${cuerpo} ${CIERRE[l.tipo]}`.trim();
}

const normalizar = (entrada, salida) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', entrada,
  '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.8', '-ar', '44100', '-ac', '2', salida]);

function vozIA(texto, salida, voz) {
  const mp3 = salida.replace(/\.wav$/, '.tts.mp3');
  execFileSync('python3', ['-m', 'edge_tts', '--voice', voz, '--rate', '-8%', '--text', texto, '--write-media', mp3], { stdio: 'pipe', timeout: 180000 });
  return mp3;
}

// Devuelve { archivo, segundos, origen } en WAV normalizado.
function prepararVoz(raiz, fecha, l, dirTmp, config) {
  const salida = path.join(dirTmp, `voz-${l.tipo}.wav`);
  const propia = buscarGrabacion(raiz, fecha, l.tipo);
  let origen = 'grabacion';
  try {
    if (propia) normalizar(propia, salida);
    else if (config.vozIA !== false) { origen = 'ia'; normalizar(vozIA(textoParaLeer(l), salida, config.voz || 'es-PE-CamilaNeural'), salida); }
    else throw new Error('voz IA desactivada');
  } catch (e) {
    const detalle = (e.stderr?.toString() || e.message).trim().split('\n').pop().slice(0, 200);
    console.warn(`  ⚠ Sin voz para ${l.tipo} (${detalle}). Se usará música/silencio.`);
    origen = 'silencio';
    const seg = Math.max(8, textoParaLeer(l).split(/\s+/).length / 2.4);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', String(seg), salida]);
  }
  return { archivo: salida, segundos: duracion(salida), origen };
}

module.exports = { prepararVoz, textoParaLeer, duracion };
