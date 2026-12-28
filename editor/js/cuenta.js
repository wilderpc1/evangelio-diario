// Cuentas y suscripciones: habla con Supabase por HTTP. Las reglas de verdad están en supabase/esquema.sql.
import { CUENTAS } from './config.js';

export const activas = () => !!(CUENTAS.url && CUENTAS.clave);
const GUARDADA = 'cortavia-sesion';
let sesion = null;
try { sesion = JSON.parse(localStorage.getItem(GUARDADA)); } catch { /* sin sesión */ }
export const conSesion = () => !!sesion;
export const correo = () => sesion?.correo || '';

function recordar(d) {
  sesion = d?.access_token ? { token: d.access_token, renovar: d.refresh_token, vence: Date.now() + (+d.expires_in || 3600) * 1000, correo: d.user?.email || sesion?.correo || '' } : null;
  try { sesion ? localStorage.setItem(GUARDADA, JSON.stringify(sesion)) : localStorage.removeItem(GUARDADA); } catch { /* modo privado */ }
}
const TEXTOS = [[/^SIN_SALDO$/, 'Este video dura más que los minutos que te quedan.'], [/invalid login/i, 'El correo o la contraseña no coinciden.'], [/not confirmed/i, 'Falta confirmar tu correo. Abre el enlace que te enviamos.'], [/already registered|already exists/i, 'Ese correo ya tiene una cuenta. Entra con tu contraseña.'],
  [/password.*(least|short|weak)|weak_password/i, 'La contraseña debe tener al menos 8 caracteres.'], [/rate limit|too many|security purposes/i, 'Demasiados intentos. Espera unos minutos.'], [/validate email|invalid.*email|email.*invalid/i, 'Revisa el correo: parece incompleto.'], [/different from the old/i, 'La nueva contraseña debe ser distinta.']];
async function llamar(ruta, { cuerpo, metodo = cuerpo ? 'POST' : 'GET', token } = {}) {
  let r;
  try { r = await fetch(CUENTAS.url.replace(/\/$/, '') + ruta, { method: metodo, headers: { apikey: CUENTAS.clave, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo && JSON.stringify(cuerpo) }); } catch { throw new Error('No hay conexión con el servidor de cuentas. Revisa tu internet.'); }
  const d = await r.json().catch(() => null);
  if (r.ok) return d;
  const m = String(d?.msg || d?.message || d?.error_description || ''), e = new Error(TEXTOS.find(([x]) => x.test(m))?.[1] || (d?.code === 'P0001' ? m : 'El servidor de cuentas no pudo responder. Inténtalo otra vez.'));
  e.estado = r.status; e.sinSaldo = m === 'SIN_SALDO'; throw e;
}
/** Un solo pedido de renovación aunque varias partes de la app lo necesiten a la vez. */
let renovando;
async function token() {
  if (!sesion) { const e = new Error('Entra a tu cuenta para continuar.'); e.faltaCuenta = true; throw e; }
  if (sesion.vence - Date.now() > 60000) return sesion.token;
  renovando ||= llamar('/auth/v1/token?grant_type=refresh_token', { cuerpo: { refresh_token: sesion.renovar } }).then(recordar, (e) => { if (e.estado) { recordar(null); e.message = 'Tu sesión terminó. Entra otra vez.'; e.faltaCuenta = true; } throw e; }).finally(() => { renovando = null; });
  await renovando; return sesion.token;
}
const rpc = async (n, cuerpo = {}) => llamar(`/rest/v1/rpc/${n}`, { cuerpo, token: await token() });
const vuelta = () => encodeURIComponent(location.href.split('#')[0]);

/** Devuelve true si entró de inmediato; false si debe confirmar su correo. */
export async function registrar(email, password) { const d = await llamar(`/auth/v1/signup?redirect_to=${vuelta()}`, { cuerpo: { email, password } }); if (d?.access_token) recordar(d); return !!d?.access_token; }
export const entrar = async (email, password) => recordar(await llamar('/auth/v1/token?grant_type=password', { cuerpo: { email, password } }));
export const olvidar = (email) => llamar(`/auth/v1/recover?redirect_to=${vuelta()}`, { cuerpo: { email } });
export const cambiarClave = async (password) => llamar('/auth/v1/user', { metodo: 'PUT', cuerpo: { password }, token: await token() });
export async function salir() { try { await llamar('/auth/v1/logout?scope=local', { metodo: 'POST', token: await token() }); } catch { /* igual se cierra aquí */ } recordar(null); }
/** Los enlaces del correo vuelven con la sesión después del #. Devuelve 'recovery', 'signup', 'error' o ''. */
export async function desdeEnlace() {
  const p = new URLSearchParams(location.hash.slice(1)); if (!activas() || !(p.get('access_token') || p.get('error_description'))) return '';
  history.replaceState(null, '', location.pathname + location.search);
  if (!p.get('access_token')) return 'error';
  const u = await llamar('/auth/v1/user', { token: p.get('access_token') });
  recordar({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in'), user: u }); return p.get('type') || 'signup';
}
export const acceso = () => rpc('mi_acceso');
export const reservar = (segundos) => rpc('iniciar_exportacion', { p_segundos: Math.max(1, Math.ceil(segundos)) });
export const cerrar = (id, bien) => rpc('cerrar_exportacion', { p_id: id, p_bien: bien });
export const pagar = (plan, metodo, operacion) => rpc('enviar_pago', { p_plan: plan, p_metodo: metodo, p_operacion: operacion });
export const porRevisar = () => rpc('pagos_por_revisar');
export const revisar = (id, aprobar) => rpc('revisar_pago', { p_id: id, p_aprobar: aprobar });
let oferta;
export const planes = () => (oferta ||= Promise.all([llamar('/rest/v1/planes?select=*&order=orden'), llamar('/rest/v1/ajustes?select=*')]).then(([p, a]) => ({ planes: p, ajustes: a[0] || {} })).catch((e) => { oferta = null; throw e; }));
