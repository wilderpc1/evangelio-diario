// Proyectos guardados en este navegador (IndexedDB). Los archivos pesados van aparte y se escriben una sola vez.
let base;
const abrir = () => (base ||= new Promise((ok, mal) => {
  const r = indexedDB.open('cortavia', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('proyectos', { keyPath: 'id' }); r.result.createObjectStore('archivos'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { base = null; mal(r.error); };
}));
async function tx(modo, fn) {
  const t = (await abrir()).transaction(['proyectos', 'archivos'], modo), r = fn(t.objectStore('proyectos'), t.objectStore('archivos'));
  return new Promise((ok, mal) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => mal(t.error || new Error('No se pudo guardar.')); });
}
export const listar = async () => (await tx('readonly', (p) => p.getAll())).sort((a, b) => b.fecha - a.fecha);
export const leer = (id) => tx('readonly', (p) => p.get(id));
export const leerArchivo = (id, n) => tx('readonly', (_, a) => a.get(`${id}/${n}`));
export const guardar = (p) => tx('readwrite', (s) => s.put(p));
export const guardarArchivo = (id, n, blob) => tx('readwrite', (_, a) => a.put(blob, `${id}/${n}`));
const rango = (id) => IDBKeyRange.bound(`${id}/`, `${id}/\uffff`);
export const borrar = (id) => tx('readwrite', (p, a) => { p.delete(id); a.delete(rango(id)); });
/** Elimina archivos que el proyecto ya no usa. */
export async function limpiar(id, usados) { const ks = await tx('readonly', (_, a) => a.getAllKeys(rango(id))); const x = ks.filter((k) => !usados.includes(k.slice(id.length + 1))); if (x.length) await tx('readwrite', (_, a) => { x.forEach((k) => a.delete(k)); }); }
