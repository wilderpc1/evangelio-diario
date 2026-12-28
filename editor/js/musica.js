// Música original creada en el dispositivo a partir de acordes y ritmos: no usa grabaciones de terceros.
export const PISTAS = { animada: 'Animada', tranquila: 'Tranquila', epica: 'Épica', urbana: 'Urbana', tecnologica: 'Tecnológica' };
const D = {
  animada: { bpm: 118, acordes: [[60, 64, 67], [67, 71, 74], [57, 60, 64], [65, 69, 72]], onda: 'triangle', bombo: [0, 4, 8, 12], caja: [4, 12], plato: 2, arpegio: 2 },
  tranquila: { bpm: 76, acordes: [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 65]], onda: 'sine', bombo: [], caja: [], plato: 0, arpegio: 4 },
  epica: { bpm: 92, acordes: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], onda: 'sawtooth', bombo: [0, 6, 8, 14], caja: [12], plato: 0, arpegio: 2 },
  urbana: { bpm: 88, acordes: [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71]], onda: 'triangle', bombo: [0, 7, 10], caja: [4, 12], plato: 2, arpegio: 0 },
  tecnologica: { bpm: 124, acordes: [[57, 60, 64], [57, 62, 65], [53, 57, 60], [55, 59, 62]], onda: 'square', bombo: [0, 4, 8, 12], caja: [12], plato: 4, arpegio: 1 },
};
const hz = (n) => 440 * 2 ** ((n - 69) / 12), listas = {};
export function crearMusica(id) { return (listas[id] ||= componer(D[id])); }
async function componer(d) {
  const sr = 44100, paso = 15 / d.bpm, vuelta = paso * 64, n = Math.round(vuelta * sr), o = new OfflineAudioContext(2, n * 2, sr);
  const mezcla = o.createDynamicsCompressor(); mezcla.connect(o.destination);
  const ruido = o.createBuffer(1, sr, sr), r = ruido.getChannelData(0); let x = 7; for (let i = 0; i < sr; i++) { x = (x * 16807) % 2147483647; r[i] = (x / 1073741823.5) - 1; }
  const nota = (f, t, dur, vol, onda, corte = 2400, ataque = 0.01) => {
    const s = o.createOscillator(), g = o.createGain(), l = o.createBiquadFilter(); s.type = onda; s.frequency.value = f; l.frequency.value = corte;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(l).connect(g).connect(mezcla); s.start(t); s.stop(t + dur + 0.02);
  };
  const golpe = (t, dur, vol, tipo, f) => { const s = o.createBufferSource(), g = o.createGain(), l = o.createBiquadFilter(); s.buffer = ruido; l.type = tipo; l.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(l).connect(g).connect(mezcla); s.start(t, 0, dur); };
  for (let v = 0; v < 2; v++) for (let c = 0; c < 4; c++) for (let p = 0; p < 16; p++) {
    const t = v * vuelta + (c * 16 + p) * paso, ac = d.acordes[c];
    if (!p) ac.forEach((a) => nota(hz(a), t, paso * 17, 0.07, d.onda === 'square' ? 'triangle' : d.onda, 1100, 0.12));
    if (p % 8 === 0) nota(hz(ac[0] - 24), t, paso * 7, 0.26, 'triangle', 500);
    if (d.arpegio && p % d.arpegio === 0) nota(hz(ac[(p / d.arpegio) % ac.length] + 12), t, paso * 2.6, 0.06, d.onda, 2600);
    if (d.bombo.includes(p)) { const s = o.createOscillator(), g = o.createGain(); s.frequency.setValueAtTime(150, t); s.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); s.connect(g).connect(mezcla); s.start(t); s.stop(t + 0.3); }
    if (d.caja.includes(p)) golpe(t, 0.16, 0.22, 'bandpass', 1900);
    if (d.plato && p % d.plato === 0) golpe(t, 0.045, 0.07, 'highpass', 7500);
  }
  // Se queda con la segunda vuelta: ya incluye la cola de la primera y por eso repite sin saltos.
  const todo = await o.startRendering(), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr });
  for (let c = 0; c < 2; c++) b.copyToChannel(todo.getChannelData(c).subarray(n, n * 2), c);
  return b;
}
