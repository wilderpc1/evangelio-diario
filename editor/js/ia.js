// Conexión directa del navegador con Gemini y ElevenLabs, usando las claves del propio usuario.
import { sanearFrases, sanearMomentos, puntoQuieto, aReloj, detectarVoz } from './texto.js';

const G = 'https://generativelanguage.googleapis.com/v1beta/';
const E = 'https://api.elevenlabs.io/v1/';
export const clave = {
  leer: (n) => { try { return localStorage.getItem(`vertia-${n}`) || ''; } catch { return ''; } },
  guardar: (n, v) => { try { v ? localStorage.setItem(`vertia-${n}`, v) : localStorage.removeItem(`vertia-${n}`); } catch { /* modo privado */ } },
};
export const VOCES_GEMINI = [['Kore', 'Kore · firme'], ['Aoede', 'Aoede · ligera'], ['Leda', 'Leda · juvenil'], ['Sulafat', 'Sulafat · cálida'],
  ['Charon', 'Charon · informativa'], ['Puck', 'Puck · animada'], ['Orus', 'Orus · seria'], ['Gacrux', 'Gacrux · madura']];

async function pedir(url, opciones, servicio, señal) {
  for (let intento = 0; ; intento++) {
    let r;
    try { r = await fetch(url, { ...opciones, signal: señal }); } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new Error(`No se pudo conectar con ${servicio}. Revisa tu internet.`);
    }
    if (r.ok) return r;
    const cuerpo = await r.json().catch(() => ({}));
    const detalle = cuerpo?.error?.message || cuerpo?.detail?.message || '';
    if ((r.status === 503 || r.status === 500) && intento < 2) { await new Promise((ok) => setTimeout(ok, 1500 * (intento + 1))); continue; }
    const e = new Error(
      r.status === 401 || r.status === 403 || /api key/i.test(detalle) ? `${servicio} no aceptó la clave. Revísala en Ajustes.`
        : r.status === 429 ? `Llegaste al límite de uso de ${servicio} para este modelo. Espera un momento o revisa tu plan.`
          : `${servicio} respondió con un error (${r.status}). ${detalle}`.trim());
    e.estado = r.status;
    throw e;
  }
}

// Google cambia los modelos con frecuencia: se consulta la lista vigente en lugar de fijar uno.
let cache = { clave: '', modelos: null };
async function modelos() {
  const k = clave.leer('gemini');
  if (!k) { const e = new Error('Para esto necesitas una clave de Gemini.'); e.faltaClave = true; throw e; }
  if (cache.clave !== k) {
    const r = await (await pedir(`${G}models?pageSize=1000`, { headers: { 'x-goog-api-key': k } }, 'Gemini')).json();
    cache = { clave: k, modelos: (r.models || []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', '')) };
  }
  return cache.modelos;
}
export function elegirModelos(nombres, uso) {
  const version = (n) => parseFloat(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || 0);
  const puntos = (n) => version(n) * 10 - (n.includes('lite') ? 3 : 0) - (n.includes('preview') || n.includes('exp') ? 1 : 0);
  const especiales = /tts|image|live|audio|embedding|robotics|computer|veo|omni/;
  const lista = nombres.filter((n) => n.startsWith('gemini') && n.includes('flash') && (uso === 'texto' ? !especiales.test(n) : n.includes(uso)) && !n.includes('latest'))
    .sort((a, b) => puntos(b) - puntos(a));
  if (uso === 'texto' && nombres.includes('gemini-flash-latest')) lista.unshift('gemini-flash-latest');
  return lista.slice(0, 4);
}
async function gemini(uso, cuerpo, señal) {
  const lista = elegirModelos(await modelos(), uso);
  if (!lista.length) throw new Error('Tu clave de Gemini no tiene un modelo disponible para esta función.');
  let error;
  for (const m of lista) {
    try {
      const r = await (await pedir(`${G}models/${m}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave.leer('gemini') }, body: JSON.stringify(cuerpo),
      }, 'Gemini', señal)).json();
      const partes = r.candidates?.[0]?.content?.parts?.filter((p) => !p.thought);
      if (partes?.length) return partes;
      error = new Error(r.promptFeedback?.blockReason ? 'Gemini bloqueó este contenido. Prueba con otro texto.' : 'Gemini no devolvió contenido. Inténtalo otra vez.');
    } catch (e) {
      error = e;
      if (![404, 429, 500, 503].includes(e.estado)) throw e; // otro modelo no lo arreglaría
    }
  }
  throw error;
}
async function geminiJson(partes, esquema, señal) {
  const r = await gemini('texto', { contents: [{ role: 'user', parts: partes }], generationConfig: { responseMimeType: 'application/json', responseSchema: esquema } }, señal);
  try { return JSON.parse(r.map((p) => p.text || '').join('')); } catch { throw new Error('La respuesta de Gemini llegó incompleta. Inténtalo otra vez.'); }
}
const S = { type: 'STRING' };
const obj = (p) => ({ type: 'OBJECT', properties: p, required: Object.keys(p) });
const arr = (items) => ({ type: 'ARRAY', items });

export async function probarGemini() { cache.clave = ''; return elegirModelos(await modelos(), 'texto').length; }

export async function escribirGuion({ idea, tono, segundos }) {
  const r = await geminiJson([{ text: `Escribe en español latinoamericano el guion de un video vertical (TikTok, Reels, Shorts).
IDEA: ${idea}
TONO: ${tono}
DURACIÓN: unos ${segundos} segundos leídos en voz alta (cerca de ${Math.round(segundos * 2.5)} palabras en total).
Reglas: la primera escena engancha en menos de 3 segundos. Cada escena tiene 1 o 2 oraciones cortas (máximo 22 palabras). Solo el texto que se dice en voz alta: sin emojis, acotaciones ni hashtags. No inventes cifras, citas ni testimonios. La última escena cierra con una invitación natural.
"imagen": descripción visual en español de una foto vertical para esa escena, sin texto escrito dentro.
"titulo": máximo 6 palabras. "descripcion": texto para publicar, con 3 a 5 hashtags.` }],
  obj({ titulo: S, descripcion: S, escenas: arr(obj({ texto: S, imagen: S })) }));
  if (!r.escenas?.length) throw new Error('Gemini no devolvió escenas. Prueba a detallar más la idea.');
  return r;
}

const base64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const deBase64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
export function wav(pcm, hz) {
  const b = new Uint8Array(44 + pcm.length * 2), d = new DataView(b.buffer);
  const t = (o, s) => [...s].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
  t(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, hz, true); d.setUint32(28, hz * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) d.setInt16(44 + i * 2, pcm[i], true);
  return b;
}

/** audio: resultado de analizarAudio(). Se envía por partes de ~3 min cortadas en pausas. */
export async function transcribir(audio, avance, señal) {
  const { pcm, hz, rms, paso, dur } = audio, voz = detectarVoz(rms, paso, { minSilencio: 0.3, margen: 0.05 }), frases = [];
  for (let a = 0; a < dur - 0.2;) {
    const b = dur - a < 200 ? dur : puntoQuieto(rms, paso, a + 180, 10);
    avance?.(a / dur);
    const r = await geminiJson([
      { inlineData: { mimeType: 'audio/wav', data: base64(wav(pcm.subarray(Math.floor(a * hz), Math.floor(b * hz)), hz)) } },
      { text: `Transcribe literalmente este audio en su idioma original, con tildes y puntuación correctas. Divide en frases cortas de máximo 10 palabras, en orden. "ini" y "fin": momento exacto en que empieza y termina de decirse cada frase, en formato MM:SS.d (minutos:segundos.décimas) desde el inicio del audio, que dura ${aReloj(b - a)}. No describas música ni ruidos. Si nadie habla, devuelve una lista vacía.` },
    ], arr(obj({ ini: S, fin: S, texto: S })), señal);
    frases.push(...sanearFrases(r, a, b));
    a = b;
  }
  // Los tiempos de la IA son aproximados: se acercan al inicio real de la voz cuando está cerca.
  for (let i = 0; i < frases.length; i++) {
    const f = frases[i], s = voz.find((v) => Math.abs(v.ini - f.ini) < 0.5);
    if (s && s.ini < f.fin - 0.1 && (!i || s.ini >= frases[i - 1].ini + 0.1)) { f.ini = s.ini; if (i) frases[i - 1].fin = Math.min(frases[i - 1].fin, s.ini); }
  }
  return frases;
}

export async function buscarMomentos(frases, dur, { cantidad, segundos }) {
  const r = await geminiJson([{ text: `De esta transcripción con tiempos (en segundos), elige hasta ${cantidad} momentos que funcionen solos como video corto vertical, de unos ${segundos} segundos cada uno (entre ${Math.round(segundos * 0.6)} y ${Math.round(segundos * 1.4)}). Cada uno empieza con una frase que engancha, termina una idea completa y no se cruza con otro. Es mejor devolver menos que incluir momentos flojos.
"ini" y "fin" en segundos. "titulo": gancho fiel a lo que se dice, máximo 7 palabras. "motivo": una frase corta en español sobre por qué funciona.
TRANSCRIPCIÓN:
${frases.map((f) => `[${f.ini.toFixed(1)}-${f.fin.toFixed(1)}] ${f.texto}`).join('\n')}` }],
  arr(obj({ ini: { type: 'NUMBER' }, fin: { type: 'NUMBER' }, titulo: S, motivo: S })));
  return sanearMomentos(r, frases, dur);
}

export async function crearImagen(descripcion) {
  const p = await gemini('image', {
    contents: [{ role: 'user', parts: [{ text: `Imagen vertical para video de redes sociales, fotográfica, sin texto ni logotipos: ${descripcion}` }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '9:16' } },
  });
  const d = p.find((x) => x.inlineData)?.inlineData;
  if (!d) throw new Error('Gemini no devolvió una imagen. Cambia la descripción.');
  return new Blob([deBase64(d.data)], { type: d.mimeType });
}

/** Devuelve un Blob de audio listo para decodificar. */
export async function crearVoz(texto, { motor, voz }) {
  if (motor === 'elevenlabs') {
    const k = clave.leer('elevenlabs');
    if (!k) { const e = new Error('Para esto necesitas una clave de ElevenLabs.'); e.faltaClave = true; throw e; }
    const r = await pedir(`${E}text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'xi-api-key': k, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: texto, model_id: 'eleven_multilingual_v2' }),
    }, 'ElevenLabs');
    return r.blob();
  }
  const p = await gemini('tts', {
    contents: [{ role: 'user', parts: [{ text: `Lee en español latinoamericano, con naturalidad y buen ritmo: ${texto}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } },
  });
  const d = p.find((x) => x.inlineData)?.inlineData;
  if (!d) throw new Error('Gemini no devolvió audio. Inténtalo otra vez.');
  const bytes = deBase64(d.data);
  if (!/l16|pcm/i.test(d.mimeType)) return new Blob([bytes], { type: d.mimeType });
  const hz = +(d.mimeType.match(/rate=(\d+)/)?.[1] || 24000);
  return new Blob([wav(new Int16Array(bytes.buffer, 0, bytes.length >> 1), hz)], { type: 'audio/wav' });
}

export async function vocesElevenLabs() {
  const r = await (await pedir(`${E}voices`, { headers: { 'xi-api-key': clave.leer('elevenlabs') } }, 'ElevenLabs')).json();
  return (r.voices || []).map((v) => [v.voice_id, v.name]);
}
