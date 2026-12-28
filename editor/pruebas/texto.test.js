import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/texto.js';
import { elegirModelos } from '../js/ia.js';

test('el guion se divide sin perder texto', () => {
  const g = 'Hola a todos. ¿Listos? Hoy veremos 3.5 formas de empezar.\nSegunda línea sin punto';
  assert.equal(T.dividirGuion(g, 6).join(' '), g.replace('\n', ' '));
  assert.deepEqual(T.dividirGuion('  \n '), []);
});
test('los tiempos se leen y escriben', () => {
  assert.equal(T.aSegundos('01:02.5'), 62.5); assert.equal(T.aSegundos('00:01:02,500'), 62.5);
  assert.ok(Number.isNaN(T.aSegundos('abc'))); assert.equal(T.aReloj(59.96), '1:00.0'); assert.equal(T.aReloj(3725), '1:02:05.0');
});
test('SRT ida y vuelta', () => {
  const f = [{ ini: 1, fin: 2.5, texto: 'Hola mundo' }, { ini: 3, fin: 4, texto: 'Adiós' }];
  assert.deepEqual(T.leerSrt(T.generarSrt(T.agrupar(T.palabrasDe(f), 8))), f);
});
test('las pausas se detectan', () => {
  const rms = Float32Array.from({ length: 100 }, (_, i) => (i >= 40 && i < 60 ? 0.0005 : 0.2));
  const v = T.detectarVoz(rms, 0.05);
  assert.equal(v.length, 2); assert.ok(Math.abs(v[0].fin - 2.12) < 0.01 && Math.abs(v[1].ini - 2.88) < 0.01);
  assert.equal(T.detectarVoz(new Float32Array(100).fill(0.2), 0.05).length, 1);
});
test('los subtítulos siguen a los cortes y no se duplican', () => {
  const p = T.palabrasDe([{ ini: 0, fin: 1, texto: 'uno' }, { ini: 5, fin: 6, texto: 'dos' }, { ini: 9, fin: 10, texto: 'fuera' }]);
  const m = T.mapearPalabras(p, [{ ini: 0, fin: 1 }, { ini: 5, fin: 6 }]);
  assert.deepEqual(m.map((x) => [x.t, x.ini, x.fin]), [['uno', 0, 1], ['dos', 1, 2]]);
});
test('las partes cubren todo el video', () => {
  const p = T.partesIguales(100, 30); assert.equal(p[0].ini, 0); assert.equal(p.at(-1).fin, 100);
  p.slice(1).forEach((x, i) => assert.equal(x.ini, p[i].fin));
});
test('el texto manual se reparte solo sobre la voz', () => {
  const r = T.repartir('Primera frase. Segunda frase.', [{ ini: 1, fin: 3 }, { ini: 6, fin: 8 }]);
  assert.equal(r.length, 2); assert.equal(r[0].ini, 1); assert.equal(r[1].fin, 8);
});
test('las respuestas imperfectas de la IA se corrigen', () => {
  const f = T.sanearFrases([{ ini: '00:05.0', fin: '00:03.0', texto: 'b' }, { ini: '00:01.0', fin: '00:09.0', texto: 'a' }, { ini: 'x', fin: '1', texto: 'c' }, null], 10, 30);
  assert.deepEqual(f.map((x) => x.texto), ['a', 'b']); assert.equal(f[0].fin, 15); assert.ok(f[1].fin > f[1].ini);
  assert.deepEqual(T.sanearMomentos([{ ini: 50, fin: 40 }, null], f, 60), []);
});
test('se elige el modelo flash más nuevo', () => {
  const n = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.8-flash-tts-preview', 'gemini-3.1-flash-image', 'gemini-3.5-pro'];
  assert.equal(elegirModelos(n, 'texto')[0], 'gemini-3.8-flash'); assert.deepEqual(elegirModelos(n, 'tts'), ['gemini-3.8-flash-tts-preview']);
});
test('el tiempo elegido se reparte y respeta los límites', () => {
  const p = [{ dur: 4, min: 4, max: 4 }, { dur: 3, min: 1, max: 60 }, { dur: 3, min: 1, max: 5 }], suma = (r) => r.reduce((a, b) => a + b, 0);
  let r = T.repartirDuracion(p, 20); assert.equal(r[0], 4); assert.ok(r[2] <= 5); assert.ok(Math.abs(suma(r) - 20) < 1e-6);
  r = T.repartirDuracion(p, 3); assert.deepEqual(r, [4, 1, 1]);
  r = T.repartirDuracion([{ dur: 10, min: 1, max: 12 }, { dur: 1, min: 1, max: 60 }], 5.5); assert.ok(Math.abs(suma(r) - 5.5) < 1e-6);
  assert.deepEqual(T.limitarTramos([{ ini: 0, fin: 2 }, { ini: 5, fin: 9 }], 3), [{ ini: 0, fin: 2 }, { ini: 5, fin: 6 }]);
});
