async function pedir(url, opciones = {}) {
  const r = await fetch(url, opciones);
  const txt = await r.text();
  let json; try { json = JSON.parse(txt); } catch { json = { texto: txt }; }
  if (!r.ok || json.error) throw new Error(`${r.status} ${JSON.stringify(json.error || json).slice(0, 400)}`);
  return { json, headers: r.headers };
}
const esperar = (ms) => new Promise((s) => setTimeout(s, ms));
const form = (obj) => new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== undefined));
module.exports = { pedir, esperar, form };
